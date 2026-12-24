import express from "express";
import multer from "multer";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { adminLimiter } from "../middlewares/rateLimiter.js";
import ApiError from "../utils/ApiError.js";
import { readBannerImage, readInterface, saveInterfaceBanner, setInterfaceFeature } from "../services/site-interface.service.js";

const bannerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1750 * 1024, files: 2, fields: 1, fieldSize: 4096 },
}).fields([{ name: "desktop", maxCount: 1 }, { name: "mobile", maxCount: 1 }]);

export const siteInterfaceRoute = express.Router();
siteInterfaceRoute.get("/", async (_req, res) => res.json(await readInterface()));
siteInterfaceRoute.get("/banners/:screen/images/:slot", async (req, res) => {
  const image = await readBannerImage(req.params.screen, req.params.slot, req.query.revision);
  res.set("Cache-Control", "public, max-age=3600, immutable").type("image/webp").send(image);
});

export const siteInterfaceAdminRoute = express.Router();
siteInterfaceAdminRoute.use(authMiddleware.authenticationUser, authMiddleware.requireRole("ADMIN"), adminLimiter);
siteInterfaceAdminRoute.get("/", async (_req, res) => res.json(await readInterface(true)));
siteInterfaceAdminRoute.patch("/features/:name", async (req, res) => {
  res.json(await setInterfaceFeature(req.params.name, req.body?.enabled, req.user.id));
});
siteInterfaceAdminRoute.put("/banners/:screen", bannerUpload, async (req, res) => {
  let body;
  try {
    body = JSON.parse(req.body?.settings);
  } catch {
    throw new ApiError(400, "Thiếu cấu hình banner hợp lệ.");
  }
  res.json(await saveInterfaceBanner(req.params.screen, body, req.files ?? {}, req.user.id));
});
siteInterfaceAdminRoute.get("/banners/:screen/images/:slot", async (req, res) => {
  const image = await readBannerImage(req.params.screen, req.params.slot, req.query.revision, true);
  res.type("image/webp").send(image);
});
