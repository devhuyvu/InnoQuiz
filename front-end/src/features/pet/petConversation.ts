import type { OwnedPet } from "./pet.types";

type Topic =
  | "progress"
  | "plan"
  | "review"
  | "practice"
  | "mock"
  | "flashcards"
  | "create"
  | "home"
  | "encourage"
  | "hello";
export interface PetReply {
  text: string;
  topic?: Topic;
  action?: { label: string; to: string };
}

export const petPrompts = [
  "Tiến độ của mình",
  "Lên lịch ôn 15 phút",
  "Ôn lại câu sai",
];

const topicRules: [Topic, RegExp][] = [
  [
    "progress",
    /\b(xp|tien do|len cap|cap do|truong thanh|may cau nua|bao nhieu cau)\b/u,
  ],
  ["review", /\b(cau sai|loi sai|sai nhieu|on lai)\b/u],
  ["encourage", /\b(ap luc|met|nan|chan qua|lo lang|buon|kho qua|bo cuoc)\b/u],
  [
    "plan",
    /\b(ke hoach|lich on|lich hoc|phut|bat dau tu dau|hoc gi hom nay|hom nay hoc gi)\b/u,
  ],
  ["flashcards", /\b(flashcards?|the nho|tu vung)\b/u],
  ["mock", /\b(thi thu|lam de thi|kiem tra thu)\b/u],
  ["create", /\b(tao de|nhap de|pdf|soan de)\b/u],
  ["home", /\b(doi pet|chon pet|nha pet|nuoi pet|bang xep hang)\b/u],
  ["practice", /\b(luyen tap|on tap|tim de|on thi)\b/u],
  [
    "hello",
    /^(chao|xin chao|hi|hello|hey)( ban| pet| cau)?$|\b(ban la ai|cau la ai)\b/u,
  ],
];

export function replyAsPet(
  input: string,
  context: {
    name: string;
    pet: OwnedPet;
    xpPerCorrect: number;
    previous?: Topic;
  },
): PetReply {
  const { name, pet, xpPerCorrect, previous } = context;
  const text = input
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const followUp =
    /^(roi sao|tiep theo|tiep|the thi sao|cu the hon|chi tiet hon|con gi nua|can bao nhieu|may cau nua)$/u.test(
      text,
    );
  const topic =
    topicRules.find(([, pattern]) => pattern.test(text))?.[0] ??
    (followUp ? previous : undefined);
  const remaining =
    pet.nextLevelXp === null ? 0 : Math.max(0, pet.nextLevelXp - pet.xp);
  const locale = (value: number) => value.toLocaleString("vi-VN");
  switch (topic) {
    case "progress":
      return {
        topic,
        text: remaining
          ? "Mình đang ở cấp " +
            pet.level +
            " với " +
            locale(pet.xp) +
            " XP. Còn " +
            locale(remaining) +
            " XP để lên cấp tiếp theo." +
            (xpPerCorrect > 0
              ? " Khoảng " +
                locale(Math.ceil(remaining / xpPerCorrect)) +
                " câu đúng có thưởng XP là đủ."
              : "")
          : "Mình đạt cấp " +
            pet.level +
            " và đã trưởng thành với " +
            locale(pet.xp) +
            " XP. Mình vẫn có thể đi cùng bạn trong các buổi ôn.",
        action: { label: "Xem nhà pet", to: "/pets" },
      };
    case "plan": {
      const action = { label: "Chọn đề ôn tập", to: "/explore?mode=PRACTICE" };
      if (followUp) {
        return {
          topic,
          action,
          text: "Bắt đầu với một chủ đề bạn hay nhầm. Làm thử ba câu rồi dành một lượt ngắn để đọc lại đáp án của câu bạn chưa chắc.",
        };
      }
      const minutes = Math.min(
        120,
        Math.max(3, Number(text.match(/\b(\d{1,3}) phut\b/u)?.[1] ?? 15) || 15),
      );
      const review = Math.max(1, Math.round(minutes * 0.2));
      return {
        topic,
        text:
          "Dành " +
          review +
          " phút xem lại một ý hay nhầm, rồi tự làm câu hỏi trong " +
          (minutes - 2 * review) +
          " phút. Dùng " +
          review +
          " phút cuối ghi lại vì sao bạn chọn sai. Chọn một chủ đề nhỏ để bắt đầu nhé.",
        action,
      };
    }
    case "review":
      return {
        topic,
        text: "Mở những câu từng trả lời sai và thử giải lại trước khi xem đáp án. Với mỗi câu còn vướng, ghi một dòng giải thích vì sao đáp án đúng.",
        action: { label: "Mở câu đã làm sai", to: "/my/wrong-answers" },
      };
    case "encourage":
      return {
        topic,
        text: "Nghỉ một nhịp cũng được. Khi sẵn sàng, thử làm ba câu quen để lấy đà. Mình sẽ ăn mừng cùng bạn mỗi khi bạn làm đúng.",
        action: { label: "Ôn tập nhẹ", to: "/explore?mode=PRACTICE" },
      };
    case "practice":
      return {
        topic,
        text: "Chọn một đề đúng môn bạn đang học. Làm từng câu rồi đọc lại lời giải của câu mình chưa chắc.",
        action: { label: "Mở kho đề ôn", to: "/explore?mode=PRACTICE" },
      };
    case "mock":
      return {
        topic,
        text: "Nếu muốn biết mình làm được bao nhiêu trong thời gian thật, chọn chế độ thi thử và làm một lượt liền mạch. Nộp bài xong mình sẽ cùng bạn xem kết quả.",
        action: { label: "Chọn đề thi thử", to: "/explore?mode=MOCK_EXAM" },
      };
    case "flashcards":
      return {
        topic,
        text: "Thử nhớ câu trả lời trước khi lật thẻ. Thẻ nào còn ngập ngừng thì ôn lại vào cuối buổi.",
        action: { label: "Mở thẻ ghi nhớ", to: "/flashcards" },
      };
    case "create":
      return {
        topic,
        text: "Bạn có thể đưa PDF hoặc tệp đề qua công cụ chuyển đổi. Xem lại câu hỏi và đáp án đã nhận diện trước khi đưa vào màn hình tạo đề.",
        action: { label: "Chuyển đổi đề thi", to: "/converter" },
      };
    case "home":
      return {
        topic,
        text: "Trong nhà pet, bạn có thể xem các bạn đồng hành, cấp độ và bảng xếp hạng. Đổi pet sẽ giữ tiến độ của từng bạn.",
        action: { label: "Về nhà pet", to: "/pets" },
      };
    case "hello":
      return {
        topic,
        text:
          "Chào bạn! Mình là " +
          name +
          ". Hôm nay mình cùng xem tiến độ, ôn lại câu sai hay lên kế hoạch học nhé?",
      };
    default:
      return {
        text: "Mình có thể xem XP, gợi ý cách ôn và chỉ đường đến các công cụ của Quiz-Hubt. Thử hỏi “Mình cần bao nhiêu XP?” hoặc “Lên lịch ôn 20 phút” nhé.",
      };
  }
}
