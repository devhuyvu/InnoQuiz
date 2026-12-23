import { FooterBrand } from "../footer/pages/FooterBrand";
import { FooterLinks } from "../footer/pages/FooterLinks";
import { FooterSocial } from "../footer/pages/FooterSocial";

export function Footer() {
  return (
    <footer className="bg-[#fffdfa] dark:bg-[#1d1728] border-t border-[#e9e1ef] dark:border-[#3b2f4e] pb-[calc(4rem+env(safe-area-inset-bottom))] transition-colors lg:pb-0">
      {/* Main footer */}
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          <FooterBrand />

          <FooterLinks
            title="Sản phẩm"
            links={[
              { label: "Nhập PDF, Word", href: "/converter" },
              { label: "Đề thi trắc nghiệm", href: "/quiz" },
              { label: "Luyện tập tự do", href: "/practice" },
              { label: "Kết quả & Thống kê", href: "/history" },
            ]}
          />

          <FooterLinks
            title="Hỗ trợ"
            links={[
              { label: "Trung tâm trợ giúp", href: "/contact" },
              { label: "Tin tức học tập", href: "/news" },
              { label: "Yêu cầu dữ liệu", href: "/contact?topic=privacy" },
              { label: "Báo vi phạm", href: "/contact?topic=copyright" },
            ]}
          />

          <FooterSocial />
        </div>
      </div>

      {/* Bottom copyright */}
      <div className="border-t border-[#E2E8F0] dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 text-sm text-[#64748B] dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 Inno Quiz (HUBT EDTECH). All rights reserved.</p>

            <div className="flex gap-6 text-xs sm:text-sm">
              <a href="/terms" className="hover:text-[#4F46E5] dark:hover:text-indigo-400 transition-colors">
                Điều khoản dịch vụ
              </a>
              <a href="/privacy" className="hover:text-[#4F46E5] dark:hover:text-indigo-400 transition-colors">
                Chính sách bảo mật
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
