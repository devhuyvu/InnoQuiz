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

function notificationId(value) {
  if (!validId(value)) throw new ApiError(400, "Mã thông báo không hợp lệ.");
  return value.toLowerCase();
}

function audit(tx, actor, action, id, meta) {
  return tx.adminAuditLog.create({
    data: {
      adminId: actor.id, adminEmail: actor.email, action, targetType: "SystemNotification",
      targetId: id, ipAddress: meta.ip ?? "unknown", userAgent: meta.userAgent,
    },
  });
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

  async broadcasts(value = "1") {
    const requestedPage = Number(value);
    if (typeof value !== "string" || !/^\d+$/.test(value) || !Number.isSafeInteger(requestedPage) || requestedPage < 1) {
      throw new ApiError(400, "Trang thông báo không hợp lệ.");
    }
    const total = await prisma.systemNotification.count();
    const totalPages = Math.ceil(total / limit);
    const page = Math.min(requestedPage, Math.max(1, totalPages));
    const data = await prisma.systemNotification.findMany({
      select: displayFields,
      orderBy: newest,
      take: limit,
      skip: (page - 1) * limit,
    });
    return { data, pagination: { page, totalPages, total } };
  },

  async publish(actor, body, meta) {
    const id = notificationId(body?.id);
    const title = requiredText(body.title, 120, "Tiêu đề");
    const message = requiredText(body.message, 2000, "Nội dung");
    try {
      return await prisma.$transaction(async (tx) => {
        const item = await tx.systemNotification.create({
          data: { id, title, message, createdBy: actor.id },
          select: displayFields,
        });
        // After the insert, a concurrent deletion of this ID must have committed.
        const deleted = await tx.adminAuditLog.findFirst({
          where: { action: "DELETE_SYSTEM_NOTIFICATION", targetType: "SystemNotification", targetId: id },
          select: { id: true },
        });
        if (deleted) throw new ApiError(409, "Thông báo này đã được xóa.");
        await audit(tx, actor, "PUBLISH_SYSTEM_NOTIFICATION", item.id, meta);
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

  async edit(actor, rawId, body, meta) {
    const id = notificationId(rawId);
    const title = requiredText(body?.title, 120, "Tiêu đề");
    const message = requiredText(body?.message, 2000, "Nội dung");
    const previousTitle = requiredText(body?.previousTitle, 120, "Tiêu đề trước khi sửa");
    const previousMessage = requiredText(body?.previousMessage, 2000, "Nội dung trước khi sửa");
    return prisma.$transaction(async (tx) => {
      const [item] = await tx.systemNotification.updateManyAndReturn({
        where: { id, title: previousTitle, message: previousMessage },
        data: { title, message },
        select: displayFields,
      });
      if (item) {
        await audit(tx, actor, "EDIT_SYSTEM_NOTIFICATION", id, meta);
        return item;
      }
      const current = await tx.systemNotification.findUnique({ where: { id }, select: displayFields });
      if (!current) throw new ApiError(404, "Không tìm thấy thông báo.");
      if (current.title === title && current.message === message) return current;
      throw new ApiError(409, "Thông báo đã được sửa ở nơi khác. Đóng cửa sổ và mở lại để xem bản mới.");
    });
  },

  async remove(actor, rawId, meta) {
    const id = notificationId(rawId);
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.systemNotification.deleteMany({ where: { id } });
      if (count) await audit(tx, actor, "DELETE_SYSTEM_NOTIFICATION", id, meta);
    });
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
