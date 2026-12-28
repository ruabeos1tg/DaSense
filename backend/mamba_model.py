"""Mô hình Mamba kết hợp cơ chế chú ý đa tỷ lệ cho bài toán phân loại bệnh da.

Luồng xử lý:
    Ảnh 224x224
      -> MobileNetV2 (cắt ở stride 16)      : đặc trưng cục bộ, 14x14x96
      -> Chú ý đa tỷ lệ (MultiScaleAttention): nhìn tổn thương ở 3 kích thước cửa sổ
      -> Khối Mamba hai chiều (x2)          : liên hệ giữa mọi vùng của ảnh
      -> Gộp trung bình -> 7 lớp

Viết bằng PyTorch thuần, KHÔNG cần thư viện mamba-ssm (vốn đòi Linux + CUDA),
nên chạy được trên Windows và CPU.

Tham khảo: Gu & Dao (2023), "Mamba: Linear-Time Sequence Modeling with
Selective State Spaces"; Zhu và cộng sự (2024), "Vision Mamba" (quét hai chiều);
Li và cộng sự (2019), "Selective Kernel Networks" (chọn tỷ lệ bằng softmax).
"""

import math

import torch
import torch.nn as nn
import torch.nn.functional as F

IMG_SIZE = 224

# Bốn biến thể dùng cho thí nghiệm loại bỏ thành phần (ablation study)
VARIANTS = {
    "base": {"use_msa": False, "use_mamba": False, "name": "MobileNetV2 rút gọn"},
    "msa": {"use_msa": True, "use_mamba": False, "name": "Thêm chú ý đa tỷ lệ"},
    "mamba": {"use_msa": False, "use_mamba": True, "name": "Thêm Mamba"},
    "full": {"use_msa": True, "use_mamba": True, "name": "Mamba + chú ý đa tỷ lệ"},
}


class MultiScaleAttention(nn.Module):
    """Chú ý đa tỷ lệ.

    1. Ba nhánh tích chập theo chiều sâu 3x3, 5x5, 7x7 nhìn ảnh ở ba tỷ lệ.
    2. Với mỗi kênh, softmax chọn nên tin nhánh nào hơn.
    3. Bản đồ chú ý không gian nhấn mạnh vị trí quan trọng.
    """

    def __init__(self, dim, kernels=(3, 5, 7), reduction=4):
        super().__init__()
        self.branches = nn.ModuleList(
            nn.Sequential(
                nn.Conv2d(dim, dim, k, padding=k // 2, groups=dim, bias=False),
                nn.BatchNorm2d(dim),
                nn.GELU(),
            )
            for k in kernels
        )
        hidden = max(dim // reduction, 16)
        self.squeeze = nn.Sequential(nn.Linear(dim, hidden), nn.GELU())
        self.select = nn.Linear(hidden, dim * len(kernels))
        self.spatial = nn.Conv2d(2, 1, 7, padding=3)
        self.project = nn.Sequential(nn.Conv2d(dim, dim, 1, bias=False), nn.BatchNorm2d(dim))

    def forward(self, x):
        feats = torch.stack([branch(x) for branch in self.branches], dim=1)  # B,S,C,H,W
        b, s, c, _, _ = feats.shape
        context = feats.sum(1).mean((2, 3))
        weights = self.select(self.squeeze(context)).view(b, s, c, 1, 1).softmax(dim=1)
        fused = (feats * weights).sum(1)
        pooled = torch.cat([fused.mean(1, keepdim=True), fused.amax(1, keepdim=True)], dim=1)
        fused = fused * torch.sigmoid(self.spatial(pooled))
        return x + self.project(fused)


class SelectiveSSM(nn.Module):
    """Mô hình không gian trạng thái có chọn lọc (S6), phần lõi của Mamba.

    h_t = exp(dt*A) * h_{t-1} + dt*B * x_t ;   y_t = C * h_t + D * x_t
    trong đó dt, B, C được tính từ chính đầu vào, nhờ vậy mô hình "chọn"
    thông tin nào nên nhớ, thông tin nào nên quên.
    """

    def __init__(self, dim, state=16, dt_min=0.001, dt_max=0.1):
        super().__init__()
        self.state = state
        self.dt_rank = math.ceil(dim / 16)
        self.to_params = nn.Linear(dim, self.dt_rank + 2 * state, bias=False)
        self.to_dt = nn.Linear(self.dt_rank, dim)
        self.log_a = nn.Parameter(torch.log(torch.arange(1, state + 1).float()).repeat(dim, 1))
        self.skip = nn.Parameter(torch.ones(dim))

        nn.init.uniform_(self.to_dt.weight, -self.dt_rank ** -0.5, self.dt_rank ** -0.5)
        dt = torch.exp(torch.rand(dim) * (math.log(dt_max) - math.log(dt_min)) + math.log(dt_min))
        with torch.no_grad():  # nghịch đảo softplus để dt ban đầu nằm trong [dt_min, dt_max]
            self.to_dt.bias.copy_(dt + torch.log(-torch.expm1(-dt)))

    def forward(self, x):  # x: B,L,D
        with torch.autocast(device_type=x.device.type, enabled=False):  # float32 cho ổn định
            x = x.float()
            dt, b, c = self.to_params(x).split([self.dt_rank, self.state, self.state], dim=-1)
            dt = F.softplus(self.to_dt(dt)).unsqueeze(-1)  # B,L,D,1
            decay = torch.exp(-dt * self.log_a.exp())  # B,L,D,N
            inp = dt * b.unsqueeze(2) * x.unsqueeze(-1)  # B,L,D,N
            h = x.new_zeros(x.shape[0], x.shape[2], self.state)
            out = []
            for decay_t, inp_t, c_t in zip(decay.unbind(1), inp.unbind(1), c.unbind(1)):
                h = decay_t * h + inp_t
                out.append((h * c_t.unsqueeze(1)).sum(-1))
            return torch.stack(out, dim=1) + x * self.skip


class BiMambaBlock(nn.Module):
    """Khối Mamba quét chuỗi vùng ảnh theo hai chiều: xuôi và ngược."""

    def __init__(self, dim, expand=2, state=16, dropout=0.1):
        super().__init__()
        inner = dim * expand
        self.norm = nn.LayerNorm(dim)
        self.expand = nn.Linear(dim, inner * 2)
        self.conv_f = nn.Conv1d(inner, inner, 3, padding=1, groups=inner)
        self.conv_b = nn.Conv1d(inner, inner, 3, padding=1, groups=inner)
        self.ssm_f = SelectiveSSM(inner, state)
        self.ssm_b = SelectiveSSM(inner, state)
        self.out = nn.Linear(inner, dim)
        self.drop = nn.Dropout(dropout)

    @staticmethod
    def _scan(x, conv, ssm):
        return ssm(F.silu(conv(x.transpose(1, 2)).transpose(1, 2)))

    def forward(self, x):  # B,L,C
        value, gate = self.expand(self.norm(x)).chunk(2, dim=-1)
        forward = self._scan(value, self.conv_f, self.ssm_f)
        backward = self._scan(value.flip(1), self.conv_b, self.ssm_b).flip(1)
        return x + self.drop(self.out((forward + backward) * F.silu(gate)))


class SkinMamba(nn.Module):
    def __init__(self, num_classes=7, dim=128, depth=2, use_msa=True, use_mamba=True, pretrained=False):
        super().__init__()
        from torchvision.models import MobileNet_V2_Weights, mobilenet_v2

        weights = MobileNet_V2_Weights.IMAGENET1K_V1 if pretrained else None
        self.backbone = mobilenet_v2(weights=weights).features[:14]  # 96 kênh, 14x14
        self.project = nn.Sequential(nn.Conv2d(96, dim, 1, bias=False), nn.BatchNorm2d(dim), nn.GELU())
        self.msa = MultiScaleAttention(dim) if use_msa else nn.Identity()
        self.use_mamba = use_mamba
        if use_mamba:
            self.pos = nn.Parameter(torch.zeros(1, (IMG_SIZE // 16) ** 2, dim))
            nn.init.trunc_normal_(self.pos, std=0.02)
            self.blocks = nn.Sequential(*[BiMambaBlock(dim) for _ in range(depth)])
        self.norm = nn.LayerNorm(dim)
        self.head = nn.Sequential(nn.Dropout(0.3), nn.Linear(dim, num_classes))

    def features(self, x):
        x = self.msa(self.project(self.backbone(x)))
        b, c, h, w = x.shape
        tokens = x.flatten(2).transpose(1, 2)
        if self.use_mamba:
            tokens = self.blocks(tokens + self.pos)
        return self.norm(tokens).transpose(1, 2).reshape(b, c, h, w)

    def classify(self, feats):
        return self.head(feats.mean((2, 3)))

    def forward(self, x):
        return self.classify(self.features(x))


def build_model(variant="full", num_classes=7, pretrained=False):
    cfg = VARIANTS[variant]
    return SkinMamba(num_classes, use_msa=cfg["use_msa"], use_mamba=cfg["use_mamba"], pretrained=pretrained)
