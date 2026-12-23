import test from 'node:test';
import assert from 'node:assert/strict';
import {createQuizService} from '../src/services/quiz.service.js';
import {createQuestionService} from '../src/services/question.service.js';
import {createQuizSectionService} from '../src/services/quizSection.service.js';
import { StorageService, isQuizMediaKey } from '../src/services/storage/storage.service.js';
import sharp from 'sharp';

const quiz={id:'quiz',authorId:'author',status:'PUBLISHED',majorScope:'SPECIFIC_MAJORS',quizMajors:[{majorId:'allowed'}],questions:[{id:'question',explanation:'Secret solution',answers:[{id:'answer',content:'A',isCorrect:true}]}],sections:[{id:'section',questions:[{id:'question',explanation:'Secret solution',answers:[{id:'answer',content:'A',isCorrect:true}]}]}]};

test('quiz and section endpoints enforce the same major entitlement and hide solutions',async()=>{
  const db={quiz:{findUnique:async()=>structuredClone(quiz)},user:{findUnique:async()=>({id:'student',role:'STUDENT',majorId:'foreign',status:'ACTIVE'})}};
  const quizService=createQuizService(db),quizSectionService=createQuizSectionService(db);
  await assert.rejects(quizService.getQuizById('quiz','student','STUDENT','foreign'),e=>e.statusCode===403);
  await assert.rejects(quizSectionService.getSectionsByQuizId('quiz','student'),e=>e.statusCode===403);
  const visible=await quizService.getQuizById('quiz','student','STUDENT','allowed');
  assert.equal('isCorrect' in visible.questions[0].answers[0],false);
  assert.equal('explanation' in visible.questions[0],false);
  assert.equal('explanation' in visible.sections[0].questions[0],false);
});
test('archived restricted quizzes are inaccessible through both read endpoints',async()=>{
  const db={quiz:{findUnique:async()=>({...structuredClone(quiz),status:'ARCHIVED'})}};
  const quizService=createQuizService(db),quizSectionService=createQuizSectionService(db);
  await assert.rejects(quizService.getQuizById('quiz'),e=>e.statusCode===401);
  await assert.rejects(quizSectionService.getSectionsByQuizId('quiz'),e=>e.statusCode===401);
});
test('all definition mutation entry points reject a quiz with a recorded attempt',async()=>{
  const db={quiz:{findUnique:async()=>({...quiz,sections:[]})},question:{findUnique:async()=>({id:'question',quizId:'quiz',quiz}),count:async()=>1},quizSection:{findUnique:async()=>({id:'section',quizId:'quiz',quiz})},$transaction:async callback=>callback({$queryRaw:async()=>[],quizAttempt:{count:async()=>1}})};
  const quizService=createQuizService(db),questionService=createQuestionService(db),quizSectionService=createQuizSectionService(db);
  const actions=[
    ()=>quizService.updateQuiz('quiz','author',{title:'New title'}),
    ()=>quizService.deleteQuiz('quiz','author'),
    ()=>questionService.createQuestion('author','quiz',{content:'New question'}),
    ()=>questionService.updateQuestion('author','question',{content:'Changed'}),
    ()=>questionService.deleteQuestion('author','question'),
    ()=>quizSectionService.createSection('quiz','author',{title:'New section'}),
    ()=>quizSectionService.updateSection('section','author',{title:'Changed'}),
    ()=>quizSectionService.deleteSection('section','author'),
    ()=>quizSectionService.reorderSections('quiz','author',[]),
    ()=>quizSectionService.reorderQuestionsInSection('section','author',[]),
    ()=>quizSectionService.moveQuestionToSection('question',null,'author'),
  ];
  for(const action of actions)await assert.rejects(action(),e=>e.statusCode===409);
});

test('quiz editor preserves the advanced parent version after updating metadata',async()=>{
  const previous=new Date(Date.now()+1000);
  const state={...quiz,updatedAt:previous};
  const tx={$queryRaw:async()=>[{id:'quiz',updatedAt:state.updatedAt}],quizAttempt:{count:async()=>0},quiz:{findUnique:async()=>({...state}),update:async({data})=>Object.assign(state,{updatedAt:new Date()},data)}};
  const db={quiz:{findUnique:async()=>({...state})},$transaction:async callback=>callback(tx)};
  const result=await createQuizService(db).updateQuiz('quiz','author',{title:'Edited title'});
  assert.equal(result.title,'Edited title');
  assert.ok(result.updatedAt>previous);
});

function mediaFixture() {
  const question = { id: 'q', quizId: 'quiz', quiz };
  const storageKey = 'quizzes/quiz/questions/q/images/one.webp';
  const files = new Set([storageKey]);
  const driver = {
    upload: async (_, key) => { files.add(key); return '/storage/' + key; },
    delete: async key => files.delete(key),
  };
  const media = { count: async () => 0, create: async ({ data }) => ({ id: 'media', ...data }) };
  const db = {
    quiz: { findUnique: async () => ({ ...quiz, coverKey: null }), update: async () => ({}) },
    question: { findUnique: async () => question },
    answer: { findUnique: async () => ({ question }) },
    questionMedia: { ...media, findUnique: async () => ({ question, storageKey }), delete: async () => ({}) },
    answerMedia: media,
    quizAttempt: { count: async () => 0 },
    $queryRaw: async () => [{ id: 'quiz', updatedAt: new Date() }],
    $transaction: async callback => callback(db),
  };
  return { db, files, storageKey, storage: new StorageService(driver, db) };
}

test('only the quiz author may attach or remove media, before any file write', async () => {
  const { storage, files, storageKey } = mediaFixture();
  const image = Buffer.from('invalid image');
  for (const run of [
    () => storage.uploadQuizCover('another', 'quiz', image),
    () => storage.uploadQuestionImage('another', 'q', image),
    () => storage.uploadAnswerImage('another', 'a', image),
    () => storage.deleteQuestionMedia('another', 'media'),
  ]) await assert.rejects(run(), { statusCode: 403 });
  await assert.rejects(storage.uploadQuizCover('author', 'quiz', image), { statusCode: 400 });
  assert.deepEqual([...files], [storageKey]);
});

test('media mutations bind to the actual parent quiz and preserve attempts and unrelated files', async () => {
  const { db, storage, files, storageKey } = mediaFixture();
  const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).png().toBuffer();
  const results = [
    await storage.uploadQuizCover('author', 'quiz', image),
    await storage.uploadQuestionImage('author', 'q', image),
    await storage.uploadAnswerImage('author', 'a', image),
  ];
  for (const result of results) {
    assert.ok(isQuizMediaKey(result.storageKey, 'quiz'));
    assert.equal(isQuizMediaKey(result.storageKey, 'other'), false);
  }
  assert.equal(isQuizMediaKey('quizzes/quiz/cover/../other/file.webp', 'quiz'), false);
  const original = [...files];
  db.quizAttempt.count = async () => 1;
  await assert.rejects(storage.uploadQuestionImage('author', 'q', image), { statusCode: 409 });
  await assert.rejects(storage.uploadAnswerImage('author', 'a', image), { statusCode: 409 });
  await assert.rejects(storage.deleteQuestionMedia('author', 'media'), { statusCode: 409 });
  assert.deepEqual([...files], original);
  db.quizAttempt.count = async () => 0;
  await storage.deleteQuestionMedia('author', 'media');
  assert.equal(files.has(storageKey), false);
});
