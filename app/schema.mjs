import {decodeBoard,checkPlacement,inspectBoard} from '../src/core.mjs';
import {PIN,selectPuzzle} from './adapter.mjs';
export const MAX_TIME=315360000000, MAX_BYTES=65536, MAX_COUNTER=1e12;
const packId='magic-square-relative-v3';
const priorPin='3f3da7deafabdd3d9eaed32973a2e1bacce87296a6a8c305dbdb90717e83de43';
export const ensure=x=>{if(!x)throw Error('INVALID_SAVE')};
const int=(v,max=MAX_COUNTER,min=0)=>ensure(Number.isSafeInteger(v)&&v>=min&&v<=max);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
function fields(x,names){
  const keys=names.split(' ');
  ensure(obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)));
}
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
export function deep(x){
  if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(deep);Object.freeze(x)}
  return x;
}
function validateSession(s,mode,sequences,pack){
  const tracked=Object.hasOwn(s,'hints');
  fields(s,'mode n uid epoch revision help puzzleId tier pin packId givens board base history cursor folded timer large keypad'+(tracked?' hints':''));
  if(tracked){
    fields(s.hints,'count partial');int(s.hints.count);
    ensure(typeof s.hints.partial==='boolean');
  }
  ensure(s.mode===mode&&typeof s.uid==='string'&&/^[a-f0-9]{32}$/.test(s.uid));
  int(s.n,8,3);int(s.epoch);int(s.revision);int(s.folded);
  ensure(['Full','Partial','None'].includes(s.help));
  fields(s.timer,'enabled paused elapsed');int(s.timer.elapsed,MAX_TIME);
  for(const x of [s.large,s.keypad,s.timer.enabled,s.timer.paused])ensure(typeof x==='boolean');
  const {n,board,givens,base,history,cursor}=s;
  ensure(decodeBoard(s).snapshot&&decodeBoard({n,board:base,givens}).snapshot);
  if(mode==='Play'){
    // Only the eight unchanged groups can originate in the previous catalogue.
    const prior=s.pin===priorPin&&s.packId==='stage-5d-provisional-v2';
    ensure(prior?(s.tier==='Easy'||(n>=7&&s.tier==='Hard')):
      s.pin===PIN&&s.packId===packId&&['Easy','Medium','Hard'].includes(s.tier));
    const seq=sequences[n+'-'+s.tier];ensure(seq);
    const pick=selectPuzzle(pack,{n,tier:s.tier,seed:seq.seed,cursor:seq.cursor-1});
    ensure(pick.status==='SELECTED'&&pick.puzzle.puzzleId===s.puzzleId&&eq(givens,pick.puzzle.givens));
  }else ensure([s.pin,s.packId,s.puzzleId,s.tier].every(v=>v===null)&&givens.every(x=>x===0));
  ensure(Array.isArray(history)&&history.length<=512);
  int(cursor,history.length);
  ensure(s.revision>=s.epoch+s.folded+history.length+(history.length-cursor));
  if(!s.folded)ensure(eq(base,givens));
  else ensure(history.length>0&&base.filter((v,i)=>v!==givens[i]).length<=s.folded);
  const b=base.slice();
  for(let i=0;i<=history.length;i++){
    if(i===cursor)ensure(eq(b,board));
    if(i===history.length)break;
    const m=history[i];fields(m,'cell before after');int(m.cell,n*n-1);int(m.before,n*n);int(m.after,n*n);
    ensure(m.before===b[m.cell]&&checkPlacement({n,board:b,givens},m.cell,m.after)==='LEGAL');
    b[m.cell]=m.after;
  }
  ensure(inspectBoard(s).status!=='INVALID_DATA');
}
export function validate(payload,mode,pack){
  fields(payload,'current previous sequences');
  const {current,previous,sequences}=payload;
  ensure(['Play','Construct'].includes(mode)&&obj(sequences)&&Object.keys(sequences).length<=(mode==='Play'?18:0));
  for(const [key,q] of Object.entries(sequences)){
    ensure(/^[3-8]-(Easy|Medium|Hard)$/.test(key));fields(q,'seed cursor count');
    int(q.seed,4294967295,1);int(q.count,128,1);int(q.cursor,q.count,1);
    const pick=selectPuzzle(pack,{n:+key[0],tier:key.slice(2),seed:q.seed,cursor:q.cursor-1});
    ensure(pick.status==='SELECTED'&&pick.count===q.count);
  }
  validateSession(current,mode,sequences,pack);
  if(previous!==null){
    validateSession(previous,mode,sequences,pack);
    ensure(previous.uid===current.uid&&previous.epoch+1===current.epoch&&previous.revision<current.revision&&
      previous.n===current.n&&previous.puzzleId===current.puzzleId);
  }
  return deep(payload);
}
export function encode(payload,mode,pack,generation){
  int(generation,MAX_COUNTER,1);
  const raw=JSON.stringify({schema:1,generation,payload:validate(payload,mode,pack)});
  ensure(raw.length<=MAX_BYTES&&!/[^ -~]/.test(raw));return raw;
}
export function decode(raw,mode,pack){
  ensure(typeof raw==='string'&&raw.length<=MAX_BYTES&&!/[^ -~]/.test(raw));
  const x=JSON.parse(raw);
  fields(x,'schema generation payload');int(x.generation,MAX_COUNTER,1);
  const migrate=x.schema==='fixture-0';
  ensure(migrate||x.schema===1);
  if(migrate){
    fields(x.payload,'current sequences');
    x.payload.previous=null;
  }
  validate(x.payload,mode,pack);
  if(!migrate)ensure(JSON.stringify(x)===raw);
  return {...x,migrate};
}
export function snapshot(s){
  const {mode,n,identity,epoch,revision,help,givens,board,base,history,cursor,folded,timer,large,keypad,hints}=s;
  return deep({mode,n,uid:identity.id,epoch,revision,help,puzzleId:s.puzzleId??null,tier:s.tier??null,
    pin:mode==='Play'?PIN:null,packId:mode==='Play'?packId:null,givens,board,base,history,cursor,folded,timer,large,keypad,hints});
}
