import { prisma } from "../config/DB.js";
import ApiError from "../utils/ApiError.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const limit = 30;
const displayFields = { id: true, title: true, message: true, createdAt: true };
const newest = [{ createdAt: "desc" }, { id: "desc" }];

function requiredText(value, max, label) {
  const cleaned = typeof value === "string" ? value.trim() : "";
  if (!cleaned || cleaned.length > max) {
    throw new ApiError(400, `${label} phải có từ 1 đến ${max} ký tự.`);
  }
  return cleaned;
}

function validId(value) {
  return typeof value === "string" && uuid.test(value);
}

export const notificationService = {
  async inbox(userId) {
    const items = await prisma.systemNotification.findMany({
      where: { receipts: { none: { userId, dismissed: true } } },
      orderBy: newest,
      take: limit,
      select: { ...displayFields, receipts: { where: { userId }, select: { read: true } } },
    });
    return items.map(({ receipts, ...item }) => ({ ...item, isRead: receipts[0]?.read ?? false }));
  },

  broadcasts() {
    return prisma.systemNotification.findMany({
      select: displayFields,
      orderBy: newest,
      take: limit,
    });
  },

  async publish(actor, body, meta) {
    if (!validId(body?.id)) throw new ApiError(400, "Mã thông báo không hợp lệ.");
    const id = body.id.toLowerCase();
    const title = requiredText(body.title, 120, "Tiêu đề");
    const message = requiredText(body.message, 2000, "Nội dung");
    try {
      return await prisma.$transaction(async (tx) => {
        const item = await tx.systemNotification.create({
          data: { id, title, message, createdBy: actor.id },
          select: displayFields,
        });
        await tx.adminAuditLog.create({
          data: {
            adminId: actor.id,
            adminEmail: actor.email,
            action: "PUBLISH_SYSTEM_NOTIFICATION",
            targetType: "SystemNotification",
            targetId: item.id,
            ipAddress: meta.ip ?? "unknown",
            userAgent: meta.userAgent,
          },
        });
        return { item, created: true };
      });
    } catch (error) {
      if (error?.code !== "P2002") throw error;
      const existing = await prisma.systemNotification.findUnique({
        where: { id },
        select: { ...displayFields, createdBy: true },
      });
      if (!existing || existing.createdBy !== actor.id || existing.title !== title || existing.message !== message) {
        throw new ApiError(409, "Mã thông báo đã được dùng cho nội dung khác.");
      }
      const { id: itemId, createdAt } = existing;
      return { item: { id: itemId, title, message, createdAt }, created: false };
    }
  },

  async updateReceipts(userId, body) {
    const { ids, action } = body ?? {};
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > limit || !ids.every(validId) ||
        (action !== "read" && action !== "dismiss")) {
      throw new ApiError(400, "Thao tác với thông báo không hợp lệ.");
    }
    const idsToUpdate = [...new Set(ids.map((id) => id.toLowerCase()))];
    const rows = await prisma.systemNotification.findMany({
      where: { id: { in: idsToUpdate } },
      select: { id: true },
    });
    if (rows.length !== idsToUpdate.length) throw new ApiError(404, "Không tìm thấy thông báo.");
    const flags = action === "dismiss" ? { read: true, dismissed: true } : { read: true };
    await prisma.$transaction(idsToUpdate.sort().map((notificationId) =>
      prisma.systemNotificationReceipt.upsert({
        where: { notificationId_userId: { notificationId, userId } },
        create: { notificationId, userId, ...flags },
        update: flags,
      }),
    ));
  },
};
