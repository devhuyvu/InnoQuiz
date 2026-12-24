import { createPublicKey } from "node:crypto";
import jwt from "jsonwebtoken";
import ApiError from "../utils/ApiError.js";

const google = {
  authorize: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  keys: "https://www.googleapis.com/oauth2/v3/certs",
};

export const socialProviders = ["google", "facebook"];

export function getSocialConfig(provider, env = process.env) {
  if (!socialProviders.includes(provider)) return null;
  const googleLogin = provider === "google";
  const clientId = (googleLogin ? env.GOOGLE_CLIENT_ID : env.FACEBOOK_APP_ID)?.trim();
  const secret = (googleLogin ? env.GOOGLE_CLIENT_SECRET : env.FACEBOOK_APP_SECRET)?.trim();
  const redirect = (googleLogin ? env.GOOGLE_REDIRECT_URI : env.FACEBOOK_REDIRECT_URI)?.trim();
  const graphVersion = env.FACEBOOK_GRAPH_VERSION?.trim();
  if (!clientId || !secret || !redirect || (!googleLogin && !/^v[1-9]\d*\.\d+$/.test(graphVersion ?? ""))) return null;

  let url;
  try {
    url = new URL(redirect);
  } catch {
    return null;
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const development = ["development", "test"].includes(env.BUILD_MODE);
  const secure = url.protocol === "https:" || (development && loopback && url.protocol === "http:");
  if (!secure || url.username || url.password || url.search || url.hash
      || url.pathname !== "/auth/social/" + provider + "/callback") return null;
  return { provider, clientId, secret, redirect, origin: url.origin, graphVersion };
}

export function socialAuthorizationUrl(config, state, proof, registration = false) {
  const { provider, clientId, redirect, graphVersion } = config;
  const authorize = provider === "google" ? google.authorize : "https://www.facebook.com/" + graphVersion + "/dialog/oauth";
  const url = new URL(authorize);
  const params = { client_id: clientId, redirect_uri: redirect, response_type: "code", state };
  if (provider === "google") {
    Object.assign(params, { scope: registration ? "openid email" : "openid", nonce: proof.nonce, code_challenge: proof.challenge, code_challenge_method: "S256", prompt: "select_account" });
  } else {
    params.scope = "public_profile";
  }
  url.search = new URLSearchParams(params).toString();
  return url.toString();
}

const providerError = () => new ApiError(502, "Nhà cung cấp chưa xác nhận được đăng nhập. Vui lòng thử lại.", [], "SOCIAL_PROVIDER_ERROR");

async function providerJson(url, options) {
  try {
    const response = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw providerError();
    return await response.json();
  } catch {
    throw providerError();
  }
}

async function googleIdentity(config, code, attempt) {
  const token = await providerJson(google.token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: config.clientId, client_secret: config.secret,
      redirect_uri: config.redirect, grant_type: "authorization_code", code_verifier: attempt.verifier,
    }),
  });
  const idToken = token?.id_token;
  const header = typeof idToken === "string" && jwt.decode(idToken, { complete: true })?.header;
  if (!header?.kid || header.alg !== "RS256") throw providerError();

  const jwks = await providerJson(google.keys);
  const key = Array.isArray(jwks?.keys) && jwks.keys.find(item => item.kid === header.kid && item.kty === "RSA");
  if (!key) throw providerError();
  let claim;
  try {
    claim = jwt.verify(idToken, createPublicKey({ key, format: "jwk" }), {
      algorithms: ["RS256"], audience: config.clientId, issuer: ["https://accounts.google.com", "accounts.google.com"],
    });
  } catch {
    throw providerError();
  }
  if (!claim || typeof claim !== "object" || typeof claim.exp !== "number"
      || claim.nonce !== attempt.nonce
      || (claim.azp !== undefined && claim.azp !== config.clientId)
      || (Array.isArray(claim.aud) && claim.aud.length > 1 && claim.azp !== config.clientId)) throw providerError();
  const email = typeof claim.email === "string" && claim.email.length <= 254 ? claim.email.trim().toLowerCase() : null;
  const domain = email?.split("@")[1];
  const emailVerified = claim.email_verified === true;
  return {
    subject: claim.sub,
    email,
    emailVerified,
    googleHostsEmail: emailVerified && (domain === "gmail.com" ||
      (typeof claim.hd === "string" && claim.hd.toLowerCase() === domain)),
  };
}

async function facebookSubject(config, code) {
  const graph = "https://graph.facebook.com/" + config.graphVersion;
  const exchange = new URL(graph + "/oauth/access_token");
  exchange.search = new URLSearchParams({
    client_id: config.clientId, client_secret: config.secret, redirect_uri: config.redirect, code,
  }).toString();
  const token = await providerJson(exchange);
  if (typeof token?.access_token !== "string" || !token.access_token) throw providerError();
  const debug = new URL(graph + "/debug_token");
  debug.searchParams.set("input_token", token.access_token);
  const result = await providerJson(debug, { headers: { Authorization: "Bearer " + config.clientId + "|" + config.secret } });
  const data = result?.data;
  if (data?.is_valid !== true || data.type !== "USER" || data.app_id !== config.clientId
      || !/^\d{1,255}$/.test(data.user_id ?? "") || typeof data.user_id !== "string") throw providerError();
  return data.user_id;
}

export async function verifySocialIdentity(config, code, attempt) {
  const identity = config.provider === "google"
    ? await googleIdentity(config, code, attempt)
    : { subject: await facebookSubject(config, code) };
  if (typeof identity.subject !== "string" || !identity.subject || identity.subject.length > 255) throw providerError();
  return identity;
}
