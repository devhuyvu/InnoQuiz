import ApiError from "../utils/ApiError.js";

export const siteInterfacePrefix = "SITE_INTERFACE:";
export const interfaceFeatures = [
  "practice", "mockExam", "flashcards", "converter", "pets", "favorites",
  "news", "feedback", "classes", "assignments", "rooms",
];
export const bannerScreens = [
  "home", "explore", "catalog", "quizDetail", "myQuizzes", "majors", "wrongAnswers",
  "practice", "mockExam", "flashcards", "converter",
  "pets", "favorites", "news", "feedback", "classes", "assignments", "rooms",
  "profile", "history", "progress", "login", "register", "contact", "admin", "teacher",
];
export const bannerImageSlots = ["desktop", "mobile"];
export const maxBannersPerScreen = 12;
export const legacyBannerId = "legacy";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const validBannerRevision = value => typeof value === "string" && uuid.test(value);
export const validBannerId = value => value === legacyBannerId || validBannerRevision(value);

export function readBannerGroup(raw) {
  const empty = { revision: "", mode: "single", intervalSeconds: 6, showDefault: true, items: [] };
  if (!raw) return empty;
  const stored = JSON.parse(raw);
  if (Array.isArray(stored.items)) return { ...empty, ...stored };
  return {
    ...empty, revision: stored.revision,
    items: [{ ...stored, id: legacyBannerId, campusPhoto: false }],
  };
}

export function shownBanners(group) {
  const active = group.items.filter(item => item.enabled);
  return group.mode === "slideshow" ? active : active.slice(0, 1);
}

export function assertInterfaceKey(allowed, key) {
  if (!allowed.includes(key)) throw new ApiError(404, "Không tìm thấy vị trí cấu hình.");
}

const invalidBanner = message => new ApiError(400, message, [], "INVALID_SITE_BANNER");

export function bannerFields(body) {
  if (!body || typeof body.enabled !== "boolean" ||
      (body.campusPhoto !== undefined && typeof body.campusPhoto !== "boolean")) {
    throw invalidBanner("Trạng thái banner không hợp lệ.");
  }
  const result = { enabled: body.enabled, campusPhoto: body.campusPhoto ?? false };
  for (const [key, max] of Object.entries({ title: 100, description: 280, alt: 160, action: 40, href: 500 })) {
    if (typeof body[key] !== "string" || body[key].length > max) {
      throw invalidBanner("Nội dung banner vượt độ dài cho phép hoặc không hợp lệ.");
    }
    result[key] = body[key].trim();
  }
  if (Boolean(result.action) !== Boolean(result.href)) {
    throw invalidBanner("Nhập cả tên nút và đường dẫn nếu banner có liên kết.");
  }
  if (result.href) {
    const href = result.href;
    let valid = /^\/(?!\/)/.test(href) && !/[\\\s\u0000-\u001f\u007f]/.test(href);
    if (!valid && /^https:\/\//i.test(href)) {
      try {
        const url = new URL(href);
        valid = Boolean(url.hostname && !url.username && !url.password && !/[\\\s\u0000-\u001f\u007f]/.test(href));
      } catch {
        valid = false;
      }
    }
    if (!valid) throw invalidBanner("Đường dẫn phải là trang trong Quiz-Hub hoặc địa chỉ HTTPS hợp lệ.");
  }
  if ((body.revision !== "" && !validBannerRevision(body.revision)) ||
      !Array.isArray(body.removeImages) || body.removeImages.length > 2 ||
      body.removeImages.some(slot => !bannerImageSlots.includes(slot))) {
    throw invalidBanner("Phiên chỉnh sửa banner không hợp lệ. Hãy tải lại cấu hình.");
  }
  return result;
}

export function bannerDisplayFields(body) {
  if (!body || !["single", "slideshow"].includes(body.mode) ||
      !Number.isInteger(body.intervalSeconds) || body.intervalSeconds < 3 || body.intervalSeconds > 30 ||
      typeof body.showDefault !== "boolean" || (body.revision !== "" && !validBannerRevision(body.revision))) {
    throw invalidBanner("Chọn chế độ hợp lệ và thời gian chuyển ảnh từ 3 đến 30 giây.");
  }
  return { mode: body.mode, intervalSeconds: body.intervalSeconds, showDefault: body.showDefault };
}
