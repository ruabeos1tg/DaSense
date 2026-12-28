"""Huấn luyện và đánh giá mô hình Mamba + chú ý đa tỷ lệ trên HAM10000.

Ví dụ:
    python train_mamba.py --data-root ../data --variant full
    python train_mamba.py --data-root ../data --variant all     # cả 4 biến thể để so sánh

--data-root là thư mục chứa HAM10000_metadata.csv và ảnh (nằm trong thư mục con cũng được).

Kết quả:
    models/skin_mamba.pt       mô hình đề xuất (biến thể full), website tự nhận
    models/ablation_*.pt       các biến thể để so sánh
    results/<biến thể>.json    chỉ số thật trên tập test, website tự hiển thị
"""

import argparse
import json
import os
import random
import time

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import accuracy_score, balanced_accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

from evaluation import high_risk_recall
from mamba_model import IMG_SIZE, VARIANTS, build_model

HERE = os.path.dirname(os.path.abspath(__file__))
CLASSES = ["akiec", "bcc", "bkl", "df", "mel", "nv", "vasc"]
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]


def load_table(root):
    csv_path, images = None, {}
    for folder, _, files in os.walk(root):
        for name in files:
            stem, ext = os.path.splitext(name)
            if name.lower() == "ham10000_metadata.csv":
                csv_path = os.path.join(folder, name)
            elif ext.lower() in (".jpg", ".jpeg", ".png"):
                images[stem] = os.path.join(folder, name)
    if csv_path is None:
        raise SystemExit(f"Không tìm thấy HAM10000_metadata.csv trong {os.path.abspath(root)}")
    df = pd.read_csv(csv_path)
    df["path"] = df["image_id"].map(images)
    df = df.dropna(subset=["path"]).reset_index(drop=True)
    if df.empty:
        raise SystemExit("Có file metadata nhưng không tìm thấy ảnh nào khớp.")
    df["label"] = df["dx"].map(CLASSES.index)
    return df


def split_table(df, seed):
    """Chia 70/15/15 theo lesion_id: các ảnh của cùng một tổn thương luôn ở chung một tập."""
    lesions = df.drop_duplicates("lesion_id")[["lesion_id", "dx"]]
    train, rest = train_test_split(lesions, test_size=0.30, stratify=lesions["dx"], random_state=seed)
    val, test = train_test_split(rest, test_size=0.50, stratify=rest["dx"], random_state=seed)
    return [df[df["lesion_id"].isin(part["lesion_id"])] for part in (train, val, test)]


class SkinDataset(Dataset):
    def __init__(self, df, train):
        self.items = list(zip(df["path"], df["label"]))
        steps = [transforms.Resize((IMG_SIZE, IMG_SIZE))]
        if train:
            steps = [
                transforms.RandomResizedCrop(IMG_SIZE, scale=(0.7, 1.0)),
                transforms.RandomHorizontalFlip(),
                transforms.RandomVerticalFlip(),
                transforms.RandomRotation(30),
                transforms.ColorJitter(0.2, 0.2, 0.2, 0.03),
            ]
        self.tf = transforms.Compose(steps + [transforms.ToTensor(), transforms.Normalize(MEAN, STD)])

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        path, label = self.items[i]
        with Image.open(path) as img:
            return self.tf(img.convert("RGB")), label


def run_epoch(model, loader, criterion, device, optimizer=None, scaler=None, frozen=False):
    training = optimizer is not None
    model.train(training)
    if training and frozen:
        model.backbone.eval()  # giữ nguyên thống kê BatchNorm khi backbone bị đóng băng
    amp = device.type == "cuda"
    loss_sum, seen, truth, preds = 0.0, 0, [], []
    with torch.set_grad_enabled(training):
        for x, y in loader:
            x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
            with torch.autocast(device_type=device.type, enabled=amp):
                logits = model(x)
                loss = criterion(logits, y)
            if training:
                optimizer.zero_grad(set_to_none=True)
                scaler.scale(loss).backward()
                scaler.unscale_(optimizer)
                nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                scaler.step(optimizer)
                scaler.update()
            loss_sum += loss.item() * len(y)
            seen += len(y)
            truth.append(y.cpu().numpy())
            preds.append(logits.argmax(1).cpu().numpy())
    return loss_sum / seen, np.concatenate(truth), np.concatenate(preds)


def summarize(truth, preds):
    labels = list(range(len(CLASSES)))
    p, r, f, n = precision_recall_fscore_support(truth, preds, labels=labels, zero_division=0)
    return {
        "accuracy": float(accuracy_score(truth, preds)),
        "balanced_accuracy": float(balanced_accuracy_score(truth, preds)),
        "macro_f1": float(f.mean()),
        "high_risk_recall": high_risk_recall(truth, preds, CLASSES),
        "per_class": [
            {"label": c, "precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]), "support": int(n[i])}
            for i, c in enumerate(CLASSES)
        ],
        "confusion": confusion_matrix(truth, preds, labels=labels).tolist(),
    }


def train_variant(variant, parts, args, device):
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    kw = dict(batch_size=args.batch_size, num_workers=args.workers, pin_memory=device.type == "cuda")
    train_dl = DataLoader(SkinDataset(parts[0], True), shuffle=True, drop_last=True, **kw)
    val_dl = DataLoader(SkinDataset(parts[1], False), **kw)
    test_dl = DataLoader(SkinDataset(parts[2], False), **kw)

    # Trọng số lớp: HAM10000 rất lệch (nốt ruồi chiếm khoảng hai phần ba)
    counts = np.bincount(parts[0]["label"], minlength=len(CLASSES)).clip(1)
    weights = np.sqrt(counts.sum() / counts)
    criterion = nn.CrossEntropyLoss(
        weight=torch.tensor(weights / weights.mean(), dtype=torch.float32, device=device), label_smoothing=0.05
    )

    model = build_model(variant, len(CLASSES), pretrained=not args.no_pretrained).to(device)
    name = "skin_mamba.pt" if variant == "full" else f"ablation_{variant}.pt"
    ckpt = os.path.join(args.models_dir, name)
    history, best, started = [], -1.0, time.time()
    print(f"\n######## {VARIANTS[variant]['name']} ########", flush=True)

    # Giai đoạn 1 chỉ học phần mới; giai đoạn 2 tinh chỉnh cả mạng
    for stage, epochs in ((1, args.warmup_epochs), (2, args.epochs)):
        frozen = stage == 1
        for p in model.backbone.parameters():
            p.requires_grad = not frozen
        new = [p for n, p in model.named_parameters() if not n.startswith("backbone.")]
        groups = [{"params": new, "lr": 1e-3 if frozen else 4e-4}]
        if not frozen:
            groups.append({"params": list(model.backbone.parameters()), "lr": 1e-4})
        optimizer = torch.optim.AdamW(groups, weight_decay=0.05)
        scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(epochs, 1))
        scaler = torch.amp.GradScaler("cuda", enabled=device.type == "cuda")
        bad = 0
        for _ in range(epochs):
            t0 = time.time()
            train_loss, _, _ = run_epoch(model, train_dl, criterion, device, optimizer, scaler, frozen)
            val_loss, truth, preds = run_epoch(model, val_dl, criterion, device)
            scheduler.step()
            score = summarize(truth, preds)
            history.append(
                {"epoch": len(history) + 1, "train_loss": train_loss, "val_loss": val_loss,
                 "val_accuracy": score["accuracy"], "val_macro_f1": score["macro_f1"]}
            )
            print(f"[GĐ{stage}] epoch {len(history)} | {time.time() - t0:.0f}s | train_loss {train_loss:.4f} | "
                  f"val_loss {val_loss:.4f} | val_acc {score['accuracy']:.4f} | val_F1 {score['macro_f1']:.4f}", flush=True)
            if score["macro_f1"] > best:
                best, bad = score["macro_f1"], 0
                torch.save({"variant": variant, "classes": CLASSES, "state_dict": model.state_dict()}, ckpt)
            else:
                bad += 1
                if not frozen and bad >= args.patience:
                    print("Dừng sớm: F1 trên tập val không tăng nữa.")
                    break

    # Chọn mô hình bằng tập val, chỉ báo cáo trên tập test
    model.load_state_dict(torch.load(ckpt, map_location=device, weights_only=True)["state_dict"])
    _, truth, preds = run_epoch(model, test_dl, criterion, device)
    result = {
        "variant": variant,
        "name": VARIANTS[variant]["name"],
        "classes": CLASSES,
        "images": {k: len(p) for k, p in zip(("train", "val", "test"), parts)},
        "params": sum(p.numel() for p in model.parameters()),
        "train_minutes": round((time.time() - started) / 60, 1),
        "seed": args.seed,
        "history": history,
        **summarize(truth, preds),
    }
    with open(os.path.join(args.results_dir, f"{variant}.json"), "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(f"TEST | acc {result['accuracy']:.4f} | balanced_acc {result['balanced_accuracy']:.4f} | "
          f"macro_F1 {result['macro_f1']:.4f} | high_risk_recall {result['high_risk_recall']:.4f} | "
          f"đã lưu {ckpt}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-root", default=os.path.join(HERE, "..", "data"))
    ap.add_argument("--variant", choices=[*VARIANTS, "all"], default="full")
    ap.add_argument("--warmup-epochs", type=int, default=3)
    ap.add_argument("--epochs", type=int, default=20)
    ap.add_argument("--patience", type=int, default=5)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--no-pretrained", action="store_true", help="không tải trọng số ImageNet")
    ap.add_argument("--models-dir", default=os.path.join(HERE, "models"))
    ap.add_argument("--results-dir", default=os.path.join(HERE, "results"))
    args = ap.parse_args()
    os.makedirs(args.models_dir, exist_ok=True)
    os.makedirs(args.results_dir, exist_ok=True)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print("Thiết bị:", torch.cuda.get_device_name(0) if device.type == "cuda" else "CPU (sẽ rất chậm)")
    parts = split_table(load_table(args.data_root), args.seed)
    print("Số ảnh train/val/test:", [len(p) for p in parts])
    for variant in ("full", "base", "msa", "mamba") if args.variant == "all" else (args.variant,):
        train_variant(variant, parts, args, device)


if __name__ == "__main__":
    main()
