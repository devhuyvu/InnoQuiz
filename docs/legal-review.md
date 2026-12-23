# Pháp lý và quyền dữ liệu tại Inno Quiz

Đối chiếu cho nền tảng hỗ trợ học tập HUBT, theo mốc cập nhật ngày 22/12/2026.

| Văn bản | Những phần đã áp dụng trong ứng dụng |
| --- | --- |
| [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/?docid=214590&pageid=27160), hiệu lực 01/01/2026 | Các quyền tại Điều 4, sự đồng ý và rút lại tại Điều 9–10, thông tin về sửa và xóa, lưu ý về quyền của trẻ em tại Điều 24. |
| [Nghị định 356/2025/NĐ-CP](https://vanban.chinhphu.vn/?classid=1&docid=216387&pageid=27160), hiệu lực 01/01/2026 | Điều 5 và 6 về tiếp nhận yêu cầu, thời hạn phản hồi và chứng minh lựa chọn đồng ý. Khi đăng ký, xác nhận điều khoản và đồng ý xử lý dữ liệu tài khoản là hai ô riêng. Máy chủ lưu phiên bản và thời điểm cùng tài khoản trước khi cấp mã xác minh. |
| [Nghị định 392/2026/NĐ-CP](https://vanban.chinhphu.vn/default.aspx?classid=0&docid=220055&pageid=27160) | Chương VII sửa các thủ tục hành chính liên quan đến bảo vệ dữ liệu. Nội dung xử lý yêu cầu tại Điều 5 và đồng ý tại Điều 6 của Nghị định 356 vẫn là cơ sở cho giao diện. |
| [Văn bản hợp nhất Luật Sở hữu trí tuệ 160/2026/VBHN-LQ-VPQH](https://vanban.chinhphu.vn/?docid=219876&orggroupid=1&pageid=27160) | Điều 25 và điều kiện dùng ngoại lệ. Hướng dẫn ghi nguồn, giới hạn chia sẻ đoạn trích, kiểm quyền đăng tài liệu và gửi báo cáo vi phạm. |

## Vận hành khi triển khai

- Điền tên pháp lý của bên kiểm soát dữ liệu qua `VITE_DATA_CONTROLLER_NAME` và xác minh thông tin liên hệ công khai. Quyền truy cập theo vai trò được mô tả trong [ma trận quyền](permissions.md).
- Trang `/contact?topic=privacy` tiếp nhận yêu cầu về dữ liệu. `/contact?topic=copyright` tiếp nhận báo cáo bản quyền. Người gửi nhận mã yêu cầu để trao đổi. Hộp thư quản trị hiển thị cùng mã. Nhân sự vận hành cần xác minh người gửi, theo dõi hạn và ghi lại việc xử lý.
- Rà soát thời hạn lưu hồ sơ, bài làm, nhật ký, ảnh và bản sao lưu theo mục đích và quy định áp dụng. Biểu mẫu và hộp thư chưa tự động xuất hoặc xóa dữ liệu, lập hồ sơ đánh giá tác động, hay xử lý sự cố. Cần xác định bên xử lý dữ liệu, nơi lưu trữ thực tế và nghĩa vụ đánh giá, thông báo hoặc chuyển dữ liệu trước khi triển khai.
- Trình chuyển đổi đọc tệp nguồn tại trình duyệt. Nội dung và hình ảnh được lưu khi người dùng đưa vào đề và lưu. URL ảnh có thể truy cập trực tiếp, nên chọn ảnh phù hợp phạm vi công bố. Danh mục công khai chỉ truy vấn các đề đã xuất bản nằm trong phạm vi của tài khoản hiện tại.
