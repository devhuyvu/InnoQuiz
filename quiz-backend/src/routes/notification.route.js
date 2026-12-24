import express from "express";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { notificationService } from "../services/notification.service.js";

export const notificationRoute = express.Router();
const admin = authMiddleware.requireRole("ADMIN");
const auditMeta = (req) => ({ ip: req.ip, userAgent: req.get("User-Agent") });

notificationRoute.use(authMiddleware.authenticationUser);
notificationRoute.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

notificationRoute.get("/", async (req, res) => {
  res.json({ success: true, data: await notificationService.inbox(req.user.id) });
});
notificationRoute.patch("/receipts", async (req, res) => {
  await notificationService.updateReceipts(req.user.id, req.body);
  res.status(204).end();
});
notificationRoute.get("/broadcasts", admin, async (req, res) => {
  res.json({ success: true, ...await notificationService.broadcasts(req.query.page) });
});
notificationRoute.post("/broadcasts", admin, async (req, res) => {
  const { item, created } = await notificationService.publish(req.user, req.body, auditMeta(req));
  res.status(created ? 201 : 200).json({ success: true, data: item });
});
notificationRoute.patch("/broadcasts/:id", admin, async (req, res) => {
  const item = await notificationService.edit(req.user, req.params.id, req.body, auditMeta(req));
  res.json({ success: true, data: item });
});
notificationRoute.delete("/broadcasts/:id", admin, async (req, res) => {
  await notificationService.remove(req.user, req.params.id, auditMeta(req));
  res.status(204).end();
});
