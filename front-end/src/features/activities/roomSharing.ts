import type {ExamMode} from '../../types/attempt.types';

export function roomJoinPath(code:string,mode:ExamMode) {
  return `${mode==='MOCK_EXAM'?'/exam-rooms':'/assignments'}?${new URLSearchParams({code:code.trim().toUpperCase()})}`;
}
export function roomReturnPath(search:string):string|null {
  const target=new URLSearchParams(search).get('redirect');
  if(!target)return null;
  if (/^\/(?:exam-rooms|assignments|classes|history|favorites|profile|pets|my-quizzes|my\/(?:wrong-answers|progress|exams)|create-quiz(?:\?imported=true)?|quiz\/[a-zA-Z0-9-]{1,64})$/.test(target)) return target;
  if (/^\/explore\?tab=(?:classes|tests|examRooms)$/.test(target)) return target;
  const match=target.match(/^(\/exam-rooms|\/assignments)\?code=([a-zA-Z0-9]{1,30})$/);
  return match?`${match[1]}?code=${match[2].toUpperCase()}`:null;
}
export function updateLocalDateTime(value:string,patch:{date?:string;time?:string}) {
  const [date='',time='00:00']=value.split('T');
  const nextDate=patch.date??date;
  return nextDate?`${nextDate}T${patch.time??time}`:'';
}
export function toIsoDateTime(value:string):string|null {
  if(!value)return null;
  const match=value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if(!match)throw new Error('Ngày giờ không hợp lệ.');
  const [,year,month,day,hour,minute]=match.map(Number);
  const date=new Date(year,month-1,day,hour,minute);
  if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day||date.getHours()!==hour||date.getMinutes()!==minute)throw new Error('Ngày giờ không hợp lệ.');
  return date.toISOString();
}
