import { Link } from "react-router-dom";
import { useSiteInterface } from "../../../../features/site-interface/siteInterface";

export function FooterSocial() {
  const { settings } = useSiteInterface();
  return (
    <div>
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Kết nối & đóng góp</h3>
      <p className="mt-4 text-sm leading-6 text-slate-500 dark:text-slate-400">{settings.features.feedback === false ? "Gửi yêu cầu hỗ trợ cho Inno Quiz." : "Gửi yêu cầu hỗ trợ hoặc theo dõi các đề xuất cải thiện Inno Quiz."}</p>
      <div className="mt-4 flex flex-col items-start gap-3 text-sm">
        <Link to="/contact" className="text-indigo-600 dark:text-indigo-400 hover:underline">Liên hệ hỗ trợ</Link>
        {settings.features.feedback !== false && <Link to="/feature-requests" className="text-indigo-600 dark:text-indigo-400 hover:underline">Đề xuất & lộ trình tính năng</Link>}
      </div>
    </div>
  );
}
