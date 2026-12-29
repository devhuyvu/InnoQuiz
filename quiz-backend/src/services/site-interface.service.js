import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "../config/DB.js";
import ApiError from "../utils/ApiError.js";
import {
  assertInterfaceKey, bannerDisplayFields, bannerFields, bannerImageSlots, bannerScreens, interfaceFeatures,
  legacyBannerId, maxBannersPerScreen, readBannerGroup, shownBanners, siteInterfacePrefix,
  validBannerId, validBannerRevision,
} from "../domain/site-interface.js";

const settingKey = (kind, name) => siteInterfacePrefix + kind + ":" + name;
const bannerKey = screen => settingKey("banner", screen);
const imageKey = (screen, id, slot) => settingKey("image",
  id === legacyBannerId ? `${screen}:${slot}` : `${screen}:${id}:${slot}`);
const changed = () => new ApiError(409, "Banner đã được cập nhật ở nơi khác. Tải lại để xem bản mới.", [], "SITE_BANNER_CHANGED");
const missing = () => new ApiError(404, "Không tìm thấy banner.");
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
  const bannerGroups = {};
  for (const screen of bannerScreens) {
    const raw = values.get(bannerKey(screen));
    if (!raw) continue;
    const group = readBannerGroup(raw);
    const items = includeDisabled ? group.items : shownBanners(group);
    bannerGroups[screen] = { ...group, items };
    if (items[0]) banners[screen] = items[0];
  }
  return { features, banners, bannerGroups };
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
  const maxPixels = 20_000_000;
  let output;
  try {
    const image = sharp(file.buffer, { limitInputPixels: maxPixels }).rotate();
    const { format, compression, width, height } = await image.metadata();
    const avif = format === "heif" && compression === "av1";
    if (!["jpeg", "png", "webp"].includes(format) && !avif) throw new Error("Unsupported banner image format");
    if (width * height > maxPixels) throw new ApiError(400, "Ảnh vượt quá 20 megapixel. Hãy giảm chiều rộng hoặc chiều cao ảnh.", [], "BANNER_PIXEL_LIMIT");
    output = await image.resize({
      width: slot === "mobile" ? 900 : 1680,
      height: slot === "mobile" ? 1000 : 900,
      fit: "inside",
      withoutEnlargement: true,
    }).webp({ quality: 80 }).toBuffer();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.message?.includes("pixel limit")) {
      throw new ApiError(400, "Ảnh vượt quá 20 megapixel. Hãy giảm chiều rộng hoặc chiều cao ảnh.", [], "BANNER_PIXEL_LIMIT");
    }
    throw new ApiError(400, "Không đọc được ảnh banner. Hãy chọn tệp JPG, PNG, WebP hoặc AVIF hợp lệ.", [], "INVALID_BANNER_IMAGE");
  }
  if (output.length > 450 * 1024) {
    throw new ApiError(400, "Ảnh WebP sau khi tối ưu vẫn vượt 450 KB. Hãy giảm kích thước ảnh hoặc dùng ảnh ít chi tiết hơn.", [], "BANNER_OPTIMIZED_LIMIT");
  }
  return output.toString("base64");
}

async function updateGroup(screen, userId, edit) {
  assertInterfaceKey(bannerScreens, screen);
  const key = bannerKey(screen);
  try {
    return await prisma.$transaction(async tx => {
      const current = await tx.securitySetting.findUnique({ where: { key }, select: { value: true } });
      const group = { ...await edit(readBannerGroup(current?.value), tx), revision: randomUUID() };
      const value = JSON.stringify(group);
      if (current) {
        const update = await tx.securitySetting.updateMany({
          where: { key, value: current.value }, data: { value, updatedBy: userId },
        });
        if (!update.count) throw changed();
      } else {
        await tx.securitySetting.create({ data: describe(key, value, userId) });
      }
      return group;
    });
  } catch (error) {
    if (error?.code === "P2002" || error?.code === "P2034") throw changed();
    throw error;
  }
}

export async function saveInterfaceBanner(screen, requestedId, body, files, userId) {
  assertInterfaceKey(bannerScreens, screen);
  if (requestedId !== undefined && !validBannerId(requestedId)) throw missing();
  const details = bannerFields(body);
  const photos = {};
  for (const slot of bannerImageSlots) {
    if (files[slot]?.[0]) photos[slot] = await bannerImage(files[slot][0], slot);
  }

  return updateGroup(screen, userId, async (group, tx) => {
    const id = requestedId ?? group.items[0]?.id ?? legacyBannerId;
    const index = group.items.findIndex(item => item.id === id);
    const previous = group.items[index];
    if ((previous?.revision ?? "") !== body.revision) throw changed();
    if (!previous && group.items.length >= maxBannersPerScreen) {
      throw new ApiError(400, `Mỗi màn hình chứa tối đa ${maxBannersPerScreen} banner.`);
    }
    const banner = { ...details, id, revision: randomUUID(), images: {} };
    for (const slot of bannerImageSlots) {
      banner.images[slot] = Boolean(photos[slot] || (previous?.images[slot] && !body.removeImages.includes(slot)));
    }
    const uploadedPhoto = banner.images.desktop || banner.images.mobile;
    if (banner.enabled && !banner.title && !banner.description) {
      if (!uploadedPhoto && !banner.campusPhoto) throw new ApiError(400, "Thêm văn bản hoặc ảnh trước khi hiển thị banner.");
      if (uploadedPhoto && !banner.alt) throw new ApiError(400, "Nhập mô tả ảnh khi banner chỉ có hình.");
    }
    for (const slot of bannerImageSlots) {
      const key = imageKey(screen, id, slot);
      const photo = photos[slot];
      if (photo) {
        await tx.securitySetting.upsert({
          where: { key }, create: describe(key, photo, userId), update: { value: photo, updatedBy: userId },
        });
      } else if (body.removeImages.includes(slot)) {
        await tx.securitySetting.deleteMany({ where: { key } });
      }
    }
    const items = [...group.items];
    if (previous) items[index] = banner;
    else items.push(banner);
    return { ...group, items };
  });
}

export function updateBannerDisplay(screen, body, userId) {
  const fields = bannerDisplayFields(body);
  return updateGroup(screen, userId, group => {
    if (group.revision !== body.revision) throw changed();
    let items = group.items;
    if (body.order !== undefined) {
      const entries = new Map(items.map(item => [item.id, item]));
      if (!Array.isArray(body.order) || body.order.length !== entries.size ||
          new Set(body.order).size !== entries.size || !body.order.every(id => entries.has(id))) {
        throw new ApiError(400, "Thứ tự banner không hợp lệ.");
      }
      items = body.order.map(id => entries.get(id));
    }
    return { ...group, ...fields, items };
  });
}

export function deleteInterfaceBanner(screen, id, revision, userId) {
  if (!validBannerId(id)) throw missing();
  if (!validBannerRevision(revision)) throw new ApiError(400, "Thiếu phiên bản banner cần xóa.");
  return updateGroup(screen, userId, async (group, tx) => {
    const current = group.items.find(item => item.id === id);
    if (!current) throw missing();
    if (current.revision !== revision) throw changed();
    await tx.securitySetting.deleteMany({ where: { key: { in: bannerImageSlots.map(slot => imageKey(screen, id, slot)) } } });
    return { ...group, items: group.items.filter(item => item.id !== id) };
  });
}

export async function readBannerImage(screen, slot, revision, includeDisabled = false, requestedId) {
  assertInterfaceKey(bannerScreens, screen);
  assertInterfaceKey(bannerImageSlots, slot);
  const missingImage = () => new ApiError(404, "Không tìm thấy ảnh banner.");
  if (!validBannerRevision(revision) || (requestedId !== undefined && !validBannerId(requestedId))) {
    throw missingImage();
  }
  const metaKey = bannerKey(screen);
  let id = requestedId;
  if (!id) {
    // Older clients send only the revision. Resolve the image key before verifying it again.
    const row = await prisma.securitySetting.findUnique({ where: { key: metaKey }, select: { value: true } });
    id = readBannerGroup(row?.value).items.find(item => item.revision === revision)?.id;
  }
  if (!id) throw missingImage();
  const fileKey = imageKey(screen, id, slot);
  const rows = await prisma.securitySetting.findMany({
    where: { key: { in: [metaKey, fileKey] } }, select: { key: true, value: true },
  });
  const metadata = rows.find(row => row.key === metaKey);
  const file = rows.find(row => row.key === fileKey);
  const group = readBannerGroup(metadata?.value);
  const items = includeDisabled ? group.items : shownBanners(group);
  if (!file || !items.some(item => item.id === id && item.revision === revision && item.images[slot])) {
    throw missingImage();
  }
  return Buffer.from(file.value, "base64");
}
