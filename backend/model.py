"""Nạp mô hình và dự đoán.

Website tự chọn mô hình theo thứ tự:
    1. models/skin_mamba.pt    Mamba + chú ý đa tỷ lệ (tạo bởi train_mamba.py)
    2. model/skin_model.h5     MobileNetV2, mô hình cơ sở ban đầu
"""

import base64
import io
import os

import numpy as np
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
MAMBA_PATH = os.path.join(HERE, "models", "skin_mamba.pt")
KERAS_PATH = os.path.join(HERE, "model", "skin_model.h5")
IMG_SIZE = 224
CLASS_NAMES = ["akiec", "bcc", "bkl", "df", "mel", "nv", "vasc"]

CLASS_INFO = {
    "akiec": {
        "name": "Dày sừng ánh sáng", "en": "Actinic keratosis / Bowen's disease", "risk": "Tiền ung thư",
        "description": "Mảng da thô ráp, có vảy, thường ở vùng tiếp xúc nhiều với nắng như mặt, mu bàn tay. "
                       "Có thể tiến triển thành ung thư biểu mô tế bào vảy nếu không điều trị. "
                       "Trong HAM10000, nhóm này gồm cả bệnh Bowen (ung thư biểu mô tại chỗ).",
    },
    "bcc": {
        "name": "Ung thư biểu mô tế bào đáy", "en": "Basal cell carcinoma", "risk": "Ác tính",
        "description": "Loại ung thư da phổ biến nhất, thường gặp ở vùng da hở như mặt, cổ. "
                       "Phát triển chậm, ít di căn nhưng cần điều trị sớm.",
    },
    "bkl": {
        "name": "Dày sừng lành tính", "en": "Benign keratosis", "risk": "Lành tính",
        "description": "Gồm dày sừng tiết bã, đốm nâu do nắng và tổn thương dạng lichen phẳng. "
                       "Thường vô hại nhưng đôi khi nhìn giống ung thư hắc tố.",
    },
    "df": {
        "name": "U sợi bì", "en": "Dermatofibroma", "risk": "Lành tính",
        "description": "Nốt nhỏ, chắc, nằm ở lớp trung bì, thường gặp ở chân. Thường không cần điều trị.",
    },
    "mel": {
        "name": "Ung thư hắc tố", "en": "Melanoma", "risk": "Ác tính - Nguy hiểm",
        "description": "Loại ung thư da nguy hiểm, bắt nguồn từ tế bào hắc tố và có thể di căn. "
                       "Cần được chẩn đoán và điều trị càng sớm càng tốt.",
    },
    "nv": {
        "name": "Nốt ruồi hắc tố", "en": "Melanocytic nevi", "risk": "Lành tính",
        "description": "Nốt ruồi thông thường, lành tính. Cần theo dõi nếu có thay đổi về kích thước, "
                       "màu sắc hoặc hình dạng (quy tắc ABCDE).",
    },
    "vasc": {
        "name": "Tổn thương mạch máu", "en": "Vascular lesions", "risk": "Lành tính",
        "description": "Các tổn thương liên quan đến mạch máu như u mạch, u hạt sinh mủ. Phần lớn lành tính.",
    },
}


class BadImage(ValueError):
    """Tệp gửi lên không đọc được như một tấm ảnh."""


class NotSkinImage(ValueError):
    """Ảnh không có đủ vùng màu da để đưa vào mô hình."""


def open_image(data):
    try:
        img = Image.open(io.BytesIO(data))
        return ImageOps.exif_transpose(img).convert("RGB")  # xoay đúng chiều ảnh điện thoại
    except Exception as exc:
        raise BadImage("Không đọc được ảnh này. Hãy thử một ảnh khác.") from exc


def validate_skin_image(img):
    """Chặn ảnh ngoài miền màu da bằng kiểm tra màu YCbCr rộng.

    HAM10000 là tập ảnh tổn thương da chụp cận cảnh; mô hình 7 lớp không có
    lớp "ảnh khác", nên cần một cổng đầu vào trước khi gọi mô hình.
    """
    sample = np.asarray(img.resize((128, 128), Image.BILINEAR), dtype=np.float32)
    r, g, b = sample[..., 0], sample[..., 1], sample[..., 2]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
    skin = (
        (y > 35)
        & (cb >= 70)
        & (cb <= 135)
        & (cr >= 125)
        & (cr <= 180)
        & (r > g + 8)
        & (g > b - 8)
    )
    if float(skin.mean()) < 0.05:
        raise NotSkinImage(
            "Ảnh chưa có đủ vùng da để phân tích. Hãy tải ảnh chụp cận cảnh vùng da cần kiểm tra."
        )


def image_quality_warnings(img):
    """Return capture guidance for very dark, washed-out, low-contrast or blurry images."""
    sample = np.asarray(img.convert("RGB").resize((128, 128), Image.BILINEAR), dtype=np.float32)
    gray = sample @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    warnings = []
    brightness = float(gray.mean())
    if brightness < 55:
        warnings.append("Ảnh hơi tối; hãy chụp nơi sáng đều.")
    elif brightness > 225:
        warnings.append("Ảnh bị sáng gắt; tránh đèn flash hoặc vùng phản chiếu.")
    if float(gray.std()) < 22:
        warnings.append("Ảnh có độ tương phản thấp; hãy đưa nốt da vào gần và rõ hơn.")
    laplacian = (
        gray[1:-1, :-2] + gray[1:-1, 2:] + gray[:-2, 1:-1] + gray[2:, 1:-1] - 4 * gray[1:-1, 1:-1]
    )
    if float(laplacian.var()) < 35:
        warnings.append("Ảnh có thể bị mờ; chạm để lấy nét rồi chụp lại.")
    return warnings


class MambaClassifier:
    key = "mamba"
    title = "Mamba + chú ý đa tỷ lệ"

    def __init__(self, path):
        import torch

        from mamba_model import build_model

        saved = torch.load(path, map_location="cpu", weights_only=True)
        self.torch = torch
        self.classes = saved["classes"]
        self.net = build_model(saved["variant"], len(self.classes))
        self.net.load_state_dict(saved["state_dict"])
        self.net.eval()

    def predict(self, img):
        torch = self.torch
        arr = np.asarray(img.resize((IMG_SIZE, IMG_SIZE), Image.BILINEAR), dtype="float32") / 255.0
        arr = (arr - np.array([0.485, 0.456, 0.406], "float32")) / np.array([0.229, 0.224, 0.225], "float32")
        x = torch.from_numpy(arr.transpose(2, 0, 1).copy()).unsqueeze(0)
        with torch.no_grad():
            feats = self.net.features(x)
        # Grad-CAM: vùng nào của ảnh làm tăng điểm của lớp đứng đầu
        feats = feats.detach().requires_grad_(True)
        logits = self.net.classify(feats)[0]
        logits.max().backward()
        cam = (feats.grad.mean((2, 3), keepdim=True) * feats).sum(1)[0].relu().detach().numpy()
        return logits.softmax(0).detach().tolist(), cam


class KerasClassifier:
    key = "mobilenetv2"
    title = "MobileNetV2 (mô hình cơ sở)"

    def __init__(self, path):
        from tensorflow.keras.models import load_model

        self.classes = CLASS_NAMES
        self.net = load_model(path, compile=False)

    def predict(self, img):
        arr = np.asarray(img.resize((IMG_SIZE, IMG_SIZE)), dtype="float32") / 255.0
        return [float(p) for p in self.net.predict(arr[None], verbose=0)[0]], None


def load_classifier():
    if os.path.exists(MAMBA_PATH):
        return MambaClassifier(MAMBA_PATH)
    if os.path.exists(KERAS_PATH):
        return KerasClassifier(KERAS_PATH)
    return None


def heatmap_png(cam, size):
    """Đổi bản đồ Grad-CAM 14x14 thành PNG trong suốt, cùng tỷ lệ khung với ảnh gốc."""
    if cam is None or cam.max() <= 0:
        return None
    scale = 448 / max(size)
    w, h = max(1, round(size[0] * scale)), max(1, round(size[1] * scale))
    alpha = Image.fromarray((cam / cam.max() * 255).astype("uint8")).resize((w, h), Image.BICUBIC)
    a = np.asarray(alpha, dtype="float32") / 255.0
    rgba = np.zeros((h, w, 4), "uint8")
    rgba[..., 0] = 255
    rgba[..., 1] = (230 * (1 - a)).astype("uint8")
    rgba[..., 3] = (a * 190).astype("uint8")
    buf = io.BytesIO()
    Image.fromarray(rgba).save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def predict(classifier, img):
    probs, cam = classifier.predict(img)
    results = [
        {"label": label, "confidence": float(p), **CLASS_INFO[label]} for label, p in zip(classifier.classes, probs)
    ]
    results.sort(key=lambda item: item["confidence"], reverse=True)
    return results, heatmap_png(cam, img.size)
