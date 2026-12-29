import type { AttemptQuestion } from "../../types/attempt.types";

const advancePreference = "innoquiz.practice.autoAdvanceSeconds";
const delays = [0, 1, 2, 3, 5, 10, 15, 30];

export const practiceAdvanceOptions = delays.map((value) => ({
  value,
  label: value ? `Sau ${value} giây` : "Tắt",
}));

export function readPracticeAdvanceSeconds() {
  try {
    const value = Number(localStorage.getItem(advancePreference));
    return delays.includes(value) ? value : 0;
  } catch {
    return 0;
  }
}

export function savePracticeAdvanceSeconds(value: number) {
  try {
    localStorage.setItem(advancePreference, String(value));
  } catch {
    // The current session can still use its in-memory setting.
  }
}

export interface PracticeFeedback {
  answerId: string;
  isCorrect: boolean;
  explanation?: string | null;
  correctAnswerId?: string | null;
}

export function practiceAnswerFeedback(
  question: AttemptQuestion | undefined,
  answerId: string | undefined,
  verified?: PracticeFeedback,
): PracticeFeedback | undefined {
  if (!question || !answerId) return undefined;
  if (verified?.answerId === answerId) return verified;
  const selected = question.answers.find((answer) => answer.id === answerId);
  if (typeof selected?.isCorrect !== "boolean") return undefined;

  return {
    answerId,
    isCorrect: selected.isCorrect,
    correctAnswerId: question.answers.find((answer) => answer.isCorrect)?.id,
    explanation: question.explanation,
  };
}
