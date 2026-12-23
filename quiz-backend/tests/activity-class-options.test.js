import test from 'node:test';
import assert from 'node:assert/strict';
import { createActivityService } from '../src/services/activity.service.js';
import { createAttemptService } from '../src/services/attempt.service.js';
import { validateActivity } from '../src/domain/activities.js';

const input={title:'Exam',quizId:'quiz',mode:'MOCK_EXAM',academicClassId:'class-a'};
const student={id:'student',role:'STUDENT',status:'ACTIVE',classId:'class-a',majorId:'major-a'};
const academicActivity={id:'room',teacherId:'teacher',status:'OPEN',classId:null,academicClassId:'class-b',studyClass:null,academicClass:{id:'class-b',name:'Class B'}};
test('academic and study class selections are mutually exclusive and preserve academic ID',()=>{
  assert.equal(validateActivity(input).academicClassId,'class-a');
  assert.throws(()=>validateActivity({...input,classId:'study'}),e=>e.statusCode===400);
  assert.throws(()=>validateActivity({...input,academicClassId:{id:'class-a'}}),e=>e.statusCode===400);
});
test('staff class options include active academic classes and permitted study classes',async()=>{
  const academic=[{id:'a',name:'Academic A',code:'A',majorId:'major-a',status:'ACTIVE'},{id:'b',name:'Academic B',code:'B',majorId:'major-b',status:'ACTIVE'},{id:'inactive',name:'Inactive',status:'INACTIVE',majorId:'major-a'}];
  const study=[{id:'own',name:'Study class',code:'S',teacherId:'teacher'},{id:'other',teacherId:'other'}];
  function db(role){return {user:{findUnique:async()=>({id:'teacher',role,status:'ACTIVE',majorId:'major-a'})},academicClass:{findMany:async({where})=>academic.filter(c=>c.status===where.status&&(!where.majorId||c.majorId===where.majorId))},studyClass:{findMany:async({where})=>study.filter(c=>!where.teacherId||c.teacherId===where.teacherId)}};}
  assert.deepEqual((await createActivityService(db('TEACHER')).classOptions('teacher')).map(c=>[c.id,c.kind]),[['a','ACADEMIC'],['own','STUDY']]);
  assert.equal((await createActivityService(db('ADMIN')).classOptions('teacher')).length,4);
  await assert.rejects(createActivityService(db('STUDENT')).classOptions('teacher'),e=>e.statusCode===403);
});
test('foreign academic students cannot read or directly start a room',async()=>{
  const db={user:{findUnique:async()=>student},learningActivity:{findUnique:async()=>academicActivity}};
  await assert.rejects(createActivityService(db).get('student','room'),e=>e.statusCode===403);
  await assert.rejects(createActivityService(db).start('student','room'),e=>e.statusCode===403);
  await assert.rejects(createAttemptService(db).startSession('student',{activityId:'room'}),e=>e.statusCode===403);
});
test('student list cannot treat an academic-only room as public',async()=>{
  let scope;
  const db={user:{findUnique:async()=>student},learningActivity:{findMany:async({where})=>{scope=where;return [];},count:async()=>0}};
  await createActivityService(db).list('student');
  assert.deepEqual(scope.OR,[{classId:null,academicClassId:null},{studyClass:{members:{some:{userId:'student'}}}},{academicClassId:'class-a'}]);
  db.user.findUnique=async()=>({...student,classId:null});
  await createActivityService(db).list('student');
  assert.equal(scope.OR.some(item=>'academicClassId' in item&&item.academicClassId!==null),false);
});
test('academic room creation rejects foreign major and inactive academic classes',async()=>{
  const teacher={...student,id:'teacher',role:'TEACHER'};
  const db={user:{findUnique:async()=>teacher},quiz:{findUnique:async()=>({authorId:'teacher',_count:{questions:1}})},academicClass:{findUnique:async()=>({id:'class-a',majorId:'foreign',status:'ACTIVE'})},learningActivity:{create:async({data})=>data}};
  await assert.rejects(createActivityService(db).create('teacher',input),e=>e.statusCode===403);
  db.academicClass.findUnique=async()=>({id:'class-a',majorId:'major-a',status:'INACTIVE'});
  await assert.rejects(createActivityService(db).create('teacher',input),e=>e.statusCode===403);
  db.academicClass.findUnique=async()=>({id:'class-a',majorId:'major-a',status:'ACTIVE'});
  assert.equal((await createActivityService(db).create('teacher',input)).academicClassId,'class-a');
});

test('teachers without an assigned major can use their study classes but no administrative classes', async () => {
  const db = {
    user: { findUnique: async () => ({ id: 'teacher', role: 'TEACHER', status: 'ACTIVE', majorId: null }) },
    studyClass: { findMany: async () => [{ id: 'study' }] },
    academicClass: {
      findMany: async () => [{ id: 'other' }],
      findUnique: async () => ({ id: 'class-a', majorId: 'major-a', status: 'ACTIVE' }),
    },
    quiz: { findUnique: async () => ({ authorId: 'teacher', _count: { questions: 1 } }) },
    learningActivity: { create: async ({ data }) => data },
  };
  const service = createActivityService(db);
  assert.deepEqual((await service.classOptions('teacher')).map(row => row.id), ['study']);
  await assert.rejects(service.create('teacher', input), { statusCode: 403 });
});

test('a former teacher cannot manage a room or bypass its membership check', async () => {
  const user = { ...student, id: 'teacher' };
  const db = {
    user: { findUnique: async () => user },
    learningActivity: { findUnique: async () => academicActivity, update: async () => ({}) },
  };
  const service = createActivityService(db);
  await assert.rejects(service.get(user.id, 'room'), { statusCode: 403 });
  await assert.rejects(service.publication(user.id, 'room', true), { statusCode: 403 });
  await assert.rejects(service.status(user.id, 'room', 'CLOSED'), { statusCode: 403 });
  user.role = 'TEACHER';
  await service.publication(user.id, 'room', true);
  user.id = 'another';
  await assert.rejects(service.publication(user.id, 'room', true), { statusCode: 403 });
  user.role = 'ADMIN';
  await service.publication(user.id, 'room', true);
});
