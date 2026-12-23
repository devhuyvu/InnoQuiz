import express from "express";
import bcrypt from "bcrypt";
import rateLimit from "express-rate-limit";
import { createHash, randomBytes } from "node:crypto";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { prisma } from "../config/DB.js";
import { authAccountDetails, issueLoginSession } from "../services/auth.service.js";
import { getSocialConfig, socialAuthorizationUrl, socialProviders, verifySocialSubject } from "../services/socialProvider.service.js";
import ApiError from "../utils/ApiError.js";

export const socialAuthRoute = express.Router();
const attemptLifetimeMs = 10 * 60 * 1000;
const socialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { statusCode: 429, message: "Bạn đã thử đăng nhập liên kết quá nhiều lần. Vui lòng đợi rồi thử lại." },
});
const randomValue = () => randomBytes(32).toString("base64url");
const hash = (value, encoding = "hex") => createHash("sha256").update(value).digest(encoding);
const isRandomValue = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
const invalidAttempt = () => new ApiError(400, "Yêu cầu đăng nhập đã hết hạn hoặc không hợp lệ. Hãy bắt đầu lại.", [], "SOCIAL_ATTEMPT_INVALID");

socialAuthRoute.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const enabled = () => socialProviders.filter(provider => getSocialConfig(provider));

function configuredProvider(req) {
  const config = getSocialConfig(req.params.provider);
  if (!config) throw new ApiError(404, "Phương thức đăng nhập này chưa được bật.", [], "SOCIAL_NOT_CONFIGURED");
  if (req.headers.origin && req.headers.origin !== config.origin) throw invalidAttempt();
  return config;
}

async function confirmPassword(userId, password) {
  if (typeof password !== "string" || !password || password.length > 1024) {
    throw new ApiError(400, "Nhập mật khẩu Quiz-Hub để xác nhận.", [], "SOCIAL_PASSWORD_REQUIRED");
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, status: true, emailVerified: true } });
  if (!user || user.status !== "ACTIVE" || !user.emailVerified || !await bcrypt.compare(password, user.password)) {
    throw new ApiError(403, "Không xác nhận được mật khẩu Quiz-Hub.", [], "SOCIAL_PASSWORD_INVALID");
  }
}

async function begin(req, userId) {
  const config = configuredProvider(req);
  const browserProof = req.body?.browserProof;
  if (!isRandomValue(browserProof)) throw invalidAttempt();
  if (userId) await confirmPassword(userId, req.body?.password);
  const state = randomValue();
  const nonce = config.provider === "google" ? randomValue() : null;
  const verifier = nonce ? randomValue() : null;
  await prisma.socialLoginAttempt.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await prisma.socialLoginAttempt.create({ data: {
    stateHash: hash(state),
    browserHash: hash(browserProof),
    provider: config.provider.toUpperCase(),
    userId,
    nonce,
    verifier,
    expiresAt: new Date(Date.now() + attemptLifetimeMs),
  } });
  return socialAuthorizationUrl(config, state, { nonce, challenge: verifier && hash(verifier, "base64url") });
}

async function finish(req, userId) {
  const config = configuredProvider(req);
  const { state, browserProof, code } = req.body ?? {};
  if (!isRandomValue(state) || !isRandomValue(browserProof) || typeof code !== "string" || !code.trim() || code.length > 4096) {
    throw invalidAttempt();
  }
  const provider = config.provider.toUpperCase();
  let attempt;
  try {
    // Delete only the attempt issued for this browser, provider and operation. A code is exchanged once.
    attempt = await prisma.socialLoginAttempt.delete({ where: {
      stateHash: hash(state),
      browserHash: hash(browserProof),
      provider,
      userId,
      expiresAt: { gt: new Date() },
    } });
  } catch (error) {
    if (error.code === "P2025") throw invalidAttempt();
    throw error;
  }
  const subject = await verifySocialSubject(config, code, attempt);
  return { provider, subject };
}

socialAuthRoute.get("/providers", (_req, res) => res.json({ providers: enabled() }));
socialAuthRoute.get("/links", verifyToken, async (req, res) => {
  const providers = enabled();
  if (!providers.length) return res.json({ providers, linked: [] });
  const links = await prisma.socialIdentity.findMany({ where: { userId: req.user.id }, select: { provider: true } });
  res.json({ providers, linked: links.map(({ provider }) => provider.toLowerCase()) });
});

socialAuthRoute.post("/:provider/start", socialLimiter, async (req, res) => {
  res.json({ url: await begin(req, null) });
});
socialAuthRoute.post("/:provider/link/start", verifyToken, socialLimiter, async (req, res) => {
  res.json({ url: await begin(req, req.user.id) });
});
socialAuthRoute.post("/:provider/finish", socialLimiter, async (req, res) => {
  const identity = await finish(req, null);
  const link = await prisma.socialIdentity.findUnique({
    where: { provider_subject: identity },
    include: { user: { include: authAccountDetails } },
  });
  if (!link) throw new ApiError(403, "Tài khoản này chưa được liên kết. Hãy đăng nhập bằng mật khẩu Quiz-Hub rồi liên kết trong mục Bảo mật.", [], "SOCIAL_NOT_LINKED");
  if (link.user.status !== "ACTIVE" || !link.user.emailVerified) {
    throw new ApiError(403, "Tài khoản Quiz-Hub chưa xác minh hoặc không còn hoạt động.", [], "SOCIAL_ACCOUNT_UNAVAILABLE");
  }
  res.json({ userInfo: await issueLoginSession(link.user, req) });
});
socialAuthRoute.post("/:provider/link/finish", verifyToken, socialLimiter, async (req, res) => {
  const identity = await finish(req, req.user.id);
  try {
    await prisma.socialIdentity.create({ data: { ...identity, userId: req.user.id } });
  } catch (error) {
    if (error.code === "P2002") {
      throw new ApiError(409, "Đã có liên kết cho tài khoản hoặc nhà cung cấp này. Hãy kiểm tra trong mục Bảo mật.", [], "SOCIAL_LINK_EXISTS");
    }
    throw error;
  }
  res.status(204).end();
});
socialAuthRoute.delete("/:provider/link", verifyToken, socialLimiter, async (req, res) => {
  if (!socialProviders.includes(req.params.provider)) throw new ApiError(404, "Phương thức không hợp lệ.");
  const userId = req.user.id;
  await confirmPassword(userId, req.body?.password);
  const provider = req.params.provider.toUpperCase();
  await prisma.$transaction([
    prisma.socialLoginAttempt.deleteMany({ where: { userId, provider } }),
    prisma.socialIdentity.deleteMany({ where: { userId, provider } }),
  ]);
  res.status(204).end();
});
