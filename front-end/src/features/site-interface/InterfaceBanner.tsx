import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { Link } from "react-router-dom";
import HubtCampusPhoto from "../../components/ui/HubtCampusPhoto";
import { bannerGroupFor, shownBanners, siteInterfaceApi, useSiteInterface } from "./siteInterface";
import type { BannerGroup, BannerImageSlot, BannerScreen, SiteBanner } from "./siteInterface";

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
      {photo ? (
        <picture className="block bg-indigo-100 dark:bg-indigo-950">
          {images.mobile && <source media="(max-width: 639px)" srcSet={images.mobile} />}
          <img src={photo} alt={banner.alt} decoding="async" className="block max-h-80 w-full object-cover" />
        </picture>
      ) : banner.campusPhoto && <HubtCampusPhoto className="h-44 sm:h-64" sizes="(min-width: 1280px) 1100px, 100vw" />}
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

function BannerSlide({ screen, banner }: { screen: BannerScreen; banner: SiteBanner }) {
  const images = {
    desktop: banner.images.desktop ? siteInterfaceApi.imageUrl(screen, "desktop", banner) : undefined,
    mobile: banner.images.mobile ? siteInterfaceApi.imageUrl(screen, "mobile", banner) : undefined,
  };
  return <InterfaceBannerContent banner={banner} images={images} />;
}

const slideControl = "grid size-10 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-white text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-indigo-900 dark:bg-slate-900 dark:text-indigo-200";

function BannerSlideshow({ screen, group, banners, className }: {
  screen: BannerScreen;
  group: BannerGroup;
  banners: SiteBanner[];
  className?: string;
}) {
  const [activeId, setActiveId] = useState(banners[0].id);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [hovered, setHovered] = useState(false);
  const index = Math.max(0, banners.findIndex(banner => banner.id === activeId));
  const active = banners[index];

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pauseOnReducedMotion = (event: MediaQueryListEvent) => {
      if (event.matches) setPaused(true);
    };
    preference.addEventListener("change", pauseOnReducedMotion);
    return () => preference.removeEventListener("change", pauseOnReducedMotion);
  }, []);

  useEffect(() => {
    if (paused || hovered) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setActiveId(current => banners[(banners.findIndex(banner => banner.id === current) + 1) % banners.length].id);
      }
    }, group.intervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [paused, hovered, group.intervalSeconds, banners]);

  function move(next: number) {
    setPaused(true);
    setActiveId(banners[(next + banners.length) % banners.length].id);
  }

  return (
    <div className={className} role="region" aria-label="Trình chiếu banner"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocusCapture={event => {
        if (event.target.matches(":focus-visible") && !event.currentTarget.contains(event.relatedTarget)) setPaused(true);
      }}>
      <BannerSlide screen={screen} banner={active} />
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-between">
        <div className="flex items-center gap-1.5">
          <button type="button" className={slideControl} aria-label="Banner trước" onClick={() => move(index - 1)}><ChevronLeft size={17} aria-hidden /></button>
          <span className="px-2 text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200" aria-live={paused ? "polite" : "off"}>{index + 1} / {banners.length}</span>
          <button type="button" className={slideControl} aria-label="Banner tiếp theo" onClick={() => move(index + 1)}><ChevronRight size={17} aria-hidden /></button>
        </div>
        <button type="button" className={slideControl} aria-label={paused ? "Phát trình chiếu" : "Tạm dừng trình chiếu"}
          onClick={() => setPaused(value => !value)}>
          {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
        </button>
      </div>
    </div>
  );
}

export function InterfaceBanner({ screen, className }: { screen?: BannerScreen; className?: string }) {
  const { settings } = useSiteInterface();
  if (!screen) return null;
  const group = bannerGroupFor(settings, screen);
  const visible = shownBanners(group);
  if (!visible.length) return null;
  if (visible.length === 1) return <div className={className}><BannerSlide screen={screen} banner={visible[0]} /></div>;
  return <BannerSlideshow key={screen} screen={screen} group={group} banners={visible} className={className} />;
}
