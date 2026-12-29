import {x,msg} from './locale.mjs';
import {checkProof} from '../src/proof-checker.mjs';
import {serialize,MAX_WORK,MAX_BYTES,fingerprint,limit} from '../src/proof-wire.mjs';
import {validateCompletion,checkPlacement} from '../src/core.mjs';
import {task,RESPONSE} from './inference.mjs';
import {deep} from './schema.mjs';
function requireOK(v){if(!v)throw Error('VERIFICATION_FAILED')}
const same=(a,b)=>serialize(a)===serialize(b);
const verified=new WeakMap();
const failure=()=>({status:'VERIFICATION_FAILED'});
export function verify(request,text,budget=100000){
  try{
    if(typeof text!=='string'||text.length>RESPONSE||!limit(budget,MAX_WORK))return failure();
    const envelope=JSON.parse(text);
    requireOK(serialize(envelope,RESPONSE)===text&&Object.keys(envelope).length===7);
    const {input,context,token}=task(request.input,request.context,request.token,request.maxWork);
    const {proof,status,entryConflict,consistency,source}=envelope;
    requireOK(token===envelope.token&&context===envelope.context&&source===fingerprint(input,context));
    const board=context==='ACTIVE'?input.board:input.givens;
    const complete=validateCompletion({...input,board}).valid;
    if(proof===null){
      requireOK(entryConflict===null&&consistency===(status==='COMPLETE_VALID'?'WITNESSED':'UNKNOWN'));
      if(status==='COMPLETE_VALID')requireOK(complete);
      else requireOK(['STALLED','CANCELLED','BUDGET_EXHAUSTED','PROOF_TOO_LARGE','INVALID_INPUT','ADAPTER_ERROR'].includes(status)&&
        (!complete||status!=='STALLED'));
      return {status};
    }
    requireOK(!complete&&serialize(proof,MAX_BYTES).length<=MAX_BYTES);
    const replay=checkProof(input,proof,{context,maxWork:budget});
    if(!replay.valid&&replay.reason==='BUDGET_EXHAUSTED')return {status:'BUDGET_EXHAUSTED'};
    requireOK(replay.valid&&replay.conclusions.length===1&&same(board,replay.board)&&same(entryConflict,replay.entryConflict));
    const {conclusion,scope,root}=replay.conclusions[0];
    requireOK(proof.scope===scope&&proof.roots.length===1&&proof.roots[0]===root&&proof.sourceFingerprint===source);
    const expected=entryConflict?'ENTRY_CONFLICT':conclusion.kind==='CONTRADICTION'?'CONTRADICTION':'DEDUCTION';
    requireOK(expected===status&&consistency===replay.consistency);
    const result=deep({status:status==='DEDUCTION'?conclusion.kind:status,scope,context,conclusion,entryConflict,proof});
    verified.set(result,{source,context,input,token});
    return result;
  }catch{return failure()}
}
export function assignment(result,s){
  const meta=verified.get(result);
  if(!meta||meta.source!==fingerprint(s,meta.context)||result.status!=='ASSIGN'||s.draft)return null;
  const {cell,value}=result.conclusion;
  return !s.board[cell]&&!s.givens[cell]&&checkPlacement(s,cell,value)==='LEGAL'?{cell,value}:null;
}
export const coord=(n,i)=>msg('coord',Math.floor(i/n)+1,i%n+1);
function line(id){
 const [kind,j]=id.split(':');
 return kind==='d'?(j==='0'?x.main:x.other):msg(kind==='r'?'row':'col',+j+1);
}
export function explain(result){
  const meta=verified.get(result);requireOK(meta);
  const n=meta.input.n,at=i=>coord(n,i),nodes=result.proof.nodes;
  const facts=kind=>nodes.filter(x=>x.kind===kind).map(x=>at(x.cell)+' = '+x.value).join(', ');
  const pool=nodes.find(x=>x.kind==='INVENTORY').available;
  const reasons=nodes.filter(x=>x.ruleId).map(({ruleId,conclusion:c,evidence:e})=>{
    const name=e.lineId&&line(e.lineId);
    const remaining=name&&msg('remaining',name,e.residual,e.empty);
    switch(ruleId){
      case 'LINE_SINGLE':return msg('single',at(c.cell),name);
      case 'INVENTORY_LAST':return msg('last',at(c.cell));
      case 'ORDER3_CENTER':return x.centre;
      case 'LINE_BOUND_CONFLICT':return msg('bound',remaining,e.lower,e.upper);
      case 'LINE_LAST_CONFLICT':return msg('missing',name,e.residual);
      case 'ORDER3_CENTER_CONFLICT':return x.middle+(e.center?msg('contains',e.center):msg('five',at(e.fiveAt)));
      case 'PAIR_SUPPORT':return msg('partner',remaining,c.value,at(c.cell),e.partner);
      case 'CANDIDATE_BOUND':return msg('outside',remaining,c.value,at(c.cell),e.residual-c.value,e.lower,e.upper);
      case 'DOMAIN_SINGLE':return msg('one',at(c.cell));
      case 'EMPTY_DOMAIN':return msg('none',at(e.cell));
      default:throw Error('VERIFICATION_FAILED');
    }
  });
  const c=result.conclusion,conflict=result.entryConflict;
  let conclusion=c.kind==='CONTRADICTION'?x.conflict:
    c.kind==='ELIMINATE'?msg('exclude',c.value,at(c.cell)):msg('must',at(c.cell),c.value);
  if(conflict)conclusion+=msg('correct',conflict.actual,at(conflict.cell));
  else if(c.kind==='ASSIGN'&&meta.input.board[c.cell]===c.value)conclusion+=x.already;
  const conditional=result.scope==='PLAYER_CONDITIONAL';
  return {scope:(result.context==='GIVENS'?x.original:x.current)+' · '+(conditional?x.conditional:x.free),
    facts:facts('GIVEN'),assumptions:facts('PLAYER'),inventory:pool.join(', '),reasons,
    conclusion:(conditional?x.assuming:'')+conclusion};
}
