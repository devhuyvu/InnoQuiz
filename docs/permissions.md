# Quyền truy cập Inno Quiz HUBT

Máy chủ xác nhận tài khoản đã kích hoạt, email đã xác minh và phiên còn hiệu lực. Mỗi yêu cầu lấy lại vai trò, ngành, lớp và mã sinh viên hiện tại. Tài khoản cũ có vai trò `USER` được xử lý như `STUDENT`. Giao diện dùng `GET /v1/auth/me` để xác nhận vai trò trước khi mở trang riêng.

## Ma trận quyền

| Thao tác | Khách | Sinh viên | Giảng viên | Quản trị viên |
| --- | --- | --- | --- | --- |
| Xem đề đã xuất bản | Đề cho mọi ngành | Mọi ngành, đúng ngành hoặc tự soạn | Mọi ngành | Mọi ngành |
| Chuyển PDF, Word thành câu hỏi trên trình duyệt | Có | Có | Có | Có |
| Lưu đề, chỉnh sửa đề bằng trình soạn, tải ảnh | Cần đăng nhập | Đề của mình | Đề của mình | Đề của mình |
| Xem hồ sơ qua đường dẫn tài khoản | Không | Chính mình | Chính mình | Mọi tài khoản |
| Bổ sung mã sinh viên, ngành, lớp còn trống | Không | Chính mình | Không | Quản lý sinh viên |
| Tạo lớp học tập, giao bài, mở phòng | Không | Không | Đề và lớp được phép dùng | Toàn hệ thống |
| Theo dõi, đóng phòng, công bố kết quả, nộp thay | Không | Không | Hoạt động mình tổ chức | Toàn hệ thống |
| Xem chi tiết, phúc khảo và xuất báo cáo bài làm | Không | Xem kết quả của mình khi được công bố | Theo phạm vi giảng dạy bên dưới | Toàn hệ thống |
| Quản lý vai trò, trạng thái tài khoản, hỗ trợ, nhật ký | Không | Không | Không | Có |
| Gửi thông báo toàn hệ thống | Không | Không | Không | Có |
| Nhận thông báo, đánh dấu đã đọc hoặc ẩn trong tài khoản | Không | Có | Có | Có |
| Truy cập cổng nội bộ | Không | Không | `/teacher` | `/admin` |

## Các giới hạn theo dữ liệu

- **Hồ sơ.** Sinh viên chỉ được điền dữ liệu học tập còn thiếu. Ngành và lớp mới phải đang hoạt động, mở đăng ký và khớp nhau. Sau khi đã gán, việc đổi mã sinh viên, chuyển ngành hoặc chuyển lớp do quản trị viên thực hiện. Đổi ngành sẽ bỏ lớp cũ nếu không chỉ định lớp mới phù hợp.
- **Danh sách giảng dạy.** Giảng viên thấy sinh viên tham gia lớp học tập của mình hoặc thuộc lớp hành chính đã có hoạt động do mình tổ chức. Tìm kiếm và lọc lớp luôn áp dụng trong phạm vi này. Khi tạo hoạt động mới, giảng viên chỉ chọn được lớp học tập do mình quản lý và lớp hành chính đang hoạt động trong ngành được gán. Giảng viên chưa có ngành vẫn có thể tạo lớp học tập hoặc mở phòng không gắn lớp.
- **Bài làm.** Giảng viên có quyền với lượt làm trong hoạt động của mình và lượt làm độc lập trên đề mình soạn. Khi quản trị viên dùng lại đề của một giảng viên cho phòng khác, quyền tác giả không cấp quyền xem chi tiết hay phúc khảo bài làm của phòng đó. Phúc khảo chỉ áp dụng cho bài đã nộp và cần lý do.
- **Đề và hình ảnh.** Trình soạn kiểm tra tác giả. Cổng quản trị có chức năng riêng để quản lý trạng thái, câu hỏi và xóa đề. Sau khi có lượt làm, hệ thống khóa nội dung, đáp án và ảnh câu hỏi để bảo toàn kết quả. Tác giả vẫn được đổi ảnh bìa. Máy chủ chỉ nhận tải tệp khi đã đăng nhập. Thư mục tài liệu nhập gốc nằm ngoài các thư mục phục vụ công khai. Ảnh giao diện, ảnh đại diện và ảnh đề vẫn có thể đọc khi biết URL.
- **Tài khoản.** Đổi quyền hoặc trạng thái qua quản trị sẽ thu hồi các phiên của tài khoản đích và ghi nhật ký. Đường dẫn quản lý sinh viên chỉ nhận tài khoản sinh viên. Quản trị viên không thể tự hạ quyền, khóa hoặc xóa tài khoản đang mang vai trò quản trị.

## Kiểm tra hồi quy

1. Từ thư mục backend đã cài thư viện và tạo Prisma Client, chạy `npm test`. Các kiểm thử quyền dùng dữ liệu giả lập. Kiểm tra kết quả `fail 0`.
2. Với PostgreSQL thử nghiệm riêng, chạy `npm run test:web` trong cùng thư mục. Bộ kiểm thử tạo lược đồ tạm và xóa lược đồ đó sau khi chạy. Kiểm tra các dòng `PASS` và mã thoát 0.
3. Trên giao diện, mở đường dẫn phòng thi khi chưa đăng nhập, đăng nhập sinh viên và kiểm tra mã phòng được giữ nguyên. Khi mở trực tiếp `/teacher` hoặc `/admin` bằng tài khoản sinh viên, giao diện phải hiển thị trang 403.
