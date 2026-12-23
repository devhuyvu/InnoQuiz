import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin, Send, CheckCircle2, ShieldCheck } from "lucide-react";
import { Input, Select, Textarea, Button } from "../../../components/ui";
import { useNotification } from "../../../components/Notification";
import { communityApi } from "../../../services/api/Community.api";
import { DATA_CONTROLLER } from "../../community/pages/legal-notice";

const PRIVACY_TOPIC = "Quyền dữ liệu cá nhân";
const COPYRIGHT_TOPIC = "Quyền tác giả và nội dung";

const CONTACT_INFO = [
  {
    icon: MapPin,
    title: "Địa chỉ",
    content: "Số 29A, Ngõ 124, Phố Vĩnh Tuy, Quận Hai Bà Trưng, Hà Nội",
  },
];

const ContactPage = () => {
  const { showSuccess, showError } = useNotification();
  const [search] = useSearchParams();
  const topic = search.get("topic");
  const initialCourse = topic === "privacy" ? PRIVACY_TOPIC
    : topic === "copyright" ? COPYRIGHT_TOPIC : "Luyện thi THPT Quốc gia";
  const [isSending, setIsSending] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    course: initialCourse,
    note: "",
  });
  const [requestId, setRequestId] = useState("");
  const privacy = formData.course === PRIVACY_TOPIC;
  const copyright = formData.course === COPYRIGHT_TOPIC;

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    setIsSending(true);
    setRequestId("");
    try {
      const result = await communityApi.contact(formData);
      setRequestId(result.id);
      showSuccess("Đã tiếp nhận yêu cầu", "Yêu cầu của bạn đã được lưu cho đội ngũ hỗ trợ.");
      setFormData({ fullName: "", phone: "", course: formData.course, note: "" });
    } catch {
      showError("Chưa gửi được yêu cầu", "Vui lòng kiểm tra thông tin và thử lại sau.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="base-container py-2 md:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12 items-start">
        <div className="min-w-0 space-y-6">
          <div>
            {/* Main Heading */}
            <span className="text-xs font-bold uppercase tracking-wider text-[#4F46E5] dark:text-indigo-400 bg-[#EEF2FF] dark:bg-indigo-950/70 px-3 py-1 rounded-full border border-[#C7D2FE] dark:border-indigo-800/40">
              Hỗ trợ người học
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0F172A] dark:text-white tracking-tight mt-3">
              {privacy ? "Yêu cầu về dữ liệu cá nhân" : copyright ? "Báo vi phạm bản quyền" : "Liên hệ với chúng tôi"}
            </h1>
            {/* Subtitle */}
            <p className="mt-2 text-[#475569] dark:text-slate-400 text-sm sm:text-base leading-relaxed">
              {privacy
                ? "Nêu loại dữ liệu và việc bạn muốn thực hiện, chẳng hạn xem, sửa, xóa hoặc rút lại sự đồng ý. Bạn có thể cần xác minh quyền đối với dữ liệu đó."
                : copyright
                  ? "Cho biết đường dẫn đề, tên tác phẩm gốc, phần bị sử dụng và quyền của bạn đối với tác phẩm."
                  : "Chọn chủ đề và mô tả vấn đề. Đội ngũ Inno Quiz có thể liên hệ qua số điện thoại bạn cung cấp."}
            </p>

            <div className="mt-5 flex gap-3 rounded-xl bg-indigo-50 p-4 text-sm leading-6 text-slate-700 dark:bg-indigo-950/60 dark:text-slate-200">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
              <p>Chỉ cung cấp thông tin cần thiết. Không gửi mật khẩu, mã xác thực hoặc ảnh giấy tờ tùy thân.</p>
            </div>
          </div>

          {/* Contact Details List */}
          <div className="space-y-5 pt-2">
            {CONTACT_INFO.map((item, index) => {
              const Icon = item.icon;
              return (
                <div key={index} className="flex items-start gap-4">
                  <div className="w-11 h-11 shrink-0 rounded-xl bg-[#EEF2FF] dark:bg-indigo-950/70 border border-[#C7D2FE]/60 dark:border-indigo-800/50 flex items-center justify-center text-[#4F46E5] dark:text-indigo-300">
                    <Icon className="w-5 h-5 stroke-2" />
                  </div>
                  <div className="flex flex-col justify-center pt-0.5">
                    <span className="font-bold text-[#0F172A] dark:text-white text-sm sm:text-base">
                      {item.title}
                    </span>
                      <span className="text-sm text-[#475569] dark:text-slate-400 font-normal mt-0.5 leading-snug">
                        {item.content}
                      </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Form Container */}
        <div className="min-w-0">
          <div className="bg-white dark:bg-[#111827] rounded-2xl p-4 sm:p-7 border border-[#E2E8F0] dark:border-slate-800 shadow-xs">
            <form
              onSubmit={handleSubmit}
              className="flex flex-col justify-between h-full space-y-5 sm:space-y-6"
            >
              {/* Họ và tên */}
              <Input
                label="Họ và tên"
                id="fullName"
                name="fullName"
                required
                maxLength={120}
                value={formData.fullName}
                onChange={handleChange}
                placeholder="Nhập họ và tên"
              />

              {/* Số điện thoại */}
              <Input
                type="tel"
                label="Số điện thoại"
                id="phone"
                name="phone"
                required
                maxLength={30}
                minLength={8}
                value={formData.phone}
                onChange={handleChange}
                placeholder="Nhập số điện thoại"
              />

              <Select
                label="Chủ đề hỗ trợ"
                id="course"
                name="course"
                value={formData.course}
                onChange={handleChange}
              >
                <option value={PRIVACY_TOPIC}>{PRIVACY_TOPIC}</option>
                <option value={COPYRIGHT_TOPIC}>{COPYRIGHT_TOPIC}</option>
                <option value="Luyện thi THPT Quốc gia">
                  Luyện thi THPT Quốc gia
                </option>
                <option value="Ôn thi Đánh giá năng lực (HSA/APT)">
                  Ôn thi Đánh giá năng lực (HSA/APT)
                </option>
                <option value="Tiếng Anh giao tiếp / IELTS">
                  Tiếng Anh giao tiếp / IELTS
                </option>
                <option value="Hỗ trợ tài khoản Inno Quiz">
                  Hỗ trợ tài khoản Inno Quiz
                </option>
                <option value="Khác">Khác</option>
              </Select>

              {/* Ghi chú */}
              <Textarea
                label="Nội dung lời nhắn"
                id="note"
                name="note"
                rows={4}
                required
                maxLength={4000}
                value={formData.note}
                onChange={handleChange}
                placeholder={privacy ? "Ví dụ, tôi muốn nhận bản sao kết quả học kỳ 1…" : copyright ? "Đường dẫn đề và thông tin về tác phẩm gốc…" : "Nhập nội dung cần hỗ trợ…"}
              />

              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                Khi gửi, bạn cho phép {DATA_CONTROLLER} lưu họ tên, số điện thoại, chủ đề và lời nhắn để xử lý yêu cầu và liên hệ lại.{" "}
                <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 underline dark:text-indigo-300">Xem quyền riêng tư<span className="sr-only"> (mở thẻ mới)</span></Link>
              </p>
              {requestId && (
                <div role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                  <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                  <span className="min-w-0">Đã gửi yêu cầu. Hãy lưu mã này để liên hệ lại.
                    <strong className="mt-1 block break-all">{requestId}</strong>
                  </span>
                </div>
              )}
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="lg" disabled={isSending}>
                  <Send className="w-4 h-4" />
                  {isSending ? "Đang gửi…" : "Gửi yêu cầu"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContactPage;
