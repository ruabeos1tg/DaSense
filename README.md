# DaSense

Website của đồ án **Nghiên cứu mô hình Mamba kết hợp cơ chế chú ý đa tỷ lệ trong nhận diện một số bệnh da**.

> Kết quả chỉ mang tính tham khảo, không thay thế chẩn đoán của bác sĩ.

## Chạy website (Windows)
Bấm đúp `CHAY_WEB.bat`, rồi mở http://127.0.0.1:5000

## Tài khoản
- Người đăng ký đầu tiên là quản trị viên. Khách vẫn soi da được, đăng nhập để lưu lịch sử.
- Dữ liệu nằm ở `%LOCALAPPDATA%\DaSense`, không mất khi thay bản website mới.
- Ảnh gốc không được lưu. DaSense ghi nhãn dự đoán và điểm để thống kê; chỉ lưu ảnh thu nhỏ và kết quả khi người dùng bật ô lưu. Xóa ảnh đã lưu ở trang **Lịch sử**.
- Quên mật khẩu admin: mở cmd trong `backend`, chạy `.venv\Scripts\python.exe accounts.py ten_dang_nhap`

## Mô hình website dùng
Website tự chọn theo thứ tự:
1. `backend/models/skin_mamba.pt`: Mamba + chú ý đa tỷ lệ, có sau khi huấn luyện
2. `backend/model/skin_model.h5`: MobileNetV2, mô hình cơ sở ban đầu

## Huấn luyện trên Kaggle
1. Kaggle > Create > Notebook > File > Import Notebook, chọn `HuanLuyen_Kaggle.ipynb`
2. Add Input: `skin-cancer-mnist-ham10000` (kmader). Accelerator: GPU T4 x2. Internet: On
3. Save Version > Save & Run All
4. Tải `ket_qua_mamba.zip`, giải nén đè lên thư mục `skin-disease-detector`, chạy lại website

## Huấn luyện trên máy có GPU NVIDIA (từ 8 GB)
    pip install -r requirements-train.txt
    python train_mamba.py --data-root ../data --variant all
Thiếu bộ nhớ thì thêm `--batch-size 8`.

## Quy trình đánh giá
- Chia 70/15/15 theo `lesion_id`, ảnh cùng một tổn thương luôn nằm chung một tập
- Chọn mô hình bằng macro F1 trên tập val, chỉ báo cáo số liệu trên tập test
- Báo cáo precision/recall/F1 từng lớp, ma trận nhầm lẫn và `high_risk_recall` cho nhóm `akiec`, `bcc`, `mel`
- Bốn biến thể so sánh: `base`, `msa`, `mamba`, `full`

Chạy kiểm tra đầu vào nhanh trong `backend`:

    .venv\Scripts\python.exe -m unittest -v test_input_checks

## Giới hạn kiểm tra ảnh
- Cổng ảnh hiện dùng ngưỡng màu da sơ bộ, không phải bộ phân loại ảnh da đã huấn luyện. Nó chặn nhiều ảnh màu không phù hợp nhưng không thể bảo đảm chặn mọi ảnh ngoài miền.
- Mã nguồn hiện chưa kèm HAM10000 hoặc bộ ảnh “không phải da”, nên chưa có đánh giá độc lập cho cổng này và chưa thể huấn luyện bộ phân loại nhị phân. Cần bổ sung ảnh dương tính/âm tính đã gán nhãn và kiểm tra trên tập giữ riêng trước khi dùng thay cổng màu.
- Cảnh báo điểm thấp, hai lớp đứng đầu gần nhau, ảnh tối/sáng, tương phản thấp hoặc mờ chỉ là hướng dẫn; ngưỡng chưa được hiệu chuẩn trên dữ liệu lâm sàng.

## Cấu trúc
    backend/app.py            máy chủ Flask, API, lịch sử (SQLite)
    backend/model.py          nạp mô hình, dự đoán, Grad-CAM
    backend/accounts.py       tài khoản, đăng nhập, quản trị
    backend/mamba_model.py    kiến trúc Mamba + chú ý đa tỷ lệ
    backend/train_mamba.py    huấn luyện và đánh giá
    backend/results/          kết quả thực nghiệm (tự sinh)
    frontend/                 soi da, cẩm nang, 7 nhóm bệnh, lịch sử
    frontend/content.js       nội dung bài viết, sửa hoặc thêm bài ở đây
