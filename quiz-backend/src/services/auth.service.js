import { StatusCodes } from "http-status-codes";
import { prisma } from "../config/DB.js";
import bcrypt from "bcrypt";
import { JwtToken } from "../providers/JwtProviders.js";
import { env } from "../utils/constants.js";
import ApiError from "../utils/ApiError.js";
import { otpService } from "./otp.service.js";
import { sessionService } from "./session.service.js";
import { profileService } from "./profile.service.js";
import { extractClientIp, hashIp, recordSecurityEvent } from "./security.service.js";
import { randomBytes, randomUUID } from 'node:crypto';
import { validateRefreshSession, validateSessionUser } from './sessionValidation.service.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const REGISTRATION_NOTICE_VERSION = "2026-12-22";

const register = async ({
  email,
  password,
  name,
  fullName,
  studentCode,
  majorId,
  classId,
  consent,
  req,
}, googleIdentity = null) => {
  if (
    consent?.version !== REGISTRATION_NOTICE_VERSION ||
    consent.terms !== true ||
    consent.account !== true
  ) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Vui lòng tải lại trang đăng ký và xác nhận điều khoản cùng mục đích tạo tài khoản.",
      [],
      "INVALID_REGISTRATION_CONSENT"
    );
  }

  const suppliedName = fullName || name;
  const resolvedName = typeof suppliedName === "string" ? suppliedName.trim() : "";
  if (!resolvedName || resolvedName.length > 150) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Họ và tên không hợp lệ hoặc bị thiếu!",
      [],
      "INVALID_NAME"
    );
  }

  // 1. Mã sinh viên bắt buộc, lưu dạng chuỗi, không làm mất số 0 ở đầu
  const cleanStudentCode =
    studentCode !== undefined && studentCode !== null
      ? String(studentCode).trim()
      : "";

  if (!cleanStudentCode || cleanStudentCode.length > 40) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Vui lòng nhập mã sinh viên.",
      [],
      "MISSING_STUDENT_CODE"
    );
  }

  // 2. Email kiểm tra định dạng
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Địa chỉ email không đúng định dạng!",
      [],
      "INVALID_EMAIL"
    );
  }

  // 3. Mật khẩu tối thiểu 6 ký tự
  if (!googleIdentity && (!password || typeof password !== "string" || password.length < 6)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Mật khẩu phải có ít nhất 6 ký tự!",
      [],
      "WEAK_PASSWORD"
    );
  }

  // 4. Ngành học là bắt buộc
  if (!majorId || typeof majorId !== "string" || !majorId.trim()) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Vui lòng chọn ngành học.",
      [],
      "MISSING_MAJOR"
    );
  }

  const major = await prisma.major.findUnique({
    where: { id: majorId.trim() },
  });

  if (!major || major.status !== "ACTIVE" || !major.allowRegistration) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Ngành học đã chọn không tồn tại hoặc tạm thời không cho phép đăng ký.",
      [],
      "INVALID_MAJOR"
    );
  }

  // 5. Lớp học là tùy chọn (nếu có phải thuộc ngành đã chọn)
  let validClassId = null;
  if (classId && typeof classId === "string" && classId.trim()) {
    const academicClass = await prisma.academicClass.findUnique({
      where: { id: classId.trim() },
    });

    if (
      !academicClass ||
      academicClass.status !== "ACTIVE" ||
      !academicClass.allowRegistration
    ) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        "Lớp học không tồn tại hoặc đã ngừng hoạt động.",
        [],
        "INVALID_CLASS"
      );
    }

    if (academicClass.majorId !== major.id) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        "Lớp học không thuộc ngành đã chọn.",
        [],
        "CLASS_NOT_IN_MAJOR"
      );
    }

    validClassId = academicClass.id;
  }

  const cleanEmail = email.trim().toLowerCase();

  // 6. Kiểm tra trùng mã sinh viên
  const existingByStudentCode = await prisma.user.findFirst({
    where: { studentCode: cleanStudentCode },
  });

  // Kiểm tra tài khoản đã tồn tại qua email
  const existingUser = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (existingByStudentCode) {
    if (
      !existingUser ||
      existingByStudentCode.id !== existingUser.id ||
      existingByStudentCode.emailVerified
    ) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Mã sinh viên "${cleanStudentCode}" đã được đăng ký trên hệ thống. Vui lòng kiểm tra lại mã sinh viên hoặc đăng nhập!`,
        [],
        "STUDENT_CODE_EXISTS"
      );
    }
  }

  if (googleIdentity && existingUser) {
    throw new ApiError(409, "Email Google này đã có tài khoản Quiz-Hub. Hãy đăng nhập rồi liên kết Google trong mục Bảo mật.", [], "EMAIL_ALREADY_REGISTERED");
  }
  // A generated password satisfies older clients' data model and cannot be used to sign in.
  const hashPassword = await bcrypt.hash(googleIdentity ? randomBytes(32).toString("base64url") : password, 10);
  // Ghi cùng giao dịch với tài khoản để lỗi lưu xác nhận không bị bỏ qua như log thông thường.
  const securityEvents = {
    create: {
      eventType: "REGISTER",
      ipAddress: "[REDACTED]",
      ipHash: hashIp(extractClientIp(req)),
      endpoint: googleIdentity ? "/auth/social/google/signup/complete" : "/auth/register",
      httpMethod: "POST",
      details: {
        purpose: "STUDENT_ACCOUNT",
        consent: { version: REGISTRATION_NOTICE_VERSION, terms: true, account: true },
      },
    },
  };
  let targetUser;

  if (existingUser) {
    if (existingUser.emailVerified || existingUser.status !== "ACTIVE" ||
        !["USER", "STUDENT"].includes(existingUser.role)) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "Không thể đăng ký lại tài khoản này. Hãy đăng nhập hoặc gửi yêu cầu hỗ trợ.",
        [],
        "EMAIL_ALREADY_REGISTERED"
      );
    }

    // A Google signup awaiting OTP already has a sign-in identity and cannot be reclaimed by password registration.
    const updatedUser = await prisma.user.update({
      where: { id: existingUser.id, role: existingUser.role, status: "ACTIVE", emailVerified: false, socialIdentities: { none: {} } },
      data: {
        name: resolvedName,
        studentCode: cleanStudentCode,
        majorId: major.id,
        classId: validClassId,
        password: hashPassword,
        role: "STUDENT",
        securityEvents,
      },
    }).catch((error) => {
      if (error?.code === "P2025") {
        throw new ApiError(StatusCodes.CONFLICT, "Trạng thái tài khoản vừa thay đổi. Hãy đăng nhập hoặc gửi yêu cầu hỗ trợ.");
      }
      throw error;
    });
    targetUser = updatedUser;
  } else {
    targetUser = await prisma.user.create({
      data: {
        email: cleanEmail,
        password: hashPassword,
        name: resolvedName,
        studentCode: cleanStudentCode,
        majorId: major.id,
        classId: validClassId,
        avatar: "",
        role: "STUDENT",
        emailVerified: googleIdentity?.googleHostsEmail === true,
        ...(googleIdentity && { socialIdentities: { create: { provider: "GOOGLE", subject: googleIdentity.subject } } }),
        securityEvents,
      },
      ...(googleIdentity && { include: authAccountDetails }),
    }).catch(error => {
      if (googleIdentity && error?.code === "P2002") {
        throw new ApiError(409, "Email, tài khoản Google hoặc mã sinh viên đã được sử dụng. Hãy đăng nhập hoặc liên hệ hỗ trợ.", [], "REGISTRATION_ALREADY_EXISTS");
      }
      throw error;
    });
  }

  if (googleIdentity && targetUser.emailVerified) {
    return { userInfo: await issueLoginSession(targetUser, req) };
  }

  // Tạo và gửi OTP 6 số qua email
  await otpService.createVerificationOtp(targetUser.id, cleanEmail, resolvedName);

  recordSecurityEvent({
    req,
    userId: targetUser.id,
    userEmail: cleanEmail,
    eventType: "OTP_SENT",
  });

  return {
    message: "Mã xác minh OTP đã được gửi đến email của bạn.",
    email: cleanEmail,
  };
};

const verifyEmail = async ({ email, otp, req }) => {
  try {
    const res = await otpService.verifyOtp(email, otp);
    recordSecurityEvent({
      req,
      userEmail: email,
      eventType: "OTP_VERIFIED",
    });
    return res;
  } catch (err) {
    recordSecurityEvent({
      req,
      userEmail: email,
      eventType: "OTP_FAILED",
      riskLevel: "MEDIUM",
      riskScore: 35,
      httpStatus: 400,
    });
    throw err;
  }
};

const resendOtp = async ({ email, req }) => {
  const res = await otpService.resendOtp(email);
  recordSecurityEvent({
    req,
    userEmail: email,
    eventType: "OTP_SENT",
  });
  return res;
};

export const authAccountDetails = {
  major: { select: { id: true, code: true, name: true } },
  academicClass: { select: { id: true, code: true, name: true, cohort: true } },
};

const login = async ({ email, password, req }) => {
  if (!email || typeof email !== "string" || !email.trim()) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Email không hợp lệ hoặc bị thiếu!",
      [],
      "INVALID_EMAIL"
    );
  }
  if (!password) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Mật khẩu không được để trống!",
      [],
      "MISSING_PASSWORD"
    );
  }

  const cleanEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: cleanEmail },
    include: authAccountDetails,
  });

  if (!user) {
    recordSecurityEvent({
      req,
      userEmail: cleanEmail,
      eventType: "LOGIN_FAILED",
      riskLevel: "MEDIUM",
      riskScore: 40,
      httpStatus: 401,
      details: { reason: "User not found" },
    });

    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "Tài khoản hoặc mật khẩu không chính xác!",
      [],
      "INVALID_CREDENTIALS"
    );
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    recordSecurityEvent({
      req,
      userId: user.id,
      userEmail: cleanEmail,
      eventType: "LOGIN_FAILED",
      riskLevel: "MEDIUM",
      riskScore: 45,
      httpStatus: 401,
      details: { reason: "Incorrect password" },
    });

    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "Tài khoản hoặc mật khẩu không chính xác!",
      [],
      "INVALID_CREDENTIALS"
    );
  }

  return issueLoginSession(user, req);
};

export async function issueLoginSession(user, req) {
  const cleanEmail = user.email;
  // Kiểm tra tài khoản bị khóa
  if (user.status === "BLOCKED" || user.status === "INACTIVE") {
    recordSecurityEvent({
      req,
      userId: user.id,
      userEmail: cleanEmail,
      eventType: "ACCESS_DENIED",
      riskLevel: "HIGH",
      riskScore: 75,
      httpStatus: 403,
      details: { reason: `Account status is ${user.status}` },
    });

    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động. Vui lòng liên hệ ban quản trị!",
      [],
      "ACCOUNT_BLOCKED"
    );
  }

  // BẮT BUỘC: Kiểm tra trạng thái xác minh email
  if (!user.emailVerified) {
    recordSecurityEvent({
      req,
      userId: user.id,
      userEmail: cleanEmail,
      eventType: "LOGIN_FAILED",
      riskLevel: "LOW",
      riskScore: 20,
      httpStatus: 403,
      details: { reason: "Email not verified" },
    });

    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Email của bạn chưa được xác minh. Vui lòng nhập mã OTP để kích hoạt tài khoản!",
      [{ email: user.email }],
      "EMAIL_NOT_VERIFIED"
    );
  }

  // Chuẩn hóa role cho token payload: USER -> STUDENT nếu còn sót
  const normalizedRole = user.role === "USER" ? "STUDENT" : user.role;

  const tokenPayload = {
    sessionId: randomUUID(),
    id: user.id,
    email: user.email,
    name: user.name,
    studentCode: user.studentCode || "",
    role: normalizedRole,
    avatar: user.avatar || "",
    majorId: user.majorId || null,
    classId: user.classId || null,
  };

  const accessToken = await JwtToken.generateAccessToken(
    tokenPayload,
    env.SECRETKEY_ACCESSTOKEN,
    env.ACCESS_TOKEN_LIFE || "2h",
  );
  const refreshToken = await JwtToken.generateAccessToken(
    tokenPayload,
    env.SECRETKEY_REFRESHTOKEN,
    env.REFRESH_TOKEN_LIFE || "14d",
  );

  // Tạo bản ghi UserSession
  await sessionService.createSession({
    sessionId: tokenPayload.sessionId,
    userId: user.id,
    refreshToken,
    req,
  });

  // Ghi nhận sự kiện Đăng nhập thành công
  recordSecurityEvent({
    req,
    userId: user.id,
    userEmail: cleanEmail,
    eventType: "LOGIN_SUCCESS",
    riskLevel: "LOW",
    riskScore: 0,
    httpStatus: 200,
  });

  const userInfo = {
    id: user.id,
    email: user.email,
    name: user.name,
    studentCode: user.studentCode,
    role: normalizedRole,
    avatar: user.avatar || "",
    status: user.status,
    majorId: user.majorId,
    classId: user.classId,
    major: user.major,
    academicClass: user.academicClass,
    accessToken,
    refreshToken,
  };

  return userInfo;
}

const logout = async ({ refreshToken, userId, req }) => {
  if (refreshToken) {
    await sessionService.revokeCurrentSession(refreshToken);
  }
  if (userId) {
    recordSecurityEvent({
      req,
      userId,
      eventType: "LOGOUT",
    });
  }
  return { message: "Đăng xuất thành công" };
};

const getUserSessions = async (userId, currentRefreshToken) => {
  return await sessionService.getUserSessions(userId, currentRefreshToken);
};

const revokeSession = async (userId, sessionId, req) => {
  const res = await sessionService.revokeSession(userId, sessionId);
  recordSecurityEvent({
    req,
    userId,
    eventType: "SESSION_REVOKED",
    details: { sessionId },
  });
  return res;
};

const revokeOtherSessions = async (userId, currentRefreshToken, req) => {
  const res = await sessionService.revokeOtherSessions(userId, currentRefreshToken);
  recordSecurityEvent({
    req,
    userId,
    eventType: "SESSION_REVOKED",
    details: { allOthers: true },
  });
  return res;
};

const refreshToken = async (token) => {
  if (!token) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "Vui lòng cung cấp RefreshToken",
      [],
      "MISSING_TOKEN"
    );
  }
  try {
    const userInfo = await JwtToken.verifyToken(
      token,
      env.SECRETKEY_REFRESHTOKEN
    );
    if (!userInfo) {
      throw new ApiError(
        StatusCodes.UNAUTHORIZED,
        "RefreshToken hết hạn hoặc không hợp lệ",
        [],
        "INVALID_TOKEN"
      );
    }

    const session = await validateRefreshSession(prisma, token, userInfo);
    const actor = await validateSessionUser(prisma, { ...userInfo, sessionId: session.id });

    const tokenPayload = {
      sessionId: session.id,
      id: userInfo.id,
      email: userInfo.email,
      name: userInfo.name,
      studentCode: actor.studentCode || "",
      role: actor.role,
      avatar: userInfo.avatar || "",
      majorId: actor.majorId,
      classId: actor.classId,
    };

    const accessToken = await JwtToken.generateAccessToken(
      tokenPayload,
      env.SECRETKEY_ACCESSTOKEN,
      env.ACCESS_TOKEN_LIFE || "2h",
    );
    return accessToken;
  } catch (error) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "RefreshToken hết hạn hoặc không hợp lệ, vui lòng đăng nhập lại",
      [],
      "INVALID_TOKEN"
    );
  }
};

const getProfile = async (jwtDecoded) => {
  if (!jwtDecoded?.id) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "Vui lòng đăng nhập để thực hiện chức năng này",
      [],
      "UNAUTHORIZED"
    );
  }
  const user = await prisma.user.findUnique({
    where: { id: jwtDecoded.id },
    select: {
      id: true,
      email: true,
      name: true,
      studentCode: true,
      avatar: true,
      role: true,
      status: true,
      majorId: true,
      classId: true,
      emailVerified: true,
      createdAt: true,
      major: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
      academicClass: {
        select: {
          id: true,
          code: true,
          name: true,
          cohort: true,
        },
      },
    },
  });
  if (!user) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      "Tài khoản người dùng không tồn tại",
      [],
      "USER_NOT_FOUND"
    );
  }

  return {
    ...user,
    role: user.role === "USER" ? "STUDENT" : user.role,
  };
};

/**
 * Sinh viên tự bổ sung lớp vào hồ sơ khi classId đang trống
 */
const updateStudentClass = async (userId, classId) => {
  if (!classId) throw new ApiError(400, "Vui lòng chọn lớp học muốn bổ sung!", [], "MISSING_CLASS_ID");
  const profile = await profileService.updateProfile({ id: userId }, { classId }, { requireNewClass: true });
  const { id, name, studentCode, majorId, academicClass } = profile;
  return { id, name, studentCode, majorId, classId: profile.classId, academicClass };
};

export const authServices = {
  register,
  verifyEmail,
  resendOtp,
  login,
  logout,
  refreshToken,
  getProfile,
  updateStudentClass,
  getUserSessions,
  revokeSession,
  revokeOtherSessions,
};
