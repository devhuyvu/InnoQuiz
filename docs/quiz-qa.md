# Kiểm thử giao diện và các luồng trắc nghiệm

## Quyết định giao diện

- Trang chủ ưu tiên tìm đề theo môn, tiếp theo là bốn đường vào ôn tập, thi thử, flashcard và phòng thi. Banner ngắn để vẫn thấy danh sách đề thật. Các thông tin trên thẻ đề lấy từ API.
- Kho đề có bộ lọc tìm kiếm theo môn và ngành, cỡ trang và bộ lọc trên URL. Bộ lọc dùng được bằng bàn phím và tìm tiếng Việt không dấu trong danh sách lựa chọn. Ô tìm đề truy vấn tiêu đề và tên môn học.
- Lấy ý tưởng tách nhập, xem trước và xuất bản từ [EduQuiz](https://eduquiz.vn/), phân luồng kho câu hỏi và bài được giao từ [Azota](https://azota.vn/), và lối vào các cách học từ [Wayground](https://wayground.com/). Giao diện Inno Quiz dùng màu, minh họa và icon nhận diện riêng.

## Các kiểm thử có thể chạy lại

1. Tại `front-end`, chạy `npm run build`, `npm run test:unit`, `npm run test:converter`, `npm run test:web`, và `npm run test:pet`. Kết quả build nằm tại `front-end/dist`.
2. Tại `quiz-backend`, chạy `npm test`. Trỏ `DATABASE_URL` tới PostgreSQL dùng riêng cho kiểm thử. Đặt `PET_TEST_USE_CONFIG=1` rồi chạy `npm run test:pet` để bật ca tích hợp cơ sở dữ liệu.
3. Từ backend, dùng cùng PostgreSQL thử nghiệm và chạy `npm run test:web -- --serve`. Đặt `E2E_READY_FILE` thành đường dẫn tệp JSON dùng cho lần chạy. Khi thấy thông báo `READY`, lược đồ thử nghiệm đã có đề và tài khoản. Mặc định API nghe cổng 3220. Biến `E2E_PORT` đổi cổng khi cần.
4. Từ frontend, đặt `VITE_BASE_URL=http://127.0.0.1:3220/v1` và chạy `npm run dev -- --host 127.0.0.1`. Dùng đúng cổng API nếu đã đổi. Tại thư mục gốc, đặt `E2E_READY_FILE` trỏ tới cùng tệp JSON, đặt `E2E_WEB_URL` theo URL của Vite nếu khác cổng mặc định 5173. Với Python có Playwright và Chrome, chạy `python front-end/scripts/browser-e2e.py`.
5. Đóng frontend sau khi kiểm thử. Nhấn Enter trong terminal của backend đang ở chế độ `--serve` để đóng API và xóa lược đồ thử nghiệm.

## Thông báo toàn hệ thống

- Chạy `npx prisma migrate deploy` từ backend để tạo bảng thông báo và bổ sung các cột môn học còn thiếu trong lịch sử migration. Khi dựng môi trường kiểm thử mới, dùng cơ sở dữ liệu riêng với schema `public`. Migration cũ `20260929130000_add_answer_media` tìm tên kiểu trên toàn cơ sở dữ liệu, nên có thể lỗi nếu chạy trong schema mới dùng chung với schema đã có kiểu `QuestionMediaType`.
- Quản trị viên vào **Báo cáo & Hệ thống → Thông báo hệ thống**, soạn tiêu đề và nội dung, xem trước rồi chọn **Gửi toàn hệ thống**.
- Chuông đồng bộ khi mở và định kỳ mỗi 45 giây khi trang đang hiển thị. Chuông hiển thị tối đa 30 thông báo hệ thống gần nhất chưa bị ẩn. Đánh dấu đã đọc hoặc ẩn chỉ ảnh hưởng đến tài khoản hiện tại. Người đăng nhập sau vẫn có thể nhận thông báo.
- HTTP E2E kiểm tra quyền gửi, hai yêu cầu gửi đồng thời, nhật ký và trạng thái riêng từng tài khoản. Chrome E2E kiểm tra gửi qua màn hình quản trị và đọc trên giao diện điện thoại.

## Ca PDF

| Tệp kiểm thử | Kết quả mong đợi |
| --- | --- |
| `front-end/scripts/fixtures/reading.pdf` | Ba câu. Hai câu đầu giữ cùng đoạn đọc dù đoạn trải qua nhiều trang. Câu thứ ba độc lập. Lưu nháp rồi mở lại phải giữ đúng đoạn đọc. |
| `front-end/scripts/fixtures/prose.pdf` | Không có câu hỏi. Văn bản vẫn có thể chỉnh sửa và chuyển đổi lại. Không có hành động đưa kết quả rỗng sang trình tạo đề. |
| `front-end/scripts/fixtures/colored-answers.pdf` | Nền vàng, chữ đỏ, vùng đỏ và chú thích màu đỏ xác định đáp án. Màu ở câu hỏi được bỏ qua. Câu một lựa chọn có dấu màu mâu thuẫn phải chờ người dùng kiểm tra. |
| `front-end/scripts/fixtures/inline-keys-shared-images.pdf` | Đọc khóa dạng mũi tên cuối câu, kể cả khi sang trang. Tiêu đề phần được nối đủ, nhãn số câu của đề gốc được bỏ khỏi nội dung, dòng mã giữ số thứ tự. Một ảnh được dùng lại ở bốn câu trên ba trang vẫn gắn đúng vào từng câu. |
| PDF chỉ có ảnh scan | Thông báo cần chuyển ảnh thành văn bản bằng OCR. Trình chuyển đổi hiện không tự chạy OCR. |
| Hai PDF ôn tập có sẵn trong repository | Bộ kiểm thử hồi quy chạy PDF.js sản xuất và lần lượt kiểm tra kết quả 261 và 462 câu hỏi. |
