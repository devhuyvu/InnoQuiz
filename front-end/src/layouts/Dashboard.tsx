import React from "react";
import { Link, useLocation } from "react-router-dom";
import Header from "../components/layout/header/Header";
import { Footer } from "../components/layout/footer/Footer";
import { Sidebar } from "../components/layout/sidebar/Sidebar";
import { MobileBottomNav } from "../components/layout/sidebar/MobileBottomNav";
import { SidebarProvider, useSidebar } from "../components/layout/sidebar/SidebarContext";
import { InterfaceBanner } from "../features/site-interface/InterfaceBanner";
import { findBannerScreen, showInterfaceLink, useSiteInterface } from "../features/site-interface/siteInterface";

const DashboardLayoutContent: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isCollapsed, isMobileOpen } = useSidebar();
  const { pathname } = useLocation();
  const { settings } = useSiteInterface();
  const available = showInterfaceLink(settings, pathname);
  const bannerScreen = findBannerScreen(pathname);

  return (
    <div className="min-h-screen flex bg-[#faf8f6] dark:bg-[#15111d] text-[#241b30] dark:text-slate-100 antialiased transition-colors duration-200 overflow-x-clip">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-lg focus:bg-indigo-700 focus:p-3 focus:text-white">Đến nội dung chính</a>
      {/* 1. Sidebar bên trái (Desktop hiển thị cố định, Mobile là ngăn kéo vuốt trượt) */}
      <Sidebar />

      {/* 2. Main Layout bên phải (tự động điều chỉnh khoảng lề theo trạng thái sidebar) */}
      <div
        inert={isMobileOpen}
        className={`flex-1 flex flex-col min-w-0 overflow-x-clip transition-[margin] duration-300 ease-in-out ${
          isCollapsed ? "lg:ml-20" : "lg:ml-64"
        }`}
      >
        {/* Header tinh gọn */}
        <Header />

        {/* Nội dung trang (có padding đáy pb-20 trên mobile để không bị che bởi Bottom Nav) */}
        <main id="main-content" className="flex-1 py-4 sm:py-6">
          {available ? <>
            {bannerScreen !== "home" && <InterfaceBanner screen={bannerScreen} className="base-container mb-5" />}
            {children}
          </> : (
            <div className="base-container py-10">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
                <h1 className="text-xl font-bold">Tính năng tạm ẩn</h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Quản trị viên đang ẩn tính năng này trên giao diện Quiz-Hub.</p>
                <Link className="btn-primary mt-4" to="/">Về trang chủ</Link>
              </section>
            </div>
          )}
        </main>

        {/* Footer */}
        <Footer />
      </div>

      {/* 3. Thanh điều hướng cố định dưới đáy màn hình trên Mobile */}
      {!isMobileOpen && <MobileBottomNav />}
    </div>
  );
};

export const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <SidebarProvider>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </SidebarProvider>
  );
};

export default DashboardLayout;
