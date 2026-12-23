import ApiError from "../utils/ApiError.js";

export function validateActivity(input) {
  if (
    typeof input?.title !== "string" ||
    !input.title.trim() ||
    input.title.trim().length > 200
  )
    throw new ApiError(400, "Tên hoạt động phải từ 1 đến 200 ký tự");
  if (typeof input.quizId !== "string" || !input.quizId)
    throw new ApiError(400, "Vui lòng chọn đề thi");
  if (!["TEST", "ASSIGNMENT", "MOCK_EXAM"].includes(input.mode))
    throw new ApiError(400, "Hình thức hoạt động không hợp lệ");
  const maxAttempts = Number(input.maxAttempts ?? 1);
  if (
    !Number.isSafeInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 100
  )
    throw new ApiError(400, "Số lần làm phải từ 1 đến 100");
  const duration =
    input.duration === null ||
    input.duration === undefined ||
    input.duration === ""
      ? null
      : Number(input.duration);
  if (
    duration !== null &&
    (!Number.isSafeInteger(duration) || duration < 10 || duration > 86400)
  )
    throw new ApiError(400, "Thời gian làm bài phải từ 10 giây đến 24 giờ");
  const date = (key) => {
    if (!input[key]) return null;
    const value = new Date(input[key]);
    if (!Number.isFinite(value.getTime()))
      throw new ApiError(400, "Ngày giờ không hợp lệ");
    return value;
  };
  const startAt = date("startAt"),
    dueAt = date("dueAt"),
    showAnswersAt = date("showAnswersAt");
  if (startAt && dueAt && dueAt <= startAt)
    throw new ApiError(400, "Hạn nộp phải sau thời gian mở");
  for(const key of ['classId','academicClassId']) {
    if(input[key]!==undefined&&input[key]!==null&&(typeof input[key]!=='string'||input[key].length>100)) throw new ApiError(400,'Lớp học không hợp lệ');
  }
  if(input.classId&&input.academicClassId) throw new ApiError(400,'Chỉ chọn một lớp hành chính hoặc lớp học tập');
  return {
    title: input.title.trim(),
    description:
      typeof input.description === "string"
        ? input.description.trim().slice(0, 4000)
        : null,
    quizId: input.quizId,
    mode: input.mode,
    maxAttempts,
    duration,
    startAt,
    dueAt,
    showAnswersAt,
    showAnswers: input.showAnswers === true,
    classId: input.classId || null,
    academicClassId: input.academicClassId || null,
  };
}
export function canManageActivity(activity, user) {
  return user.role === 'ADMIN' || (user.role === 'TEACHER' && activity.teacherId === user.id);
}

export function assertActivityMembership(activity,user) {
  if (canManageActivity(activity, user)) return;
  if((activity.academicClassId&&activity.academicClassId!==user.classId)||(activity.classId&&!activity.studyClass?.members?.length)) throw new ApiError(403,'Bạn chưa tham gia lớp của hoạt động này');
}
export function assertActivityOpen(activity, now = new Date()) {
  if (activity.status !== "OPEN")
    throw new ApiError(400, "Hoạt động chưa mở hoặc đã đóng");
  if (activity.startAt && new Date(activity.startAt) > now)
    throw new ApiError(400, "Chưa đến thời gian mở hoạt động");
  if (activity.dueAt && new Date(activity.dueAt) < now)
    throw new ApiError(400, "Hoạt động đã quá hạn nộp");
}
export function activityResultVisible(activity, now = new Date()) {
  return (
    activity.showAnswers === true &&
    (!activity.showAnswersAt || new Date(activity.showAnswersAt) <= now)
  );
}
