import { privateApi, publicApi } from "../../utils/axiosInstance";
import type { User } from "../../types/auth.interface";
import type { RegisterPayload } from "./Auth.api";
import { roomReturnPath } from "../../features/activities/roomSharing";

export type SocialProvider = "google" | "facebook";
export const socialNames: Record<SocialProvider, string> = { google: "Google", facebook: "Facebook" };
type SocialFlow = { provider: SocialProvider; intent: "login" | "link" | "signup"; browserProof: string; returnPath?: string | null };
type StartOptions = { intent: "login"; returnPath: string | null } | { intent: "link"; password: string } | { intent: "signup" };
type SocialLinkState = { providers: SocialProvider[]; linked: SocialProvider[] };
type SocialLogin = User & { accessToken: string; refreshToken: string };
type SocialLoginResult = { userInfo: SocialLogin } | { email: string; requiresVerification: true };
type SignupProof = { email: string; registrationToken: string; browserProof: string; expiresAt: number };
const flowKey = "inno-social-flow";
const signupKey = "inno-google-signup";

export function getGoogleSignup(): SignupProof | null {
  const raw = sessionStorage.getItem(signupKey);
  if (raw) {
    try {
      const signup: SignupProof = JSON.parse(raw);
      if (signup.expiresAt > Date.now() && signup.email && signup.registrationToken && signup.browserProof) return signup;
    } catch {
      // A stale tab can start from the Google button again.
    }
    sessionStorage.removeItem(signupKey);
  }
  return null;
}

export function clearGoogleSignup() {
  sessionStorage.removeItem(signupKey);
}

export function readSocialSession({ accessToken, refreshToken, ...user }: SocialLogin) {
  if (!user.id || !accessToken || !refreshToken) throw new Error("Không tạo được phiên đăng nhập Quiz-Hub.");
  return { user, accessToken, refreshToken };
}

export const socialAuthApi = {
  async providers(signal: AbortSignal) {
    const { data } = await publicApi.get<{ providers: SocialProvider[] }>("/auth/social/providers", { signal });
    return data.providers;
  },
  async links(signal?: AbortSignal) {
    const { data } = await privateApi.get<SocialLinkState>("/auth/social/links", { signal });
    return data;
  },
  async start(provider: SocialProvider, options: StartOptions) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const browserProof = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const path = "/auth/social/" + provider;
    const { data } = options.intent === "link"
      ? await privateApi.post<{ url: string }>(path + "/link/start", { browserProof, password: options.password })
      : await publicApi.post<{ url: string }>(path + (options.intent === "signup" ? "/signup/start" : "/start"), { browserProof });
    const url = new URL(data.url);
    const expectedHost = provider === "google" ? "accounts.google.com" : "www.facebook.com";
    if (url.origin !== "https://" + expectedHost) throw new Error("Địa chỉ nhà cung cấp không hợp lệ.");
    const flow: SocialFlow = {
      provider,
      intent: options.intent,
      browserProof,
      returnPath: options.intent === "login" ? options.returnPath : null,
    };
    sessionStorage.setItem(flowKey, JSON.stringify(flow));
    if (options.intent === "signup") clearGoogleSignup();
    window.location.assign(url.href);
  },
  async signup(profile: Omit<RegisterPayload, "email" | "password">, proof: SignupProof) {
    const { data } = await publicApi.post<{ userInfo: SocialLogin } | { email: string; message: string }>(
      "/auth/social/google/signup/complete", { ...profile, registrationToken: proof.registrationToken, browserProof: proof.browserProof },
    );
    return data;
  },
  async unlink(provider: SocialProvider, password: string) {
    await privateApi.delete("/auth/social/" + provider + "/link", { data: { password } });
  },
};

export async function completeSocialFlow(provider: string | undefined, search: string) {
  const raw = sessionStorage.getItem(flowKey);
  const params = new URLSearchParams(search);
  // Drop the one-time code from the address bar before any subsequent navigation.
  window.history.replaceState(window.history.state, "", window.location.pathname);
  if (!raw) throw new Error("Không tìm thấy yêu cầu đăng nhập trong tab này. Hãy bắt đầu lại.");
  const flow: SocialFlow = JSON.parse(raw);
  if (flow.provider !== provider || (provider !== "google" && provider !== "facebook")) {
    throw new Error("Yêu cầu đăng nhập không khớp với nhà cung cấp.");
  }
  sessionStorage.removeItem(flowKey);
  if (params.has("error")) throw new Error("Bạn đã hủy hoặc nhà cung cấp từ chối yêu cầu.");
  const state = params.get("state");
  const code = params.get("code");
  if (!state || !code) throw new Error("Thiếu mã xác thực. Hãy bắt đầu lại.");
  const payload = { state, code, browserProof: flow.browserProof };
  const root = "/auth/social/" + provider;
  if (flow.intent === "link") {
    await privateApi.post(root + "/link/finish", payload);
    return { mode: "link" } as const;
  }
  if (flow.intent === "signup") {
    const { data } = await publicApi.post<Pick<SignupProof, "email" | "registrationToken">>(root + "/signup/verify", payload);
    sessionStorage.setItem(signupKey, JSON.stringify({ ...data, browserProof: flow.browserProof, expiresAt: Date.now() + 600_000 }));
    return { mode: "signup" } as const;
  }
  const { data } = await publicApi.post<SocialLoginResult>(root + "/finish", payload);
  if ("requiresVerification" in data) return { mode: "verify-email", email: data.email } as const;
  const returnPath = roomReturnPath(new URLSearchParams({ redirect: flow.returnPath ?? "" }).toString());
  return { mode: "login", ...readSocialSession(data.userInfo), returnPath } as const;
}

export function socialErrorCode(error: unknown) {
  return (error as { response?: { data?: { code?: string } } })?.response?.data?.code;
}

export function socialErrorMessage(error: unknown) {
  const failure = error as { response?: { data?: { message?: string } } };
  return failure?.response?.data?.message
    ?? (error instanceof Error ? error.message : "Không thể xác thực lúc này. Vui lòng thử lại.");
}
