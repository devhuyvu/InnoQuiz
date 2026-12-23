import { publicApi, privateApi } from "../../utils/axiosInstance";
import { getProfile } from "./User.api";
import type { NOTICE_VERSION } from "../../features/community/pages/legal-notice";

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  studentCode: string;
  majorId: string;
  classId?: string | null;
  consent: {
    version: typeof NOTICE_VERSION;
    terms: boolean;
    account: boolean;
  };
}

export interface VerifyEmailPayload {
  email: string;
  otp: string;
}

export const authApi = {
  async forgotPassword(email: string) {
    const { data } = await publicApi.post<{ message: string }>("/auth/forgot-password", { email });
    return data;
  },

  async resetPassword(token: string, password: string) {
    const { data } = await publicApi.post<{ message: string }>("/auth/reset-password", { token, password });
    return data;
  },
  async login(email: string, password: string) {
    const { data } = await publicApi.post("/auth/login", {
      email,
      password,
    });
    return data;
  },

  async register(payload: RegisterPayload) {
    const { data } = await publicApi.post("/auth/register", payload);
    return data;
  },

  async verifyEmail(email: string, otp: string) {
    const { data } = await publicApi.post("/auth/verify-email", {
      email,
      otp,
    });
    return data;
  },

  async resendOtp(email: string) {
    const { data } = await publicApi.post("/auth/resend-otp", {
      email,
    });
    return data;
  },

  async updateMyClass(classId: string) {
    const { data } = await privateApi.patch("/auth/academic-class", {
      classId,
    });
    return data;
  },

  async refreshToken(refreshToken: string) {
    const { data } = await publicApi.post<{
      accessToken: string;
      refreshToken?: string;
    }>("/auth/refresh_token", {
      refreshToken,
    });
    return data;
  },

  getProfile,
};
