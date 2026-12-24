import { ArrowRight, ExternalLink, FileText, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { DATA_CONTROLLER, NOTICE_VERSION } from "./legal-notice";

const sources = {
  privacy: [
    ["Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15", "https://vanban.chinhphu.vn/?docid=214590&pageid=27160"],
    ["Nghị định 356/2025/NĐ-CP", "https://vanban.chinhphu.vn/?classid=1&docid=216387&pageid=27160"],
    ["Nghị định 392/2026/NĐ-CP, Chương VII", "https://vanban.chinhphu.vn/default.aspx?classid=0&docid=220055&pageid=27160"],
  ],
  terms: [
    ["Luật Sở hữu trí tuệ, Điều 25 (bản hợp nhất năm 2026)", "https://vanban.chinhphu.vn/?docid=219876&orggroupid=1&pageid=27160"],
  ],
};

const textLink = "font-medium text-indigo-700 underline underline-offset-4 hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-100";

function Terms() {
  return (
    <>
      <section>
        <h2>Tài khoản và lớp học</h2>
        <p>Dùng thông tin của bạn khi đăng ký. Chọn đúng ngành và lớp để nhận đề phù hợp. Giữ kín mật khẩu, mã xác thực và mã phòng thi. Nếu tài khoản có hoạt động lạ, hãy đổi mật khẩu và kiểm tra các phiên đăng nhập trong <Link className={textLink} to="/profile">hồ sơ cá nhân</Link>.</p>
      </section>
      <section>
        <h2>Làm bài và xem điểm</h2>
        <p>Trước khi bắt đầu, kiểm tra thời hạn, số lượt làm và quy định công bố kết quả của từng hoạt động. Làm bài bằng tài khoản của bạn. Không thi hộ, phát tán đáp án hoặc can thiệp vào điểm số.</p>
        <p>Điểm luyện tập giúp bạn tự đánh giá. Việc dùng kết quả cho học phần theo quy định của lớp và cơ sở đào tạo. Nếu có sai sót, liên hệ giảng viên phụ trách hoặc <Link className={textLink} to="/contact">gửi yêu cầu hỗ trợ</Link> kèm tên đề và thời điểm làm bài.</p>
      </section>
      <section>
        <h2>Nhập PDF, trích dẫn và chia sẻ đề</h2>
        <p>Chỉ đưa vào đề những đoạn văn, câu hỏi và hình ảnh bạn có quyền sử dụng. Khi trích dẫn, ghi tên tác giả và nguồn, giữ đúng ý nghĩa và chỉ dùng phần cần thiết. Mục đích học tập không tự động cho phép đăng công khai cả tài liệu.</p>
        <p>Nếu tài liệu chỉ được phép dùng trong lớp, hãy giới hạn người xem đúng phạm vi đó. Khi chưa chắc về quyền truy cập, giữ đề ở dạng bản nháp. Trước khi công bố, kiểm tra lại đoạn đọc, đáp án, hình ảnh và loại bỏ thông tin cá nhân của người khác.</p>
      </section>
      <section>
        <h2>Quản lý nội dung và khiếu nại</h2>
        <p>Người tổ chức chỉ sử dụng danh sách lớp và bài làm trong phạm vi được giao. Quản trị viên có thể hạn chế tài khoản hoặc gỡ nội dung vi phạm. Bạn có thể yêu cầu xem xét lại quyết định qua kênh hỗ trợ. Ghi rõ nội dung liên quan và lý do đề nghị xem xét.</p>
      </section>
    </>
  );
}

function Privacy() {
  return (
    <>
      <section>
        <h2>Bạn có quyền gì?</h2>
        <p>Bạn có quyền biết dữ liệu nào được sử dụng, đồng ý hoặc từ chối, rút lại sự đồng ý, xem, sửa, yêu cầu cung cấp hoặc xóa dữ liệu. Bạn cũng có thể yêu cầu hạn chế, phản đối việc xử lý hoặc đề nghị áp dụng biện pháp bảo vệ.</p>
        <p>Bạn có thể tự sửa một số thông tin trong <Link className={textLink} to="/profile">hồ sơ cá nhân</Link>. Bạn vẫn có quyền khiếu nại, tố cáo, khởi kiện và yêu cầu bồi thường theo quy định. Hãy cung cấp thông tin chính xác, bảo vệ tài khoản của bạn và tôn trọng quyền riêng tư của người khác.</p>
      </section>
      <section>
        <h2>Dữ liệu nào được sử dụng?</h2>
        <p>Bên kiểm soát dữ liệu là {DATA_CONTROLLER}. Bạn có thể liên hệ qua biểu mẫu hỗ trợ, kể cả khi chưa đăng nhập.</p>
        <ul className="list-disc space-y-2 pl-5 marker:text-indigo-500">
          <li><strong>Tài khoản.</strong> Họ tên, mã sinh viên, ngành, lớp và email giúp xác thực tài khoản và chọn đúng học phần. Hệ thống lưu mật khẩu dưới dạng băm và gửi mã xác thực qua dịch vụ email. Tài khoản mới có bản ghi thời điểm và phiên bản điều khoản, nội dung đồng ý khi đăng ký.</li>
          <li><strong>Đăng nhập liên kết.</strong> Nếu bạn liên kết Google hoặc Facebook, Quiz-Hub lưu tên nhà cung cấp, mã định danh tài khoản do nhà cung cấp cấp và thời điểm liên kết. Khi bạn đăng ký bằng Google, email do Google cung cấp được dùng làm email tài khoản Quiz-Hub. Thông tin phục vụ yêu cầu đăng nhập hoặc đăng ký đang thực hiện hết hạn sau 10 phút.</li>
          <li><strong>Học tập.</strong> Hệ thống dùng đề thi, câu trả lời, thời gian làm bài, điểm, mục yêu thích và tiến độ để chấm bài, lưu lịch sử và hỗ trợ ôn tập.</li>
          <li><strong>An toàn tài khoản.</strong> Nhật ký có thể ghi địa chỉ IP, trình duyệt, thiết bị, thời điểm truy cập và sự kiện đăng nhập để quản lý phiên và phát hiện bất thường.</li>
          <li><strong>Hỗ trợ.</strong> Quản trị viên nhận họ tên, số điện thoại, chủ đề và lời nhắn bạn gửi để xử lý yêu cầu và liên hệ lại.</li>
        </ul>
      </section>
      <section>
        <h2>Xóa dữ liệu đăng nhập Google hoặc Facebook</h2>
        <ol className="list-decimal space-y-2 pl-5 marker:text-indigo-500">
          <li>Đăng nhập bằng mật khẩu Quiz-Hub và mở <Link className={textLink} to="/profile">Hồ sơ cá nhân</Link>.</li>
          <li>Chọn <strong>Bảo mật</strong>, tìm mục <strong>Tài khoản đăng nhập liên kết</strong> và chọn <strong>Gỡ liên kết</strong> bên cạnh Google hoặc Facebook.</li>
          <li>Nhập mật khẩu Quiz-Hub và chọn <strong>Xác nhận gỡ liên kết</strong>. Quiz-Hub xóa mã định danh đã liên kết và các yêu cầu liên kết đang chờ của nhà cung cấp đó.</li>
        </ol>
        <p>Nếu đăng ký bằng Google và chưa có mật khẩu Quiz-Hub, bạn có thể <Link className={textLink} to="/forgot-password">đặt mật khẩu qua email</Link> trước khi gỡ liên kết. Nếu không truy cập được tài khoản, hãy <Link className={textLink} to="/contact">gửi yêu cầu hỗ trợ</Link> để xác minh yêu cầu.</p>
      </section>
      <section>
        <h2>Ai có thể xem?</h2>
        <p>Giảng viên xem thông tin lớp và kết quả trong phạm vi phụ trách. Quản trị viên quản lý tài khoản, nội dung, nhật ký và hộp thư hỗ trợ. Khi bạn xuất bản đề, người có quyền xem có thể thấy tên và ảnh đại diện của tác giả.</p>
        <p>Người có đường dẫn trực tiếp đến ảnh đại diện, ảnh bìa hoặc hình minh họa có thể mở ảnh mà không cần đăng nhập. Đừng dùng ảnh chứa thông tin riêng tư, kể cả trong đề nháp.</p>
        <p>Nội dung đề xuất tính năng và tổng số lượt bình chọn được hiển thị công khai. Hãy gửi yêu cầu riêng qua biểu mẫu hỗ trợ. Với dữ liệu của trẻ em, người đại diện theo pháp luật có thể liên hệ để thực hiện quyền theo Điều 24 Luật Bảo vệ dữ liệu cá nhân.</p>
      </section>
      <section>
        <h2>Tệp nhập và thời gian lưu</h2>
        <p>Trình duyệt đọc tệp PDF và có thể tạm lưu nội dung đã trích xuất khi chuyển sang trình tạo đề. Khi bạn lưu đề, các câu hỏi và hình ảnh kèm theo được gửi lên máy chủ. Trình duyệt còn lưu phiên đăng nhập và tùy chọn giao diện. Hãy đăng xuất khi dùng máy chung.</p>
        <p>Thời gian lưu phụ thuộc mục đích sử dụng và nghĩa vụ lưu trữ áp dụng. Đăng xuất không xóa lịch sử trên máy chủ. Bạn có thể yêu cầu thông tin về thời hạn lưu của từng loại dữ liệu và đề nghị xóa. Việc xóa có thể làm mất quyền truy cập hoặc lịch sử học tập.</p>
      </section>
      <section>
        <h2>Sau khi gửi yêu cầu</h2>
        <p>Bạn có thể cần xác minh mình là chủ tài khoản hoặc người đại diện. Việc rút lại sự đồng ý hoặc hạn chế xử lý không áp dụng cho hoạt động trước thời điểm yêu cầu. Một số trường hợp pháp luật cho phép tiếp tục xử lý. Nếu có lý do chính đáng khiến dữ liệu không thể sửa hoặc xóa, bên kiểm soát phải thông báo cho bạn.</p>
        <details className="mt-3 rounded-xl border border-slate-200 px-4 dark:border-slate-700">
          <summary className="cursor-pointer py-3 font-semibold text-slate-900 dark:text-slate-100">Thời hạn phản hồi và xử lý theo luật</summary>
          <div className="space-y-2 pb-4">
            <p>Điều 5 Nghị định 356/2025/NĐ-CP quy định phản hồi trong 2 ngày làm việc kể từ khi nhận yêu cầu đúng thủ tục thuộc các nhóm sau.</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Xem, sửa hoặc nhận dữ liệu trong 10 ngày.</li>
              <li>Rút lại đồng ý, hạn chế, phản đối xử lý hoặc yêu cầu biện pháp bảo vệ trong 15 ngày.</li>
              <li>Xóa dữ liệu trong 20 ngày.</li>
            </ul>
            <p>Đây là thời hạn thông thường. Khi cần bên xử lý hoặc bên thứ ba phối hợp, thời hạn có thể khác. Trường hợp phức tạp có thể gia hạn một lần theo quy định và phải thông báo lý do.</p>
          </div>
        </details>
      </section>
    </>
  );
}

export default function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  const privacy = kind === "privacy";
  const Icon = privacy ? ShieldCheck : FileText;
  return (
    <div className="mx-auto max-w-6xl px-4 py-2 sm:px-6 lg:px-8 [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4">
      <header className="border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
          Cập nhật ngày <time dateTime={NOTICE_VERSION}>{NOTICE_VERSION.split("-").reverse().join("/")}</time>
        </p>
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-3xl">
          <Icon aria-hidden="true" className="size-7 shrink-0 text-indigo-600 dark:text-indigo-300" />
          {privacy ? "Quyền riêng tư" : "Điều khoản sử dụng"}
        </h1>
      </header>
      <div className="grid items-start gap-7 py-6 md:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-12">
        <aside className="rounded-2xl bg-indigo-50 p-5 text-sm leading-6 text-slate-700 md:col-start-2 md:row-start-1 dark:bg-indigo-950/60 dark:text-slate-200">
          <h2 className="mb-2 text-base font-semibold text-slate-950 dark:text-white">
            {privacy ? "Gửi yêu cầu về dữ liệu" : "Báo vi phạm bản quyền"}
          </h2>
          <p>{privacy
            ? "Ghi rõ dữ liệu liên quan và điều bạn muốn thực hiện. Ví dụ, bạn có thể yêu cầu bản sao kết quả của một học kỳ."
            : "Gửi đường dẫn đề, tên tác phẩm, nguồn gốc và lý do bạn cho rằng quyền tác giả bị xâm phạm."}</p>
          <p className="mt-2">Không gửi mật khẩu, mã xác thực hoặc ảnh giấy tờ tùy thân.</p>
          <Link to={privacy ? "/contact?topic=privacy" : "/contact?topic=copyright"}
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-center font-semibold text-white hover:bg-indigo-700">
            {privacy ? "Yêu cầu về dữ liệu" : "Báo vi phạm"} <ArrowRight aria-hidden="true" size={16} />
          </Link>
          <Link className={`mt-4 inline-flex min-h-7 items-center ${textLink}`} to={privacy ? "/terms" : "/privacy"}>
            {privacy ? "Điều khoản sử dụng" : "Quyền riêng tư"}
          </Link>
        </aside>
        <article className="min-w-0 max-w-prose space-y-7 text-base leading-7 text-slate-700 dark:text-slate-300 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-slate-950 dark:[&_h2]:text-slate-50 [&_p+p]:mt-2 [&_p+ul]:mt-3">
          {privacy ? <Privacy /> : <Terms />}
          <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2>Văn bản tham khảo</h2>
            <ul>
              {sources[kind].map(([title, url]) => (
                <li key={url}>
                  <a className={`inline-flex min-h-9 items-center gap-2 py-1 text-sm ${textLink}`} href={url} target="_blank" rel="noopener noreferrer">
                    {title}<span className="sr-only"> (mở thẻ mới)</span>
                    <ExternalLink aria-hidden="true" size={15} className="shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </div>
    </div>
  );
}
