import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "../config/DB.js";
import ApiError from "../utils/ApiError.js";
import {
  assertInterfaceKey, bannerFields, bannerImageSlots, bannerScreens, interfaceFeatures, siteInterfacePrefix,
} from "../domain/site-interface.js";

const settingKey = (kind, name) => siteInterfacePrefix + kind + ":" + name;
const bannerKey = screen => settingKey("banner", screen);
const imageKey = (screen, slot) => settingKey("image", screen + ":" + slot);
const changed = () => new ApiError(409, "Banner đã được cập nhật ở nơi khác. Tải lại để xem bản mới.", [], "SITE_BANNER_CHANGED");
const describe = (key, value, userId) => ({ key, value, category: "SITE_INTERFACE", updatedBy: userId });

export async function readInterface(includeDisabled = false) {
  const featureKeys = interfaceFeatures.map(name => settingKey("feature", name));
  const screenKeys = bannerScreens.map(bannerKey);
  const rows = await prisma.securitySetting.findMany({
    where: { key: { in: [...featureKeys, ...screenKeys] } },
    select: { key: true, value: true },
  });
  const values = new Map(rows.map(({ key, value }) => [key, value]));
  const features = Object.fromEntries(interfaceFeatures.map(name => [name, values.get(settingKey("feature", name)) !== "false"]));
  const banners = {};
  for (const screen of bannerScreens) {
    const raw = values.get(bannerKey(screen));
    if (!raw) continue;
    const banner = JSON.parse(raw);
    if (includeDisabled || banner.enabled) banners[screen] = banner;
  }
  return { features, banners };
}

export async function setInterfaceFeature(name, enabled, userId) {
  assertInterfaceKey(interfaceFeatures, name);
  if (typeof enabled !== "boolean") throw new ApiError(400, "Trạng thái tính năng không hợp lệ.");
  const key = settingKey("feature", name);
  const value = String(enabled);
  await prisma.securitySetting.upsert({
    where: { key }, create: describe(key, value, userId), update: { value, updatedBy: userId },
  });
  return { name, enabled };
}

async function bannerImage(file, slot) {
  try {
    const image = sharp(file.buffer, { limitInputPixels: 20_000_000 }).rotate();
    const { format } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format)) throw new Error("Unsupported banner image format");
    const output = await image.resize({
      width: slot === "mobile" ? 900 : 1680,
      height: slot === "mobile" ? 1000 : 900,
      fit: "inside",
      withoutEnlargement: true,
    }).webp({ quality: 80 }).toBuffer();
    if (output.length > 450 * 1024) throw new Error("Banner exceeds optimized size limit");
    return output.toString("base64");
  } catch {
    throw new ApiError(400, "Ảnh banner không hợp lệ hoặc quá lớn. Hãy dùng ảnh JPG, PNG hoặc WebP nhỏ hơn.", [], "INVALID_BANNER_IMAGE");
  }
}

export async function saveInterfaceBanner(screen, body, files, userId) {
  assertInterfaceKey(bannerScreens, screen);
  const details = bannerFields(body);
  const photos = {};
  for (const slot of bannerImageSlots) {
    if (files[slot]?.[0]) photos[slot] = await bannerImage(files[slot][0], slot);
  }
  const key = bannerKey(screen);
  try {
    return await prisma.$transaction(async tx => {
      const current = await tx.securitySetting.findUnique({ where: { key }, select: { value: true } });
      const previous = current ? JSON.parse(current.value) : null;
      if ((previous?.revision ?? "") !== body.revision) throw changed();
      const banner = {
        ...details, revision: randomUUID(),
        images: { desktop: previous?.images?.desktop ?? false, mobile: previous?.images?.mobile ?? false },
      };
      for (const slot of bannerImageSlots) {
        if (body.removeImages.includes(slot)) banner.images[slot] = false;
        if (photos[slot]) banner.images[slot] = true;
      }
      if (banner.enabled && (!banner.title && !banner.description && !banner.images.desktop && !banner.images.mobile)) {
        throw new ApiError(400, "Thêm văn bản hoặc ảnh trước khi hiển thị banner.");
      }
      if (banner.enabled && !banner.title && !banner.description && !banner.alt) {
        throw new ApiError(400, "Nhập mô tả ảnh khi banner chỉ có hình.");
      }
      const value = JSON.stringify(banner);
      if (current) {
        const update = await tx.securitySetting.updateMany({
          where: { key, value: current.value }, data: { value, updatedBy: userId },
        });
        if (!update.count) throw changed();
      } else {
        await tx.securitySetting.create({ data: describe(key, value, userId) });
      }
      for (const slot of bannerImageSlots) {
        const key = imageKey(screen, slot);
        const photo = photos[slot];
        if (photo) {
          await tx.securitySetting.upsert({
            where: { key }, create: describe(key, photo, userId), update: { value: photo, updatedBy: userId },
          });
        } else if (body.removeImages.includes(slot)) {
          await tx.securitySetting.deleteMany({ where: { key } });
        }
      }
      return banner;
    });
  } catch (error) {
    if (error?.code === "P2002" || error?.code === "P2034") throw changed();
    throw error;
  }
}

export async function readBannerImage(screen, slot, revision, includeDisabled = false) {
  assertInterfaceKey(bannerScreens, screen);
  assertInterfaceKey(bannerImageSlots, slot);
  if (typeof revision !== "string" || !/^[a-f0-9-]{36}$/.test(revision)) {
    throw new ApiError(404, "Không tìm thấy ảnh banner.");
  }
  const metaKey = bannerKey(screen);
  const fileKey = imageKey(screen, slot);
  const rows = await prisma.securitySetting.findMany({
    where: { key: { in: [metaKey, fileKey] } }, select: { key: true, value: true },
  });
  const metadata = rows.find(row => row.key === metaKey);
  const file = rows.find(row => row.key === fileKey);
  const banner = metadata && JSON.parse(metadata.value);
  if (!file || banner?.revision !== revision || (!banner.enabled && !includeDisabled)) {
    throw new ApiError(404, "Không tìm thấy ảnh banner.");
  }
  return Buffer.from(file.value, "base64");
}
