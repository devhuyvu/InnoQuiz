# Đăng nhập Google và Facebook trong Quiz-Hub

Người mới chọn **Đăng ký bằng Google**, xác nhận tài khoản Google rồi điền thông tin sinh viên và đồng ý điều khoản trên Quiz-Hub. Tài khoản mới có vai trò sinh viên và dùng Google để đăng nhập. Địa chỉ Gmail hoặc Google Workspace được Google xác minh dùng ngay. Với email do bên khác quản lý, Quiz-Hub gửi thêm mã OTP trước khi kích hoạt. Người dùng có thể đặt mật khẩu Quiz-Hub sau qua mục **Quên mật khẩu**.

Người đã có tài khoản Quiz-Hub đăng nhập như thường rồi vào **Hồ sơ → Bảo mật** để liên kết Google hoặc Facebook bằng mật khẩu hiện tại. Quiz-Hub không tự ghép tài khoản theo email. Hồ sơ, vai trò, bài thi, lịch sử học và cơ chế phiên của tài khoản được giữ nguyên.

## Cấu hình khi triển khai

1. Chọn địa chỉ HTTPS thực tế của frontend. Thêm origin đó vào `CORS_ORIGIN` của backend. Callback phải đi qua SPA và vào đúng route tương ứng tại cùng origin đã khởi tạo yêu cầu. Trên Vercel, route callback có `Referrer-Policy: no-referrer` và `Cache-Control: no-store`. Nếu dùng máy chủ khác, cấu hình hai header này tại route callback và tránh ghi query của callback hoặc phản hồi OAuth vào log.
2. Với Google, cấu hình màn hình đồng ý OAuth, tạo client loại **Web application** và thêm địa chỉ `<frontend>/auth/social/google/callback` vào **Authorized redirect URIs**. Thêm tài khoản kiểm thử ở Google Cloud Console trước khi mở rộng quyền truy cập. [Hướng dẫn OpenID Connect của Google](https://developers.google.com/identity/openid-connect/openid-connect).
3. Với Facebook, cấu hình **Facebook Login** cho ứng dụng web, bật luồng OAuth web và thêm `<frontend>/auth/social/facebook/callback` vào **Valid OAuth Redirect URIs**. Chọn phiên bản Graph API còn được hỗ trợ cho ứng dụng. Kiểm tra yêu cầu chế độ phát triển, vai trò tài khoản thử và điều kiện phát hành ứng dụng trên Meta. [Cách chạy thử Facebook Login](https://developers.facebook.com/docs/graph-api/get-started/), [Phiên bản Graph API](https://developers.facebook.com/docs/graph-api/guides/versioning/).
4. Từ thư mục `quiz-backend`, kiểm tra các migration đang chờ bằng `npx --no-install prisma migrate status` trên đúng database được chọn cho triển khai. Áp dụng danh sách migration đã được duyệt bằng `npx --no-install prisma migrate deploy`, rồi sinh Prisma Client bằng `npm run db:generate`. Migration `20261223120000_social_sign_in` tạo hai bảng cho liên kết và yêu cầu OAuth ngắn hạn. Nếu database có migration khác đang chờ, kiểm tra phạm vi trước khi dùng `migrate deploy` vì lệnh này áp dụng toàn bộ migration đang chờ. [Prisma Migrate](https://www.prisma.io/docs/orm/reference/prisma-cli-reference#migrate-deploy).
5. Đặt biến môi trường ở **backend** rồi khởi động lại. Điền đủ nhóm biến của từng nhà cung cấp để hiện nút tương ứng trên frontend. Các địa chỉ trong ví dụ là chỗ điền cấu hình, không phải địa chỉ sản xuất.

   ```dotenv
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   GOOGLE_REDIRECT_URI=https://quiz.example.invalid/auth/social/google/callback

   FACEBOOK_APP_ID=
   FACEBOOK_APP_SECRET=
   FACEBOOK_REDIRECT_URI=https://quiz.example.invalid/auth/social/facebook/callback
   FACEBOOK_GRAPH_VERSION=
   ```

6. Dùng một tài khoản thử đã xác minh trên môi trường triển khai. Kiểm tra đăng nhập mật khẩu, liên kết trong mục Bảo mật, đăng xuất, đăng nhập bằng từng nhà cung cấp đã bật và gỡ liên kết. Sau khi gỡ, lần đăng nhập mới qua nhà cung cấp đó bị từ chối. Có thể thu hồi các phiên cũ trong danh sách thiết bị tại mục Bảo mật.

## Kiểm thử và giới hạn

- `npm run test:web` trong `quiz-backend` kiểm tra trạng thái tắt khi thiếu cấu hình.
- `npm run test:web -- --social` kiểm tra hai nhà cung cấp giả lập qua API thật và PostgreSQL cách ly. Các yêu cầu gọi ra Google và Meta được giả lập trong `tests/social-login-fixtures.mjs`, chỉ được nạp bởi bộ chạy kiểm thử. Ứng dụng lúc chạy sử dụng endpoint cố định của nhà cung cấp, xác nhận phiên OAuth một lần và chỉ phát hành phiên Quiz-Hub sau khi mã định danh khớp liên kết. [Xác minh token Facebook](https://developers.facebook.com/docs/facebook-login/guides/%20access-tokens/debugging/).
- Bộ `front-end/scripts/browser-e2e.py` chạy cả hai callback giả lập khi backend test được khởi động với `--social --serve`. Dùng các biến `E2E_READY_FILE`, `E2E_WEB_URL` và `E2E_PORT` của bộ E2E hiện có. Bản build kiểm thử trỏ `VITE_BASE_URL` về API cách ly. Bộ chạy trình duyệt chặn điều hướng đến nhà cung cấp trong chính ngữ cảnh kiểm thử.
- Chưa xác minh màn hình đồng ý, thiết lập miền, yêu cầu duyệt ứng dụng, giới hạn API hoặc đăng nhập với tài khoản thật trên Google và Meta. Migration cần được áp dụng vào database triển khai sau khi duyệt. Giữ biến OAuth trống ở môi trường chưa cấu hình.
