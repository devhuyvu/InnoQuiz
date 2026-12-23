import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({server:{middlewareMode:true},appType:'custom'});
try {
 const {roomJoinPath,roomReturnPath,updateLocalDateTime,toIsoDateTime}=await server.ssrLoadModule('/src/features/activities/roomSharing.ts');
 assert.equal(roomJoinPath(' ab12CD ','MOCK_EXAM'),'/exam-rooms?code=AB12CD');
 assert.equal(roomJoinPath('A1','ASSIGNMENT'),'/assignments?code=A1');
 assert.equal(roomReturnPath('?redirect=%2Fexam-rooms%3Fcode%3DAB12'),'/exam-rooms?code=AB12');
 for(const target of ['/create-quiz','/exam-rooms','/my/progress','/explore?tab=tests','/quiz/abc-123'])assert.equal(roomReturnPath(new URLSearchParams({redirect:target}).toString()),target);
 for(const target of ['https://evil.test','//evil.test','/admin','/exam-rooms/other','/exam-rooms?redirect=https://evil.test'])assert.equal(roomReturnPath(new URLSearchParams({redirect:target}).toString()),null);
 assert.equal(updateLocalDateTime('',{date:'2026-12-20'}),'2026-12-20T00:00');
 assert.equal(updateLocalDateTime('2026-12-20T09:05',{time:'23:45'}),'2026-12-20T23:45');
 assert.equal(updateLocalDateTime('2026-12-20T23:45',{date:'2026-12-21'}),'2026-12-21T23:45');
 assert.equal(updateLocalDateTime('2026-12-20T23:45',{date:''}),'');
 assert.equal(toIsoDateTime(''),null);
 assert.throws(()=>toIsoDateTime('2026-02-30T12:00'));
 assert.throws(()=>toIsoDateTime('2026-12-20T24:00'));
 assert.equal(new Date(toIsoDateTime('2026-12-20T09:05')).getHours(),9);
 console.log('Room QR routes, safe sign-in return, local dates and 24h time passed.');
} finally {await server.close();}
