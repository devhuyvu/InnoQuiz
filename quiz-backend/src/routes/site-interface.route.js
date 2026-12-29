import express from "express";
import multer from "multer";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { adminLimiter } from "../middlewares/rateLimiter.js";
import ApiError from "../utils/ApiError.js";
import {
  deleteInterfaceBanner, readBannerImage, readInterface, saveInterfaceBanner, setInterfaceFeature, updateBannerDisplay,
} from "../services/site-interface.service.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1750 * 1024, files: 2, fields: 1, fieldSize: 8192 },
}).fields([{ name: "desktop", maxCount: 1 }, { name: "mobile", maxCount: 1 }]);

const bannerUpload = (req, res, next) => {
  upload(req, res, error => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return next(new ApiError(413, "Mỗi ảnh banner được tải tối đa 1,7 MB.", [], "BANNER_UPLOAD_LIMIT"));
    }
    return next(error);
  });
};

function uploadedSettings(req) {
  try {
    return JSON.parse(req.body?.settings);
  } catch {
    throw new ApiError(400, "Thiếu cấu hình banner hợp lệ.");
  }
}

export const siteInterfaceRoute = express.Router();
siteInterfaceRoute.get("/", async (_req, res) => res.json(await readInterface()));
siteInterfaceRoute.get("/banners/:screen/images/:slot", async (req, res) => {
  const image = await readBannerImage(req.params.screen, req.params.slot, req.query.revision, false, req.query.id);
  res.set("Cache-Control", "public, max-age=3600, immutable").type("image/webp").send(image);
});

export const siteInterfaceAdminRoute = express.Router();
siteInterfaceAdminRoute.use(authMiddleware.authenticationUser, authMiddleware.requireRole("ADMIN"), adminLimiter);
siteInterfaceAdminRoute.get("/", async (_req, res) => res.json(await readInterface(true)));
siteInterfaceAdminRoute.patch("/features/:name", async (req, res) => {
  res.json(await setInterfaceFeature(req.params.name, req.body?.enabled, req.user.id));
});
siteInterfaceAdminRoute.put("/banners/:screen", bannerUpload, async (req, res) => {
  const group = await saveInterfaceBanner(req.params.screen, undefined, uploadedSettings(req), req.files ?? {}, req.user.id);
  res.json(group.items[0]);
});
siteInterfaceAdminRoute.put("/banners/:screen/:id", bannerUpload, async (req, res) => {
  res.json(await saveInterfaceBanner(req.params.screen, req.params.id, uploadedSettings(req), req.files ?? {}, req.user.id));
});
siteInterfaceAdminRoute.patch("/banners/:screen", async (req, res) => {
  res.json(await updateBannerDisplay(req.params.screen, req.body, req.user.id));
});
siteInterfaceAdminRoute.delete("/banners/:screen/:id", async (req, res) => {
  res.json(await deleteInterfaceBanner(req.params.screen, req.params.id, req.query.revision, req.user.id));
});
siteInterfaceAdminRoute.get("/banners/:screen/images/:slot", async (req, res) => {
  const image = await readBannerImage(req.params.screen, req.params.slot, req.query.revision, true, req.query.id);
  res.set("Cache-Control", "private, no-store");
  res.type("image/webp").send(image);
});
