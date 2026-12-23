export interface PetPoint {
  x: number;
  y: number;
}
export interface PetViewport {
  width: number;
  height: number;
}
export const PET_CORRECT_EVENT = "quiz-pet-correct-answer";
export const PET_CHAT_EVENT = "quiz-pet-open-chat";
export interface PetCorrectAnswer {
  sessionId: string;
  questionId: string;
  petId?: string | null;
  xp: number;
}

export function clampPetPosition(
  point: PetPoint,
  viewport: PetViewport,
): PetPoint {
  return {
    x: Math.max(12, Math.min(viewport.width - 144 - 12, point.x)),
    y: Math.max(
      72,
      Math.min(
        viewport.height - 176 - (viewport.width < 1024 ? 80 : 16),
        point.y,
      ),
    ),
  };
}
export function petBubblePosition(
  point: PetPoint,
  viewport: PetViewport,
): PetPoint {
  return {
    x: Math.max(12, Math.min(viewport.width - 224 - 12, point.x - 40)),
    y: Math.max(
      12,
      Math.min(
        viewport.height - 172,
        point.y >= 172 ? point.y - 160 : point.y + 176,
      ),
    ),
  };
}
export function defaultPetPosition(viewport: PetViewport) {
  return clampPetPosition(
    { x: viewport.width - 160, y: viewport.height - 208 },
    viewport,
  );
}
export function readFloatingPetSettings(
  raw: string | null,
  viewport: PetViewport,
) {
  const fallback = { position: defaultPetPosition(viewport), hidden: false };
  try {
    const value = JSON.parse(raw || "null");
    if (
      !value ||
      typeof value.position?.x !== "number" ||
      typeof value.position?.y !== "number" ||
      !Number.isFinite(value.position.x) ||
      !Number.isFinite(value.position.y)
    )
      return fallback;
    return {
      position: clampPetPosition(value.position, viewport),
      hidden: value.hidden === true,
    };
  } catch {
    return fallback;
  }
}
const phrases = {
  hello: [
    "Mình ở đây, cùng bạn học thêm một chút nhé!",
    "Chạm một cái, nạp thêm năng lượng!",
    "Chậm một chút cũng được. Mình vẫn cùng bạn tiến lên.",
    "Hôm nay bạn muốn chinh phục môn nào?",
    "Mỗi câu hỏi là một bước lớn thêm của chúng mình.",
  ],
  correct: [
    "Đúng rồi! Bạn làm tốt lắm!",
    "Giỏi quá! Mình biết bạn làm được mà!",
    "Thêm một câu chính xác! Cùng giữ phong độ nhé!",
    "Tuyệt vời! Kiến thức vừa lên thêm một bậc!",
    "Một bước tiến rất đáng tự hào!",
  ],
};
export function nextPetPhrase(
  kind: keyof typeof phrases,
  previous: number,
  random = Math.random,
) {
  const list = phrases[kind];
  const validPrevious = previous >= 0 && previous < list.length;
  const offset = Math.min(
    list.length - (validPrevious ? 2 : 1),
    Math.max(0, Math.floor(random() * (list.length - (validPrevious ? 1 : 0)))),
  );
  const index = validPrevious ? (previous + 1 + offset) % list.length : offset;
  return { index, text: list[index] };
}
export function celebrateCorrectAnswer(detail: PetCorrectAnswer) {
  window.dispatchEvent(
    new CustomEvent<PetCorrectAnswer>(PET_CORRECT_EVENT, { detail }),
  );
}
