import type { ExamMode } from '../../types/attempt.types';

export function readQuizFilters(params: URLSearchParams) {
  const candidate = Number(params.get('page') || 1);
  return {
    search: params.get('search') || '',
    categoryId: params.get('categoryId') || '',
    majorId: params.get('majorId') || '',
    page: Number.isSafeInteger(candidate) && candidate >= 1 && candidate <= 100000 ? candidate : 1,
  };
}
export function quizModeForPath(pathname: string): ExamMode | undefined {
  return ({ '/practice': 'PRACTICE', '/mock-exam': 'MOCK_EXAM', '/flashcards': 'FLASHCARD' } as const)[pathname as '/practice' | '/mock-exam' | '/flashcards'];
}

export function readPageSize(params: URLSearchParams) {
  const size = Number(params.get("limit"));
  return [10, 15, 20, 50].includes(size) ? size : 10;
}
