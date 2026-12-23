import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { readQuizFilters, readPageSize, quizModeForPath } = await server.ssrLoadModule('/src/features/quizzes/quizDiscovery.ts');
  assert.deepEqual(readQuizFilters(new URLSearchParams('search=logic&categoryId=cat&majorId=major&page=3')), { search: 'logic', categoryId: 'cat', majorId: 'major', page: 3 });
  for (const page of ['0', '-1', '1.5', 'Infinity', '100001']) assert.equal(readQuizFilters(new URLSearchParams({ page })).page, 1);
  assert.deepEqual(['/practice', '/mock-exam', '/flashcards', '/explore'].map(quizModeForPath), ['PRACTICE', 'MOCK_EXAM', 'FLASHCARD', undefined]);
  for (const [limit, size] of [["15",15],["20",20],["50",50],["1.5",10],["1000000",10]]) {
    assert.equal(readPageSize(new URLSearchParams({ limit })), size);
  }
  console.log('Quiz URL filters, invalid pages, and route mode checks passed.');
} finally { await server.close(); }
