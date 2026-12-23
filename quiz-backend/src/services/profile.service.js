import { StatusCodes } from "http-status-codes";
import { prisma } from "../config/DB.js";
import { changeAccountPassword } from './accountPassword.service.js';
import ApiError from "../utils/ApiError.js";
import { profileUpdateFields, validateAcademicUpdate } from '../domain/profile.js';

const profileSelect = {
  id: true, email: true, name: true, studentCode: true, avatar: true, role: true, createdAt: true,
  majorId: true, major: { select: { id: true, code: true, name: true } },
  classId: true, academicClass: { select: { id: true, code: true, name: true, cohort: true } },
};

const getMyProfile = async (jwtDecoded) => {
  if (!jwtDecoded?.id) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "Vui lòng đăng nhập để thực hiện chức năng này",
    );
  }

  const userInfo = await prisma.user.findUnique({ where: { id: jwtDecoded.id }, select: profileSelect });

  if (!userInfo) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      "Tài khoản người dùng không tồn tại",
    );
  }

  return userInfo;
};

const updateProfile = async (jwtDecoded, payload, { requireNewClass = false } = {}) => {
  if (!jwtDecoded?.id) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "Vui lòng đăng nhập để thực hiện chức năng này",
    );
  }

  const dataToUpdate = profileUpdateFields(payload);

  if (Object.keys(dataToUpdate).length === 0) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Không có dữ liệu hợp lệ để cập nhật",
    );
  }

  if (dataToUpdate.name !== undefined) {
    if (typeof dataToUpdate.name !== "string" || !dataToUpdate.name.trim()) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Tên không hợp lệ");
    }
    dataToUpdate.name = dataToUpdate.name.trim();
  }

  const where = { id: jwtDecoded.id };
  if (['studentCode', 'majorId', 'classId'].some(key => key in dataToUpdate)) {
    const user = await prisma.user.findUnique({
      where,
      select: {
        role: true, majorId: true, classId: true, studentCode: true,
        academicClass: { select: { majorId: true } },
      },
    });
    if (!user) throw new ApiError(404, "Không tìm thấy tài khoản.");
    if (requireNewClass && user.classId) {
      throw new ApiError(400, "Bạn đã được gán lớp. Việc chuyển lớp do quản trị viên thực hiện.", [], "CLASS_ALREADY_ASSIGNED");
    }
    await validateAcademicUpdate(prisma, user, dataToUpdate);
    // Từ chối ghi đè khi lớp, vai trò hay mã sinh viên vừa được cập nhật ở phiên khác.
    Object.assign(where, { role: user.role, majorId: user.majorId, classId: user.classId, studentCode: user.studentCode });
  }

  try {
    return await prisma.user.update({ where, data: dataToUpdate, select: profileSelect });
  } catch (error) {
    if (error.code === 'P2002') throw new ApiError(409, "Mã sinh viên đã được sử dụng.");
    if (error.code === 'P2025') throw new ApiError(409, "Hồ sơ đã thay đổi. Hãy tải lại trang.");
    throw error;
  }
};

const changePassword = (jwtDecoded, newPassword, currentPassword) =>
  changeAccountPassword(prisma, jwtDecoded?.id, newPassword, currentPassword);

const deleteAccount = async (jwtDecoded) => {
  if (!jwtDecoded?.id) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      "Vui lòng đăng nhập để thực hiện chức năng này",
    );
  }

  if (jwtDecoded.role === "ADMIN") {
    throw new ApiError(StatusCodes.FORBIDDEN, "Cần chuyển quyền quản trị trước khi xóa tài khoản.");
  }

  await prisma.user.delete({
    where: { id: jwtDecoded.id, role: { not: "ADMIN" } },
  });
  return { message: "Xoá tài khoản thành công" };
};


export const profileService = {
  getMyProfile,
  updateProfile,
  changePassword,
  deleteAccount,
};
