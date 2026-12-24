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

export function assertInterfaceKey(allowed, key) {
  if (!allowed.includes(key)) throw new ApiError(404, "Không tìm thấy vị trí cấu hình.");
}

const invalidBanner = message => new ApiError(400, message, [], "INVALID_SITE_BANNER");

export function bannerFields(body) {
  if (!body || typeof body.enabled !== "boolean") throw invalidBanner("Trạng thái banner không hợp lệ.");
  const result = { enabled: body.enabled };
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
  if (typeof body.revision !== "string" || !/^(?:[a-f0-9-]{36})?$/.test(body.revision) ||
      !Array.isArray(body.removeImages) || body.removeImages.length > 2 ||
      body.removeImages.some(slot => !bannerImageSlots.includes(slot))) {
    throw invalidBanner("Phiên chỉnh sửa banner không hợp lệ. Hãy tải lại cấu hình.");
  }
  return result;
}
