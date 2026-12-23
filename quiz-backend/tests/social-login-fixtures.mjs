import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

const googleClient = "quizhub-google-test.invalid";
const facebookClient = "123456789012345";
const googleSecret = "synthetic-google-secret";
const facebookSecret = "synthetic-facebook-secret";
const graph = "https://graph.facebook.com/v27.0";
const keyId = "quizhub-test-signing-key";

export function configureSocialTest(enabled, webOrigin) {
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: enabled ? googleClient : "",
    GOOGLE_CLIENT_SECRET: enabled ? googleSecret : "",
    GOOGLE_REDIRECT_URI: enabled ? webOrigin + "/auth/social/google/callback" : "",
    FACEBOOK_APP_ID: enabled ? facebookClient : "",
    FACEBOOK_APP_SECRET: enabled ? facebookSecret : "",
    FACEBOOK_REDIRECT_URI: enabled ? webOrigin + "/auth/social/facebook/callback" : "",
    FACEBOOK_GRAPH_VERSION: enabled ? "v27.0" : "",
  });
  if (!enabled) return () => {};

  const realFetch = globalThis.fetch;
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...pair.publicKey.export({ format: "jwk" }), kid: keyId };
  globalThis.fetch = async (input, init) => {
    const url = new URL(input.toString());
    if (url.href === "https://oauth2.googleapis.com/token") {
      const body = init.body;
      const [, nonce, challenge, audience = googleClient] = body.get("code").split(".");
      assert.equal(body.get("client_id"), googleClient);
      assert.equal(body.get("client_secret"), googleSecret);
      assert.equal(body.get("redirect_uri"), process.env.GOOGLE_REDIRECT_URI);
      assert.ok(nonce);
      assert.equal(createHash("sha256").update(body.get("code_verifier")).digest("base64url"), challenge);
      const id_token = jwt.sign({ nonce }, pair.privateKey, {
        keyid: keyId, algorithm: "RS256", issuer: "https://accounts.google.com", audience,
        subject: "synthetic-google-subject", expiresIn: 300,
      });
      return Response.json({ id_token });
    }
    if (url.href === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [jwk] });
    if (url.origin + url.pathname === graph + "/oauth/access_token") {
      assert.equal(url.searchParams.get("client_id"), facebookClient);
      assert.equal(url.searchParams.get("client_secret"), facebookSecret);
      assert.equal(url.searchParams.get("redirect_uri"), process.env.FACEBOOK_REDIRECT_URI);
      return Response.json({ access_token: "synthetic-" + url.searchParams.get("code") });
    }
    if (url.origin + url.pathname === graph + "/debug_token") {
      assert.equal(init.headers.Authorization, "Bearer " + facebookClient + "|" + facebookSecret);
      const token = url.searchParams.get("input_token");
      return Response.json({ data: {
        app_id: token === "synthetic-wrong-app" ? "different-test-app" : facebookClient,
        user_id: "987654321098765", type: "USER", is_valid: true,
      } });
    }
    assert.ok(["127.0.0.1", "localhost"].includes(url.hostname), "Tests must not contact external providers");
    return realFetch(input, init);
  };
  return () => { globalThis.fetch = realFetch; };
}

export async function verifySocialHttp({ request, password, student, db, tokens }) {
  const base = "/auth/social/";
  const env = await request(base + "providers");
  assert.deepEqual(env.providers, ["google", "facebook"]);
  const count = await db.user.count();
  for (const provider of env.providers) {
    const endpoint = base + provider;
    async function start(role) {
      const browserProof = randomBytes(32).toString("base64url");
      const { url } = await request(endpoint + (role ? "/link/start" : "/start"), {
        role, method: "POST", body: { browserProof, ...(role ? { password } : {}) },
      });
      const params = new URL(url).searchParams;
      assert.equal(params.get("response_type"), "code");
      const code = provider === "google" ? "google." + params.get("nonce") + "." + params.get("code_challenge") : "facebook-test-code";
      return { browserProof, state: params.get("state"), code };
    }

    const unlinked = await request(endpoint + "/finish", { method: "POST", body: await start(), status: 403 });
    assert.equal(unlinked.code, "SOCIAL_NOT_LINKED");
    const failed = await start();
    failed.code = provider === "google" ? failed.code + ".incorrect-test-audience" : "wrong-app";
    assert.equal((await request(endpoint + "/finish", { method: "POST", body: failed, status: 502 })).code, "SOCIAL_PROVIDER_ERROR");
    const link = await start("STUDENT");
    assert.equal((await request(endpoint + "/link/finish", { role: "TEACHER", method: "POST", body: link, status: 400 })).code, "SOCIAL_ATTEMPT_INVALID");
    const invalidProof = { ...link, browserProof: randomBytes(32).toString("base64url") };
    await request(endpoint + "/link/finish", { role: "STUDENT", method: "POST", body: invalidProof, status: 400 });
    await request(endpoint + "/link/finish", { role: "STUDENT", method: "POST", body: link, status: 204 });
    await request(endpoint + "/link/finish", { role: "STUDENT", method: "POST", body: link, status: 400 });

    const login = await request(endpoint + "/finish", { method: "POST", body: await start() });
    assert.equal(login.userInfo.id, student.id);
    assert.equal(login.userInfo.role, student.role);
    assert.ok(login.userInfo.refreshToken);
    tokens.SOCIAL = login.userInfo.accessToken;
    const profile = await request("/auth/me", { role: "SOCIAL" });
    assert.equal(profile.id, student.id);
    const refreshed = await request("/auth/refresh_token", { method: "POST", body: { refreshToken: login.userInfo.refreshToken } });
    assert.ok(refreshed.accessToken);
    await request(endpoint + "/link", { role: "STUDENT", method: "DELETE", body: { password: "wrong-qa-password" }, status: 403 });
    await request(endpoint + "/link", { role: "STUDENT", method: "DELETE", body: { password }, status: 204 });
    assert.equal((await request(endpoint + "/finish", { method: "POST", body: await start(), status: 403 })).code, "SOCIAL_NOT_LINKED");
  }
  assert.equal(await db.user.count(), count);
  assert.deepEqual((await request(base + "links", { role: "STUDENT" })).linked, []);
}
