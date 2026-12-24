import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { siteInterfaceApi, useSiteInterface } from "./siteInterface";
import type { BannerImageSlot, BannerScreen, SiteBanner } from "./siteInterface";

type BannerImages = Partial<Record<BannerImageSlot, string>>;

export function InterfaceBannerContent({ banner, images = {}, preview = false }: {
  banner: SiteBanner;
  images?: BannerImages;
  preview?: boolean;
}) {
  const photo = images.desktop || images.mobile;
  const content = banner.title || banner.description || banner.action;
  return (
    <aside aria-label={preview ? "Xem trước banner" : "Banner của trang"} className="overflow-hidden rounded-2xl border border-indigo-100 bg-indigo-50 text-slate-950 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-slate-100">
      {photo && (
        <picture className="block bg-indigo-100 dark:bg-indigo-950">
          {images.mobile && <source media="(max-width: 639px)" srcSet={images.mobile} />}
          <img src={photo} alt={banner.alt} decoding="async" className="block max-h-80 w-full object-cover" />
        </picture>
      )}
      {content && (
        <div className="flex flex-col items-start gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 space-y-1">
            {banner.title && <h2 className="break-words text-lg font-bold tracking-tight sm:text-xl">{banner.title}</h2>}
            {banner.description && <p className="break-words text-sm leading-6 text-slate-700 dark:text-slate-300">{banner.description}</p>}
          </div>
          {banner.action && banner.href && (preview
            ? <span className="btn-outline shrink-0" aria-hidden>{banner.action}<ArrowUpRight size={16} /></span>
            : banner.href.startsWith("/")
              ? <Link to={banner.href} className="btn-outline shrink-0">{banner.action}<ArrowUpRight size={16} aria-hidden /></Link>
              : <a href={banner.href} target="_blank" rel="noopener noreferrer" className="btn-outline shrink-0">{banner.action}<ArrowUpRight size={16} aria-hidden /></a>)}
        </div>
      )}
    </aside>
  );
}

export function InterfaceBanner({ screen, className }: { screen?: BannerScreen; className?: string }) {
  const { settings } = useSiteInterface();
  const banner = screen && settings.banners[screen];
  if (!screen || !banner?.enabled) return null;
  const images = {
    desktop: banner.images.desktop ? siteInterfaceApi.imageUrl(screen, "desktop", banner.revision) : undefined,
    mobile: banner.images.mobile ? siteInterfaceApi.imageUrl(screen, "mobile", banner.revision) : undefined,
  };
  return <div className={className}><InterfaceBannerContent banner={banner} images={images} /></div>;
}
