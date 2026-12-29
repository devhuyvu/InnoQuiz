import { createContext, useContext } from "react";
import { privateApi, publicApi } from "../../utils/axiosInstance";

export const featureOptions = {
  practice: { label: "Ôn tập", paths: ["/practice"] },
  mockExam: { label: "Thi thử", paths: ["/mock-exam"] },
  flashcards: { label: "Flashcard", paths: ["/flashcards"] },
  converter: { label: "Nhập PDF, Word", paths: ["/converter", "/tools/pdf-converter"] },
  pets: { label: "Pet học tập", paths: ["/pets"] },
  favorites: { label: "Đề yêu thích", paths: ["/favorites"] },
  news: { label: "Tin tức học tập", paths: ["/news"] },
  feedback: { label: "Đề xuất tính năng", paths: ["/feature-requests", "/roadmap"] },
  classes: { label: "Lớp học", paths: ["/classes"] },
  assignments: { label: "Bài được giao", paths: ["/assignments"] },
  rooms: { label: "Phòng thi", paths: ["/exam-rooms"] },
} as const;
export type InterfaceFeature = keyof typeof featureOptions;
export const bannerOptions = {
  home: { label: "Trang chủ", paths: ["/"] },
  explore: { label: "Khám phá", paths: ["/explore"] },
  catalog: { label: "Kho đề thi", paths: ["/quiz"] },
  quizDetail: { label: "Chi tiết đề thi", paths: [] },
  myQuizzes: { label: "Đề thi của tôi", paths: ["/my-quizzes"] },
  majors: { label: "Khoa & chuyên ngành", paths: ["/majors"] },
  ...featureOptions,
  profile: { label: "Hồ sơ cá nhân", paths: ["/profile"] },
  history: { label: "Lịch sử làm bài", paths: ["/history", "/my/history"] },
  progress: { label: "Tiến độ học tập", paths: ["/my/progress"] },
  wrongAnswers: { label: "Câu hỏi sai", paths: ["/my/wrong-answers"] },
  login: { label: "Đăng nhập", paths: ["/login"] },
  register: { label: "Đăng ký", paths: ["/register"] },
  contact: { label: "Hỗ trợ", paths: ["/contact"] },
  admin: { label: "Trang tổng quan quản trị", paths: ["/admin"] },
  teacher: { label: "Trang tổng quan giảng viên", paths: ["/teacher"] },
} as const;
export type BannerScreen = keyof typeof bannerOptions;
export const imageSlots = ["desktop", "mobile"] as const;
export type BannerImageSlot = (typeof imageSlots)[number];
export type SiteBanner = {
  id: string;
  enabled: boolean;
  campusPhoto: boolean;
  title: string;
  description: string;
  alt: string;
  action: string;
  href: string;
  revision: string;
  images: Record<BannerImageSlot, boolean>;
};
export type BannerGroup = {
  revision: string;
  mode: "single" | "slideshow";
  intervalSeconds: number;
  showDefault: boolean;
  items: SiteBanner[];
};
export type SiteInterface = {
  features: Partial<Record<InterfaceFeature, boolean>>;
  banners: Partial<Record<BannerScreen, SiteBanner>>;
  bannerGroups?: Partial<Record<BannerScreen, BannerGroup>>;
};

export const emptyBanner: SiteBanner = {
  id: "", enabled: true, campusPhoto: false, title: "", description: "", alt: "", action: "", href: "", revision: "",
  images: { desktop: false, mobile: false },
};
export const emptyBannerGroup: BannerGroup = {
  revision: "", mode: "single", intervalSeconds: 6, showDefault: true, items: [],
};
export const defaultHomeBanner = {
  title: "Hôm nay bạn ôn gì?",
  description: "Tìm đề theo học phần, luyện từng câu hoặc làm bài thi thử có bấm giờ.",
};

export function bannerGroupFor(settings: SiteInterface, screen: BannerScreen): BannerGroup {
  const group = settings.bannerGroups?.[screen];
  if (group) return group;
  const existing = settings.banners[screen];
  if (!existing) return emptyBannerGroup;
  return { ...emptyBannerGroup, revision: existing.revision, items: [{ ...existing, id: existing.id || "legacy" }] };
}

export function shownBanners(group: BannerGroup) {
  const active = group.items.filter(item => item.enabled);
  return group.mode === "slideshow" ? active : active.slice(0, 1);
}

function matchesFeaturePath(href: string, paths: readonly string[]) {
  const path = href.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  return paths.some(prefix => prefix === path || path.startsWith(prefix + "/"));
}

export function showInterfaceLink(settings: SiteInterface, href: string) {
  return !Object.entries(featureOptions).some(([key, feature]) =>
    settings.features[key as InterfaceFeature] === false && matchesFeaturePath(href, feature.paths),
  );
}

export function findBannerScreen(pathname: string): BannerScreen | undefined {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (/^\/quiz\/[^/]+$/.test(path)) return "quizDetail";
  if (path.startsWith("/news/")) return "news";
  return (Object.keys(bannerOptions) as BannerScreen[]).find(screen =>
    (bannerOptions[screen].paths as readonly string[]).includes(path));
}

const route = "/site-interface";
const adminRoute = "/admin" + route;
const bannerPath = (screen: BannerScreen) => `/banners/${screen}`;
type BannerImageSource = Pick<SiteBanner, "id" | "revision">;
const imagePath = (screen: BannerScreen, slot: BannerImageSlot, banner: BannerImageSource) =>
  `${bannerPath(screen)}/images/${slot}?${new URLSearchParams({ revision: banner.revision, id: banner.id })}`;

export const siteInterfaceApi = {
  async publicConfig(signal?: AbortSignal) {
    return (await publicApi.get<SiteInterface>(route, { signal })).data;
  },
  async adminConfig(signal?: AbortSignal) {
    return (await privateApi.get<SiteInterface>(adminRoute, { signal })).data;
  },
  async setFeature(name: InterfaceFeature, enabled: boolean) {
    return (await privateApi.patch<{ name: InterfaceFeature; enabled: boolean }>(adminRoute + "/features/" + name, { enabled })).data;
  },
  async saveBanner(screen: BannerScreen, banner: SiteBanner, files: Partial<Record<BannerImageSlot, File>>, removeImages: BannerImageSlot[]) {
    const form = new FormData();
    form.append("settings", JSON.stringify({ ...banner, removeImages }));
    for (const slot of imageSlots) {
      const file = files[slot];
      if (file) form.append(slot, file);
    }
    return (await privateApi.put<BannerGroup>(adminRoute + bannerPath(screen) + "/" + banner.id, form, {
      headers: { "Content-Type": "multipart/form-data" },
    })).data;
  },
  async saveDisplay(screen: BannerScreen, group: BannerGroup) {
    const { items, ...settings } = group;
    return (await privateApi.patch<BannerGroup>(adminRoute + bannerPath(screen), {
      ...settings, order: items.map(banner => banner.id),
    })).data;
  },
  async deleteBanner(screen: BannerScreen, banner: SiteBanner) {
    return (await privateApi.delete<BannerGroup>(adminRoute + bannerPath(screen) + "/" + banner.id, {
      params: { revision: banner.revision },
    })).data;
  },
  imageUrl(screen: BannerScreen, slot: BannerImageSlot, banner: SiteBanner) {
    return publicApi.getUri({ url: route + imagePath(screen, slot, banner) });
  },
  async adminImage(screen: BannerScreen, slot: BannerImageSlot, banner: BannerImageSource, signal: AbortSignal) {
    return (await privateApi.get<Blob>(adminRoute + imagePath(screen, slot, banner), { responseType: "blob", signal })).data;
  },
};

export const SiteInterfaceContext = createContext({ settings: { features: {}, banners: {} } as SiteInterface, refresh: () => {} });
export const useSiteInterface = () => useContext(SiteInterfaceContext);
