import {checkPlacement,validateCompletion} from '../src/core.mjs';
import {getSupportedTransforms,transformSquare} from '../src/transforms.mjs';
import {validWitness} from '../src/witness.mjs';
import {task} from './inference.mjs';
import {verify,assignment} from './proofs.mjs';
import {PIN} from './adapter.mjs';
export const DEADLINE=3000;
export const transforms=Object.freeze(getSupportedTransforms());
export function preview(s,id){
  if(!validateCompletion(s).valid||!validWitness(s.n,s.board,s.givens)||!transforms.includes(id))return null;
  const board=transformSquare(s.n,s.board,id),givens=board.map(()=>0);
  if(!validWitness(s.n,board,givens)||!validateCompletion({n:s.n,board,givens}).valid)return null;
  return Object.freeze(board);
}
const grants=new WeakMap();
export function consume(s,grant){
  const read=grants.get(grant);
  grants.delete(grant);
  return read?.(s)??null;
}
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
export function tools({current,page,blocked,answer,update,now=()=>performance.now(),
  worker=()=>new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})}){
  let generation=0,job,panel=null;
  function stop(){
    const old=job;job=null;
    if(old){clearTimeout(old.timeout);old.thread?.terminate()}
  }
  function clear(){generation++;stop();panel=null}
  function capture(){
    clear();
    const s=current(),view=page(),serial=generation,pack=s.mode==='Play'?PIN:null;
    return (x=current())=>!!x&&!blocked()&&generation===serial&&view===page()&&['editor','summary'].includes(view)&&
      (x.mode==='Play'?PIN:null)===pack&&x.identity===s.identity&&x.epoch===s.epoch&&x.revision===s.revision&&
      x.n===s.n&&x.mode===s.mode&&x.puzzleId===s.puzzleId&&x.tier===s.tier&&x.board===s.board&&
      x.givens===s.givens&&x.cell===s.cell&&x.draft===s.draft;
  }
  function show(live,data){
    if(!live())return;
    panel=Object.freeze({...data,live});update(panel);
  }
  function hint(context){
    const live=capture(),s=current(),start=now();
    if(!live())return;
    let request;
    if(context==='GIVENS'&&s.mode!=='Play')return show(live,{status:'INVALID_INPUT'});
    try{request=task(s,context,token())}catch{return show(live,{status:'INVALID_INPUT'})}
    const item={};job=item;
    function finish(status,text){
      if(job!==item)return;
      stop();
      if(!live())return;
      let result;
      if(!status&&now()-start<DEADLINE)result=verify(request,text);
      if(now()-start>=DEADLINE||!Number.isFinite(now()))status='TIMEOUT';
      show(live,status?{status,context}:{...result,result,context});
    }
    item.timeout=setTimeout(()=>finish('TIMEOUT'),DEADLINE);
    show(live,{status:'PENDING',context});
    try{
      const w=item.thread=worker();
      w.onmessage=e=>finish(null,e.data);
      w.onerror=e=>{e.preventDefault?.();finish('WORKER_ERROR')};
      w.onmessageerror=()=>finish('WORKER_ERROR');
      w.postMessage(request);
    }catch{finish('UNAVAILABLE')}
  }
  function reveal(){
    const live=capture(),s=current(),i=s.cell;
    const possible=s.mode==='Play'&&Number.isInteger(i)&&i>=0&&i<s.board.length&&!s.givens[i]&&!s.draft&&!validateCompletion(s).valid;
    show(live,{status:possible?'CONSENT':'UNAVAILABLE',cell:i,old:s.board[i]});
  }
  function consent(){
    const p=panel,s=current();
    if(p?.status!=='CONSENT'||!p.live())return;
    const value=answer(s);
    if(!value)return show(p.live,{status:'UNAVAILABLE'});
    const other=s.board.indexOf(value);
    const status=other===s.cell?'CORRECT':other>=0?'DUPLICATE':'ANSWER';
    show(p.live,{status,cell:s.cell,old:s.board[s.cell],other,value});
  }
  function grant(){
    const p=panel;
    if(!p?.live())return null;
    const ticket=Object.freeze({});
    grants.set(ticket,s=>{
      if(p!==panel||!p.live(s)||s.draft)return null;
      const move=p.status==='ANSWER'&&p.value===answer(s)?{cell:s.cell,value:p.value}:
        p.open&&p.result?assignment(p.result,s):null;
      if(!move||checkPlacement(s,move.cell,move.value)!=='LEGAL')return null;
      clear();return move;
    });
    return ticket;
  }
  function transform(id){
    const live=capture(),board=preview(current(),id);
    show(live,board?{status:'PREVIEW',id,board}:{status:'UNAVAILABLE'});
  }
  return {hint,clear,reveal,consent,grant,transform,get:()=>panel?.live()?panel:null,
    cancel(){if(job){const live=capture();show(live,{status:'CANCELLED'})}},
    conclude(){const p=panel;if(p?.result?.proof&&p.live())show(p.live,{...p,open:true})}};
}
