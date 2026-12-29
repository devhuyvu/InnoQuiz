# Kiến trúc Redis và Kafka cho Quiz-Hub

**Bản thí điểm P0, P1 và P3.** Thiết kế được đối chiếu với `main` tại commit `6634f00` và phép đo production của API danh sách đề. Phần cuối ghi các bước chạy bản thí điểm và điều kiện bật trên staging.

## 1. Quyết định đề xuất

| Ưu tiên | Triển khai ở đâu | Vì sao |
|---|---|---|
| P0 | Đo thời gian theo từng bước trong API, kiểm tra vùng chạy Vercel và PostgreSQL, kiểm tra pool kết nối | Lần đo trên production vẫn mất khoảng 6,5 giây ở p95 dù đã tối ưu truy vấn. Cần biết hàm khởi động, chờ kết nối hay truy vấn chiếm bao nhiêu thời gian. |
| P1 | Redis cho trang đầu danh sách đề công khai | Nhiều khách lấy cùng dữ liệu. Dùng cache chung giữa các instance giúp giảm số lần chạy truy vấn, đặc biệt khi 100 người vào cùng lúc. |
| P2 | Redis cho dữ liệu dùng chung như danh mục, ngành và cấu hình banner công khai khi số liệu chứng minh có tải đáng kể | Các dữ liệu này được nhiều màn hình đọc lặp. Tách cache riêng theo loại để quản lý thời hạn và cập nhật. |
| P3 | PostgreSQL outbox và Kafka cho sự kiện nộp bài, thí điểm với báo cáo tổng hợp | Báo cáo có thể xử lý sau khi lưu kết quả. Worker có thể đọc lại và xử lý lại sự kiện khi lỗi, giúp nộp bài ít phụ thuộc vào tác vụ nền. |
| P4 | Mở rộng sự kiện thông báo hệ thống, bộ đếm rate limit dùng chung hoặc báo cáo theo nhu cầu đã đo | Mỗi phần có tác động đến trải nghiệm và vận hành khác nhau. Đo riêng rồi duyệt từng phần. |

PostgreSQL lưu dữ liệu chính thức của đề thi, quyền, phiên đăng nhập, bài làm, điểm và trạng thái đã đọc. Redis lưu dữ liệu tạm có thể dựng lại. Kafka truyền sự kiện đã phát sinh để các worker xử lý theo tiến độ riêng. Chấm điểm, kiểm tra quyền xem kết quả và ghi nhận XP vẫn hoàn tất theo giao dịch hiện tại trước khi trả kết quả.

## 2. Hiện trạng dự án

| Phần | Hiện trạng quan sát được | Hàm ý cho thiết kế |
|---|---|---|
| Hosting | Vercel định tuyến `/v1/*` vào Express trong `quiz-backend`. Frontend Vite phục vụ cùng tên miền. [Cấu hình Vercel](../vercel.json) | Giữ đường dẫn API và frontend. Worker Kafka chạy ở dịch vụ riêng có tiến trình thường trực. |
| PostgreSQL | Prisma dùng `@prisma/adapter-pg` với một `pg.Pool` ở cấp module. `vercel.json` không khai báo vùng chạy. Vùng Function, vùng DB, loại pooler đang dùng và giới hạn kết nối production cần xác minh trên môi trường thực. [Kết nối PostgreSQL](../quiz-backend/src/config/DB.js) | Đo mức chờ pool và số kết nối trước khi chỉnh kích thước. Mỗi instance có pool riêng. |
| Danh sách đề | `GET /v1/quizzes` lọc đề đã xuất bản theo quyền, ngành, danh mục và từ khóa. Bản hiện tại đếm câu hỏi và lượt làm sau khi lấy trang, đồng thời gộp các truy vấn trùng trong một instance. [Quiz service](../quiz-backend/src/services/quiz.service.js), [Quyền xem đề](../quiz-backend/src/domain/quiz-integrity.js) | Cache chia sẻ giữa các instance có giá trị ở danh sách khách. Danh sách của sinh viên còn phụ thuộc ngành và đề do chính họ tạo. |
| Kiểm tra truy cập | Middleware kiểm tra chặn truy cập qua PostgreSQL trước khi xử lý route. Một số bộ đếm truy cập hiện nằm trong bộ nhớ tiến trình. [Middleware](../quiz-backend/src/middlewares/rateLimiter.js), [Dịch vụ bảo mật](../quiz-backend/src/services/security.service.js) | Một Redis cache hit vẫn đi qua kiểm tra truy cập. Phải đo phần này riêng. Rate limit phân tán là thay đổi chính sách vận hành riêng. |
| Bài làm | `saveAnswer` và `submitSession` dùng giao dịch DB. Nộp bài khóa phiên, lưu bài, chấm điểm và ghi XP khi đủ điều kiện. Cưỡng chế nộp bài gọi lại cùng luồng này. [Lượt làm bài](../quiz-backend/src/services/attempt.service.js), [Hoạt động lớp](../quiz-backend/src/services/activity.service.js) | Ghi thêm sự kiện hoàn thành vào cùng giao dịch. Worker chỉ làm tác vụ phát sinh sau khi giao dịch thành công. |
| Giám sát phòng thi | Màn hình giám sát gọi lại API mỗi 15 giây. Thao tác như cưỡng chế nộp bài thực thi qua API đã kiểm tra quyền. [Màn hình giám sát](../front-end/src/features/activities/ActivityPage.tsx), [Dịch vụ hoạt động](../quiz-backend/src/services/activity.service.js) | Đo tải giám sát cùng với tải nộp bài. Có thể thử bản tổng hợp chỉ phục vụ hiển thị sau khi xác định độ trễ chấp nhận được. Trạng thái thực thi và quyền điều khiển luôn đọc DB. |
| Thông báo toàn hệ thống | Một bản ghi thông báo dùng chung, còn `read` và `dismissed` lưu theo từng người. Trình duyệt hỏi lại mỗi 45 giây khi tab hiển thị và khi quay lại tab. [Thông báo](../quiz-backend/src/services/notification.service.js), [Kiểm tra định kỳ](../front-end/src/components/Notification/useSystemNotifications.ts) | Có thể giảm truy vấn định kỳ và gửi tín hiệu cập nhật về sau. Hộp thư cá nhân vẫn kiểm tra theo tài khoản. |
| Banner và dữ liệu tra cứu | Cấu hình banner công khai có endpoint riêng, frontend làm mới mỗi 60 giây khi tab hiển thị. Màn hình danh sách đề còn gọi danh mục và ngành. [Cấu hình giao diện](../quiz-backend/src/routes/site-interface.route.js), [Làm mới banner](../front-end/src/features/site-interface/SiteInterfaceProvider.tsx), [Bộ lọc danh sách](../front-end/src/features/quizzes/hooks/useQuizList.ts) | Đây là các lượt đọc công khai lặp lại. Thứ tự đưa vào cache dựa trên lưu lượng và thời gian DB đo được. |
| Nhập PDF và Word | Bộ chuyển đổi đọc tài liệu trong trình duyệt, người dùng xem trước rồi đưa vào trình soạn đề để lưu. [Bộ nhập đề](../front-end/src/features/tools/pages/PdfConverterPage.tsx), [Luồng lưu và xuất bản](../front-end/src/features/quiz-builder/hooks/useQuizBuilder.ts) | Giữ luồng hiện tại. Hàng đợi xử lý OCR chỉ có ý nghĩa nếu sau này có nhu cầu OCR phía server và dự án có kho tệp riêng tư phù hợp. |
| Đăng nhập và email xác minh | Route có xác thực và kiểm tra phiên. Email OTP và khôi phục mật khẩu có luồng gửi hiện hành. [Xác thực](../quiz-backend/src/middlewares/authMiddleware.js), [OTP](../quiz-backend/src/services/otp.service.js), [Đặt lại mật khẩu](../quiz-backend/src/services/passwordRecovery.service.js) | Phạm vi thí điểm giữ nguyên việc cấp phiên, xác minh và khôi phục tài khoản. |

### Số liệu làm mốc

- Production sau deploy `6634f00` có **100/100 HTTP 200 với dữ liệu hợp lệ**. P50 **6,31 giây**, p95 **6,51 giây**. Lần đo trước của người dùng có p95 **6,20 giây**. Hai lần đo đơn lẻ chưa đủ để quy chênh lệch cho commit.
- Một lượt gọi riêng trên production có TLS hoàn tất sau **0,25 giây**, đợi đến **4,89 giây** mới nhận byte đầu tiên. Trang chủ trả byte đầu tiên sau **0,88 giây** ở phép đo cùng đợt. Phần cần tách là thời gian thực thi Function, chờ pool, kết nối tới DB và xử lý truy vấn.
- Trên PostgreSQL kiểm thử với 2.500 đề và thêm 50 ms mỗi truy vấn để mô phỏng kết nối từ xa, p95 từ **4,78 giây xuống 0,95 giây** ở bài test 100 lượt gọi cùng trang. Đây là mốc kiểm thử có kiểm soát, chưa phải chỉ tiêu production đã đạt.

## 3. Kiến trúc sau triển khai

```mermaid
flowchart LR
    U[Trình duyệt] --> API[Vercel Express API]
    subgraph DB[PostgreSQL]
        PG[(Bảng nghiệp vụ)]
        O[(Bảng outbox)]
    end
    API --> PG
    API --> R[(Redis cho lượt đọc công khai)]
    API -->|Ghi cùng giao dịch| O
    O --> P[Worker phát sự kiện]
    P --> K[(Kafka)]
    K --> W[Worker báo cáo và thông báo]
    W --> PG
```

Vercel giữ các request HTTP ngắn. Worker chạy bằng tiến trình Node riêng, có thể dùng lại cách đóng gói từ Dockerfile backend và điều chỉnh điểm khởi động cho worker. Khi chọn nơi đặt dịch vụ, xác minh vùng PostgreSQL trước, đặt Function và Redis gần DB, đặt worker gần DB và Kafka. Chọn theo thời gian đo từ Function tới dịch vụ, khả năng kết nối và chi phí. Giới hạn thời gian của Vercel Functions khiến vòng lặp đọc Kafka liên tục phù hợp hơn với tiến trình thường trực. [Vùng Vercel](https://vercel.com/docs/regions) · [Giới hạn Functions](https://vercel.com/docs/functions/limitations) · [Dockerfile backend](../quiz-backend/Dockerfile)

## 4. P0 — Tìm phần khiến production chậm

1. Đo một lượt gọi và các đợt 10, 50, 100 yêu cầu đồng thời trên staging có dữ liệu đại diện. Dùng cùng điểm phát tải và cùng bộ lọc giữa các lần đo. Tách lần đầu sau deploy, lượt chạy đã nóng, kết quả cache hit và cache miss. Mỗi điều kiện chạy tối thiểu 3 đợt có khoảng nghỉ và ghi riêng HTTP `429`. Dùng `GET /v1/quizzes` cho trang mặc định. Kịch bản phân trang và người dùng đã đăng nhập chạy riêng với tài khoản kiểm thử và theo chính sách giới hạn hiện có.
2. Thêm đo có lấy mẫu vào Express và Prisma adapter cho `security_check_ms`, `auth_ms`, `db_pool_wait_ms`, `catalog_page_ms`, `catalog_counts_ms` và `request_ms`. Đo thời gian lấy kết nối ở tầng pool hoặc APM hỗ trợ pool. Prisma query duration và phần đợi từ client là hai số đo khác nhau. Đối chiếu `totalCount`, `idleCount`, `waitingCount`, query plan, log PostgreSQL và telemetry Vercel bằng mã request. Log theo tên route và loại bước, loại bỏ tham số SQL, token, email và nội dung bài thi.
3. Đối chiếu vùng Function, vùng PostgreSQL, giới hạn kết nối của DB và số instance ở thời điểm tải. Tính ngân sách theo `số instance × pool tối đa + kết nối worker + phần dự phòng`. Nếu chờ pool chiếm phần lớn, thử từng thay đổi trên staging gồm pooler được nhà cung cấp DB hỗ trợ, kích thước pool theo ngân sách và cơ chế đóng kết nối nhàn rỗi của Vercel. Chạy lại đường ghi bảng điểm để kiểm tra tương thích trước khi đổi cấu hình kết nối. [Quản lý pool trên Vercel](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package#database-connection-pool-management)
4. Nếu truy vấn vẫn chiếm phần lớn, lấy query plan với dữ liệu đại diện cho truy vấn trang đầu, tổng số đề, lọc ngành và kiểm tra chặn. Chỉ thêm chỉ mục khi plan đo được cho thấy cải thiện. So sánh tải ghi khi chọn chỉ mục. Với thời gian khởi tạo Function cao, đo kích thước khởi tạo và thời gian import module trước khi đổi kiến trúc.

**Sản phẩm duyệt P0** gồm bảng thời gian theo từng bước, vùng thực tế, số kết nối cao điểm và baseline production sau khi xác nhận điều kiện đo. Tiến hành P1 nếu dữ liệu cho thấy danh sách công khai có đủ lượt đọc lặp để bù chi phí một lượt gọi Redis.

## 5. P1–P2 — Đặt Redis đúng chỗ

### Danh sách đề công khai

**Điểm gắn.** Thêm lớp cache trong `quiz-backend/src/config/redis.js` và mô-đun `quiz-backend/src/services/cache/catalog-cache.js` dự kiến. Chỉ đọc cache sau middleware kiểm tra truy cập. Request có thông tin xác thực đi theo đường DB, kể cả khi xác thực tùy chọn trả về khách vì token hết hạn. `loadQuizListPage` vẫn là hàm lấy dữ liệu khi cache miss. Phạm vi ban đầu là trang đầu của khách, bộ lọc rỗng và kích thước trang mặc định. Kích thước trang được frontend dùng thường xuyên có thể thêm vào danh sách cho phép sau khi đo. Giữ chính sách `Cache-Control` hiện tại của API. [Controller danh sách](../quiz-backend/src/controllers/quiz.controller.js) · [Frontend tải danh sách](../front-end/src/features/quizzes/hooks/useQuizList.ts)

**Khóa và thời hạn.** Dùng dạng `quizhub:prod:catalog:v1:rev:42:page:1:limit:10`. Prefix tách `dev`, `staging` và `prod`. Khóa gắn phiên bản định dạng, phiên bản dữ liệu, trang và kích thước trang. Bộ lọc chưa được phép cache đi thẳng tới PostgreSQL, tránh tạo số lượng khóa theo từ khóa tự do. TTL khởi điểm **20 giây ± 5 giây** để phân tán thời điểm hết hạn. Số lượt làm có thể chậm tối đa theo TTL của bản ghi cache. Cache chứa đúng DTO công khai hiện có.

**Đổi quyền và ẩn đề.** Trước khi bật cache toàn trang, bổ sung `CatalogRevision` bằng migration cộng thêm. Đọc revision từ PostgreSQL primary rồi mới tra Redis. Tăng revision trong **cùng giao dịch** với thay đổi khả năng hiển thị hoặc thông tin công khai của đề. Rà các đường xuất bản, lưu, ẩn, xóa, đổi ngành, dữ liệu tác giả hoặc danh mục. Bao gồm đường duyệt của admin, sửa ảnh bìa và đường sửa câu hỏi có thể đổi `_count.questions`. Tác vụ vận hành ghi trực tiếp phải tăng revision cùng giao dịch hoặc tắt cache trong lúc cập nhật. Phép thử bắt buộc là request mới sau khi thu hồi quyền không nhìn thấy đề cũ, kể cả lúc Redis mất kết nối hoặc một request cũ đang điền cache. Nếu chưa kiểm kê đủ đường ghi, chỉ cache **số đếm cho tập ID vừa được PostgreSQL xác nhận công khai**. [Quản lý đề](../quiz-backend/src/services/quiz.service.js) · [Duyệt đề](../quiz-backend/src/services/admin.service.js) · [Quản lý danh mục](../quiz-backend/src/services/category.service.js)

**Đồng thời và lỗi.** Tận dụng gộp truy vấn đang chạy trong một instance. Khi cache lạnh trên nhiều instance, thí điểm một khóa tái tạo ngắn hạn bằng `SET NX PX` có mã sở hữu và giải phóng nguyên tử theo đúng chủ khóa. Instance còn lại đợi có giới hạn rồi đọc lại tối đa một lần. Nếu Redis chậm, hỏng hoặc dữ liệu cache sai cấu trúc, dùng đường DB hiện tại với gộp truy vấn cục bộ và đánh dấu fallback để đo. Khởi điểm timeout Redis **150 ms** và cửa sổ chờ cache **50–100 ms**, chốt lại theo p95 thực tế. Khóa Redis chỉ giảm truy vấn trùng. Quyền luôn do luồng API và DB xác định. [Lệnh Redis SET](https://redis.io/docs/latest/commands/set/)

### Dữ liệu công khai dùng chung và thông báo

| Hạng mục | Phạm vi | Cách cập nhật và lý do |
|---|---|---|
| Danh mục và ngành | Cache endpoint công khai thường xuyên được gọi. Khởi điểm TTL 60 giây | Danh sách nhỏ, ít thay đổi, nhiều màn hình đọc. Đổi phiên bản khi admin sửa dữ liệu công khai. API kiểm tra quyền vẫn đọc DB. |
| Banner công khai | Cache cấu hình trình bày và tham chiếu ảnh, TTL khởi điểm 30 giây | Làm mới khóa sau khi lưu, xóa hoặc sắp xếp banner. Cấu hình admin có đường đọc riêng. Ảnh dùng đường phục vụ tệp/CDN của dự án. Công tắc có tác dụng phân quyền cần kiểm tra phía backend theo dữ liệu hiện hành. |
| Hộp thư thông báo | Thêm jitter cho polling hoặc kiểm tra phiên bản để giảm các lượt hỏi đồng thời. Giữ query `read` và `dismissed` theo tài khoản | Dữ liệu nội dung dùng chung có thể tối ưu riêng sau khi đo. Hộp thư trộn trạng thái cá nhân nên cache chung sẽ sai. Tín hiệu cập nhật qua worker chỉ là phần mở rộng nếu cần độ trễ thấp hơn polling. |
| Rate limit phân tán | Giai đoạn riêng, thí điểm backend đọc công khai trước khi xét route nhạy cảm | Bộ đếm dùng chung giúp thống nhất giới hạn khi Vercel có nhiều instance. Đo trước trường hợp cả lớp dùng chung IP. Dùng tăng đếm và gắn TTL nguyên tử. Với đọc công khai, Redis lỗi thì chuyển về bộ giới hạn cục bộ hiện có và bật cảnh báo. Route đăng nhập và OTP cần tiêu chí riêng trước khi thay đổi. Giữ chính sách chặn và kiểm tra phiên trong DB. |

## 6. P3–P4 — Đặt Kafka ngoài đường trả kết quả

### Sự kiện thí điểm

| Sự kiện và khóa phân vùng | Nơi phát | Nơi nhận và lý do |
|---|---|---|
| `attempt.completed.v1`, khóa `attemptId` | Trong `submitSession` khi phiên chuyển sang `COMPLETED`, cùng giao dịch cập nhật điểm | Worker báo cáo cập nhật số lượt hoàn thành theo đề hoặc hoạt động. Nộp lặp và cưỡng chế nộp bài dùng cùng đường ghi. Điểm chính thức và điều kiện công bố kết quả giữ theo DB. |
| `notification.published.v1`, `notification.updated.v1`, `notification.deleted.v1`, khóa `notificationId` | Trong giao dịch tạo, sửa hoặc xóa thông báo kèm audit hiện tại | Sau thí điểm báo cáo, có thể thêm worker gửi tín hiệu cập nhật cho người dùng đang mở trang. Client gọi hộp thư theo quyền để lấy trạng thái mới nhất. Cách này tránh sinh một thông báo cho từng người khi gửi toàn hệ thống. |
| Sự kiện xuất báo cáo lớn, nếu đo thấy cần | Sau khi ghi yêu cầu xuất và xác thực phạm vi | Worker tạo CSV và ghi trạng thái hoàn thành, giúp request quản trị không phải đợi lâu. Chỉ đưa vào khi API xuất hiện tại vượt ngân sách độ trễ hoặc cần retry và tải lại tệp. [Xuất báo cáo hiện tại](../quiz-backend/src/services/workspace.service.js) |

Thí điểm với `quizhub.<env>.attempt-events.v1` và consumer group `reports-v1`. Mô hình Kafka có thứ tự theo partition và cho các consumer group đọc độc lập. Pilot có thể chạy một worker và một nhiệm vụ báo cáo ở chế độ đối chiếu. Chi phí Kafka được cân nhắc lại nếu hệ thống chỉ có một tác vụ nền nhỏ và chưa cần nhiều consumer hoặc đọc lại lịch sử. Trường hợp đó có thể vận hành outbox và worker PostgreSQL trước. [Thiết kế Apache Kafka](https://kafka.apache.org/43/design/design/)

### Luồng ghi và đảm bảo xử lý

1. **Ghi nguồn.** Thêm model `OutboxEvent` với `eventId`, `eventType`, `aggregateId`, `aggregateVersion`, `occurredAt`, `payload`, `attempts`, `availableAt`, thông tin lease và `publishedAt`. Dùng unique theo chuyển trạng thái nghiệp vụ để request nộp lại không sinh thêm sự kiện hoàn thành. Ghi cùng giao dịch Prisma với trạng thái bài làm. Bản ghi chứa ID kỹ thuật và dữ liệu tối thiểu. Giữ câu trả lời, điểm cá nhân, email, mã sinh viên, token và nội dung tài liệu trong hệ thống nguồn.
2. **Nhận lô.** Publisher đặt tại `quiz-backend/src/workers/outbox-publisher.js` dự kiến. Giao dịch ngắn nhận lô bằng `FOR UPDATE SKIP LOCKED`, đánh dấu lease rồi commit. Gửi Kafka sau khi trả kết nối DB. Khởi điểm lô 50 sự kiện, quét 1 giây khi rảnh và backoff khi lỗi. Chốt lại theo độ trễ và chi phí thực đo. Lease hết hạn cho phép worker khác nhận lại. Chỉ cập nhật trạng thái phát nếu mã giữ lease còn khớp. Với thông báo có nhiều phiên bản, điều phối phát theo `notificationId` và dùng `aggregateVersion` để consumer bỏ qua phiên bản cũ. [PostgreSQL SELECT và khóa hàng](https://www.postgresql.org/docs/current/sql-select.html)
3. **Xác nhận phát.** Chọn client Kafka Node tương thích Node 20, image Alpine và broker thử nghiệm sau khi duyệt. Dùng producer idempotent và xác nhận `acks=all` nếu broker hỗ trợ cấu hình này. Sau broker xác nhận, đánh dấu `publishedAt`. Nếu worker dừng đúng giữa hai bước, sự kiện có thể xuất hiện lại, vì vậy luôn dùng cùng `eventId`. [Cấu hình producer Kafka](https://kafka.apache.org/43/configuration/producer-configs/)
4. **Xử lý và chống trùng.** Trong mỗi group, consumer ghi dấu `(consumerName, eventId)` duy nhất và cập nhật bảng tổng hợp trong cùng giao dịch PostgreSQL. Commit offset sau khi giao dịch xong. Phải giữ thứ tự commit offset theo partition. Với lỗi tạm thời, lùi nhịp và thử lại. Với lỗi dữ liệu vĩnh viễn, ghi vào topic lỗi hoặc bảng cách ly, gửi cảnh báo và giữ mã sự kiện để xử lý lại. Kiểm tra dấu trùng khi phát lại và khi worker khởi động lại. [Phân vùng, offset và chế độ giao nhận Kafka](https://kafka.apache.org/43/design/design/)
5. **Vận hành.** Worker dùng tài khoản DB và Kafka riêng, phân quyền đúng topic và bảng, kết nối qua TLS. Tắt mềm khi deploy bằng cách dừng lấy lô mới, hoàn tất lô đang chạy trong giới hạn và đóng kết nối. Chọn lưu Kafka ban đầu 7 ngày cho thí điểm và lưu dấu chống trùng ít nhất bằng cửa sổ có thể phát lại. Bản ghi outbox chưa phát giữ lại cho đến khi xử lý hoặc có quyết định vận hành. Đặt lịch dọn bản ghi đã xác nhận theo chính sách lưu trữ được duyệt.

## 7. Hạng mục sửa trong repo và cấu hình cần duyệt

| Hạng mục | Vị trí dự kiến | Thay đổi cần duyệt |
|---|---|---|
| Đo thời gian và pool | `quiz-backend/src/server.js`, `quiz-backend/src/config/DB.js`, `quiz-backend/src/controllers/quiz.controller.js` | Log có lấy mẫu, chỉ số pool và cấu hình vùng nếu phép đo xác nhận cần. |
| Redis và độ mới dữ liệu | `quiz-backend/src/config/redis.js`, `quiz-backend/src/services/cache/catalog-cache.js`, `quiz.service.js`, các đường ghi liên quan và model `CatalogRevision` | Phê duyệt dịch vụ Redis, client tương thích, migration thêm bảng và phạm vi cache danh sách. |
| Ghi sự kiện | `quiz-backend/src/prisma/OutboxEvent.prisma` và migration, `attempt.service.js`, phân hệ thông báo ở giai đoạn mở rộng | Thêm bản ghi sự kiện cùng giao dịch nghiệp vụ. Duyệt schema sự kiện và nội dung được phép gửi. |
| Worker và bảng tổng hợp | `quiz-backend/src/workers/`, model lưu dấu consumer, model tổng hợp nếu cần, `quiz-backend/Dockerfile` | Duyệt nơi chạy worker, Kafka, quota và nhóm vận hành có quyền xem lag, lỗi, retry. |
| Kiểm thử | `quiz-backend/tests/quiz-integrity.services.test.js`, `quiz-backend/tests/web-e2e.mjs`, kịch bản benchmark mới nếu duyệt triển khai | Kiểm tra phân quyền, độ mới cache, lỗi Redis/Kafka, hồi phục worker và so sánh tải. |

Biến môi trường dự kiến `CATALOG_CACHE_ENABLED`, `REDIS_URL` hoặc cặp URL/token theo giao thức được duyệt, `REDIS_CACHE_TTL_SECONDS`, `OUTBOX_ENABLED`, `OUTBOX_PUBLISHER_ENABLED`, `KAFKA_BROKERS` và thông tin kết nối worker. Tên topic đi theo môi trường. Thông tin kết nối thật nằm ở phần cấu hình bảo mật của Vercel và dịch vụ worker. Staging dùng DB, Redis và Kafka riêng hoặc tài nguyên được cô lập theo quyền. Chi phí cần xác nhận theo lượt lệnh Redis, bộ nhớ cache, broker và dung lượng được giữ, lưu lượng mạng, số worker và thời gian log. Chốt ngân sách theo lưu lượng đo được trước khi mở tài nguyên production.

## 8. Kiểm thử, triển khai và quay lui

| Kịch bản | Tiêu chí nghiệm thu đề xuất |
|---|---|
| 100 khách gọi trang đầu | 100/100 JSON hợp lệ và đúng dữ liệu. Đích p95 **≤ 1,5 giây** ở lượt chạy đã nóng từ điểm đo thống nhất. Đo cache lạnh riêng với đích p95 **≤ 3 giây** hoặc trình số liệu để duyệt lại mục tiêu. Báo p50, p95, p99, tỷ lệ cache hit, tỷ lệ `429`, lỗi và chờ pool. |
| Nhiều trang, lọc ngành và tài khoản | So khớp `items`, thứ tự, tổng số và `_count` với đường DB. Không trả đề ngoài quyền khi đổi ngành, đổi tài khoản hoặc ẩn đề trong lúc Redis có dữ liệu cũ. Kiểm thử cả các đường ghi của admin. |
| Redis mất kết nối hoặc cache lạnh | API đọc quay về DB trong ngân sách thời gian đã chốt. Kiểm tra số truy vấn, lỗi và số kết nối dưới 100 lượt đồng thời. Bản ghi cache lỗi được bỏ qua. |
| Kafka hoặc worker gián đoạn | Bài làm, điểm và XP vẫn ghi đúng. Sự kiện nằm trong outbox trong khi broker gián đoạn, được phát lại khi phục hồi. Dừng worker sau broker ACK và trước khi đánh dấu DB, rồi chạy lại để kiểm tra chống trùng. |
| Nộp lại, nộp đồng thời và cưỡng chế nộp | Mỗi lượt làm hoàn thành đúng một lần, không cộng XP hoặc số liệu tổng hợp hai lần. Điểm chưa đến hạn công bố không xuất hiện ở API báo cáo sai quyền. |
| Sửa hoặc xóa thông báo | Người có quyền nhìn thấy nội dung mới khi tải lại, trạng thái đã đọc của từng tài khoản được giữ đúng. Sự kiện cũ hoặc phát lại không làm thông báo đã xóa xuất hiện trở lại. |

1. Tạo nhánh riêng cho từng giai đoạn. Chạy bộ test hiện có và benchmark trên PostgreSQL/staging cô lập. Đặt các cờ tính năng mới mặc định tắt. Đối chiếu danh sách migration trước khi đưa đúng migration đã duyệt vào release. Tách việc áp dụng schema khỏi việc bật tính năng.
2. Triển khai với cache tắt. Kiểm tra endpoint sau deploy và quyền truy cập. Mở cache khách theo phạm vi nhỏ, đo ít nhất ba đợt trước khi tăng phạm vi. Khi Redis tăng lỗi, truy vấn dồn vào pool hoặc phát hiện dữ liệu cũ ngoài phạm vi cho phép, tắt `CATALOG_CACHE_ENABLED` và kiểm tra lại đường DB.
3. Triển khai worker Kafka ở chế độ báo cáo đối chiếu. Cảnh báo nếu tuổi sự kiện chưa phát cũ nhất vượt **60 giây** trong **5 phút**, lag tăng liên tục hoặc phát sinh sự kiện cách ly. Đối chiếu báo cáo với PostgreSQL trước khi dùng dữ liệu tổng hợp cho người dùng. Khi cần quay lui, tắt phần đọc báo cáo mới và dừng publisher hoặc consumer bị lỗi. Giữ outbox để phát bù sau khi xử lý. Luồng báo cáo hiện tại vẫn phục vụ trong thời gian thí điểm.

## 9. Nội dung cần duyệt

- [ ] **P0**. Thêm đo thời gian và kiểm tra vùng, pool PostgreSQL. Gửi số liệu từng bước trước khi chọn cấu hình production.
- [ ] **P1**. Thí điểm Redis cho danh sách đề của khách. Duyệt độ trễ chấp nhận được của số lượt làm, cơ chế phiên bản dữ liệu và Redis staging.
- [ ] **P2**. Chọn thêm các endpoint công khai sau khi xem tỷ lệ gọi thực tế. Duyệt riêng nếu thay đổi rate limit.
- [ ] **P3**. Thí điểm Kafka với `attempt.completed.v1` và một worker báo cáo. Duyệt ngân sách, nơi chạy worker, thời hạn lưu và migration cộng thêm.
- [ ] **P4**. Duyệt tác vụ thông báo hoặc xuất báo cáo khi thí điểm chứng minh có lợi ích và có phương án vận hành.

## 10. Chạy bản thí điểm trên nhánh `feature/redis-kafka-infrastructure`

### Phạm vi bản thí điểm

- **P0** bổ sung log JSON theo mẫu cho API danh sách đề. `CATALOG_TRACE_SAMPLE=0.1` lấy mẫu khoảng 10% lượt gọi. `poolAcquireMs` là tổng thời gian lấy kết nối của các phép gọi trong request, có thể bao gồm thời gian kết nối mới và chạy song song. `poolMaxAcquireMs` là lần lấy kết nối lâu nhất. Xem các trường `securityCheckMs`, `authMs`, `catalogPageMs`, `catalogCountsMs`, `catalogRevisionMs` và `redisGetMs` trong log để phân tích từng lượt gọi. [Đo thời gian](../quiz-backend/src/utils/catalogTelemetry.js)
- **P1** cache mặc định chỉ dùng cho khách ở trang 1, mỗi trang 10 đề, không lọc. PostgreSQL trigger đổi revision trong giao dịch khi thay đổi đối tượng hiển thị, câu hỏi, danh mục, ngành hoặc thông tin tác giả. Lượt làm mới cập nhật bộ đếm theo TTL. Khi cache lỗi, API đọc PostgreSQL. [Cache danh sách](../quiz-backend/src/services/cache/catalog-cache.js) · [Migration revision](../quiz-backend/src/prisma/migrations/20261228110000_catalog_revision/migration.sql)
- **P3** ghi sự kiện `attempt.completed.v1` và thí điểm bảng tổng hợp số lượt hoàn thành theo đề. Bảng tổng hợp chỉ có dữ liệu từ lúc bật outbox. API báo cáo hiện hành vẫn đọc nguồn chính. Worker đọc Kafka chống trùng sự kiện và cách ly thông điệp sai cấu trúc trong PostgreSQL. [Sự kiện lượt làm](../quiz-backend/src/domain/attempt-events.js) · [Migration outbox](../quiz-backend/src/prisma/migrations/20261228111000_attempt_event_outbox/migration.sql)

### Kiểm thử cục bộ

1. Mở PowerShell ở thư mục `quiz-backend` của nhánh thí điểm. Chuẩn bị PostgreSQL riêng cho kiểm thử và đặt `DATABASE_URL` trỏ vào `127.0.0.1`. Đặt khóa ký phiên thử nghiệm qua `SECRETKEY_ACCESSTOKEN` và `SECRETKEY_REFRESHTOKEN`. Bài test tạo schema có tên ngẫu nhiên, cài đúng hai migration rồi giải phóng schema của lần chạy đó.
2. Khởi động Redis và Kafka thử nghiệm. Hai cổng chỉ mở trên loopback, Redis **56379**, Kafka **59092**. Đợi cả hai dịch vụ báo `Healthy`.

   ```powershell
   docker compose -p quizhub-infra-test -f tests/compose.infrastructure.yml up -d --wait
   npm ci
   npm run test:infrastructure
   ```

3. Kiểm tra log từng đợt 100 yêu cầu với các nhãn `off`, `cold` và `warm`. Cả ba đợt cần đúng 100 payload, danh sách bị ẩn phải biến mất và cache ấm phải trả 100 hit. Test Kafka phải xác nhận ghi bài khi publisher vắng, xử lý lại lần gửi mất ACK, loại trùng và nhận thông điệp lỗi vào bảng cách ly. [Bài test hạ tầng](../quiz-backend/tests/infrastructure-e2e.mjs)
4. Dừng dịch vụ thuộc riêng dự án kiểm thử sau khi chạy xong.

   ```powershell
   docker compose -p quizhub-infra-test -f tests/compose.infrastructure.yml down
   ```

### Kết quả đã đo trên nhánh thí điểm

Bốn lần chạy trên PostgreSQL local với khoảng 2.500 đề, 75.000 câu và 125.000 lượt làm, Redis 7.4 và Kafka 4.1.1. Mỗi điều kiện trong mỗi lần chạy có 100 yêu cầu hợp lệ. Cache lạnh gộp 99 yêu cầu chờ kết quả chung, còn cache ấm trả 100 hit.

| Điều kiện | P95 qua bốn lần chạy | Trung vị của bốn giá trị p95 |
|---|---:|---:|
| Cache tắt | 255–339 ms | 279 ms |
| Cache lạnh | 193–341 ms | 223 ms |
| Cache ấm | 216–496 ms | 242 ms |

Đã qua 67 kiểm thử backend và 18 nhóm HTTP E2E. Bài test hạ tầng xác nhận ẩn đề sau khi đã cache, tách quyền chủ đề khỏi cache khách, fallback khi Redis không kết nối được, nộp bài trước khi có publisher, thử lại qua Kafka, chống trùng, cách ly sự kiện lỗi và chạy hai tiến trình worker thật. Cache ấm chưa cải thiện p95 nhất quán. Số liệu local chưa phản ánh kết nối dịch vụ bên ngoài hoặc cách Vercel phân phối request qua nhiều instance.

Một lần gọi API production trả header `x-vercel-id` có chuỗi vùng `hkg1::iad1`. Đây là bằng chứng đường đi của một request. Dùng log `VERCEL_REGION` và vị trí thực tế của PostgreSQL để chọn vùng khi triển khai bản đo. [Header phản hồi Vercel](https://vercel.com/docs/headers/response-headers) · [Cấu hình vùng Function](https://vercel.com/docs/functions/configuring-functions/region)

### Mở theo thứ tự trên staging

1. **Triển khai bản đo trước.** Đặt cache và outbox ở `false`. Chạy lại bài đo 100 yêu cầu và kiểm tra vùng Function, pool và vùng PostgreSQL. Dùng khoảng đo có cùng điểm phát tải. Nếu p95 cache ấm chưa cải thiện trên môi trường đại diện, tiếp tục để cache tắt.
2. **Áp dụng migration đã duyệt.** Đối chiếu lịch sử migration của staging trước. Chỉ áp dụng hai migration cộng thêm nếu thay đổi đang chờ đúng với phạm vi đã duyệt. Kiểm tra singleton `CatalogRevision`, sáu trigger và bốn bảng outbox trước khi mở cờ. Dùng kết nối primary cho revision.
3. **Mở Redis cho khách.** Cấu hình `REDIS_URL` dạng `rediss://` trên staging, namespace riêng, TTL khởi điểm 20 giây. Bật `CATALOG_CACHE_ENABLED` sau khi kiểm tra trace hit, miss và fallback. Chạy lại bài kiểm tra ẩn đề trong lúc cache còn dữ liệu trước khi mở rộng.
4. **Mở worker Kafka.** Tạo topic `quizhub.staging.attempt-events.v1` và cấp quyền producer/consumer. Đặt `KAFKA_NAMESPACE=staging`, broker, TLS/SASL và kết nối DB riêng cho worker. Chạy hai tiến trình dưới trình giám sát có tự khởi động lại, dùng lệnh phía dưới làm entrypoint. Bật `OUTBOX_ENABLED` trên API sau khi staging kiểm tra được kết nối worker và migration. Các tiến trình worker không cần chạy migration lúc khởi động.

   ```powershell
   # Tiến trình publisher với OUTBOX_PUBLISHER_ENABLED=true
   npm run worker:outbox
   # Tiến trình consumer với ATTEMPT_REPORTS_ENABLED=true
   npm run worker:attempt-reports
   ```

5. **Đối chiếu trước production.** So số sự kiện hoàn thành với dữ liệu tổng hợp tính từ thời điểm bật thí điểm. Kiểm tra tuổi outbox và lỗi consumer. P2 và P4 mở riêng sau khi có số liệu sử dụng. Rollback bằng các cờ ở mục 8, giữ các bản ghi đã ghi để xử lý tiếp sau khi phục hồi.
