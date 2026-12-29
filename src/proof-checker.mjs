// Independent proof replay. Imports only the data envelope and approved board validator.
import {validateCompletion} from './core.mjs';
import {contexts,fingerprint,limit,LimitError,MAX_NODES,MAX_WORK,meter,record,
  serialize,snapshot} from './proof-wire.mjs';

function ensure(ok) {if(!ok) throw new Error('REJECTED');}
function equal(a,b) {ensure(serialize(a)===serialize(b));}
const goals=[0,0,0,15,34,65,111,175,260];

function coordinates(n,id) {
  const indices=[];
  for(let i=0;i<n*n;i++) {
    const r=Math.floor(i/n), c=i%n;
    if(id==='r:'+r || id==='c:'+c || (id==='d:0' && r===c) ||
       (id==='d:1' && r+c===n-1)) indices.push(i);
  }
  ensure(indices.length===n);
  return indices;
}

// Compute extrema independently by taking opposite ends of the legal inventory.
function interval(available,holes) {
  ensure(holes>=0 && holes<=available.length);
  let lower=0,upper=0;
  for(let j=0;j<holes;j++) {
    lower+=available[j];
    upper+=available[available.length-j-1];
  }
  return {lower,upper};
}

function verifyRule(n,b,pool,node,removed) {
  const {ruleId,conclusion:c,evidence:e}=node;
  const {cell,value}=c;
  const bad={kind:'CONTRADICTION'};
  const put=(cell,value)=>({kind:'ASSIGN',cell,value});
  let result, evidence={};
  if(ruleId==='ORDER3_CENTER' || ruleId==='ORDER3_CENTER_CONFLICT') {
    ensure(n===3);
    if(ruleId==='ORDER3_CENTER') {
      ensure(b[4]===0 && pool.includes(5));
      result=put(4,5);
    } else {
      ensure((b[4]!==0 && b[4]!==5) || (b[4]===0 && b.includes(5)));
      evidence={center:b[4],fiveAt:b.indexOf(5)};
      result=bad;
    }
  } else if(ruleId==='INVENTORY_LAST') {
    ensure(pool.length===1 && b.filter(v=>v===0).length===1);
    result=put(b.indexOf(0),pool[0]);
  } else if(ruleId==='DOMAIN_SINGLE' || ruleId==='EMPTY_DOMAIN') {
    ensure(Number.isInteger(e.cell) && b[e.cell]===0);
    const left=pool.filter(v=>!removed.has(v));
    evidence={cell:e.cell};
    ensure(left.length===(ruleId==='DOMAIN_SINGLE'?1:0));
    result=left.length ? put(e.cell,left[0]) : bad;
  } else {
    const lineId=e.lineId;
    const indices=coordinates(n,lineId);
    const open=indices.filter(i=>b[i]===0);
    let residual=goals[n];
    for(const i of indices) residual-=b[i];
    const empty=open.length;
    evidence={lineId,residual,empty};
    if(ruleId==='LINE_SINGLE') {
      ensure(empty===1 && pool.includes(residual));
      result=put(open[0],residual);
    } else if(ruleId==='LINE_LAST_CONFLICT') {
      ensure(empty===1 && !pool.includes(residual));
      result=bad;
    } else if(ruleId==='LINE_BOUND_CONFLICT') {
      const range=interval(pool,empty);
      ensure(residual<range.lower || residual>range.upper);
      Object.assign(evidence,range);
      result=bad;
    } else {
      ensure(open.includes(cell) && pool.includes(value));
      const others=pool.filter(x=>x!==value);
      const target=residual-value;
      if(ruleId==='PAIR_SUPPORT') {
        ensure(empty===2 && !others.some(v=>v+value===residual));
        evidence.partner=target;
      } else {
        ensure(ruleId==='CANDIDATE_BOUND');
        const range=interval(others,empty-1);
        ensure(target<range.lower || target>range.upper);
        Object.assign(evidence,range);
      }
      result={kind:'ELIMINATE',cell,value};
    }
  }
  equal(c,result);
  equal(e,evidence);
  equal(node.explain,{messageKey:'hint.'+ruleId,args:{...result,...evidence}});
  return result;
}

function replayOne(p,s,context,current,derived,step,charge) {
  const {nodes,roots}=p;
  ensure(Array.isArray(nodes) && nodes.length<=MAX_NODES && nodes.length>=2);
  const n=s.n;
  const b=Array(n*n).fill(0);
  let j=0, scope='GIVENS_ONLY';
  const ids=[];
  // Authenticate all required facts first. Infer only from this reconstructed board.
  for(let i=0;i<current.length;i++) {
    if(!current[i]) continue;
    charge();
    const fact=nodes[j++];
    const kind=derived[i]?'DERIVED':s.givens[i]?'GIVEN':'PLAYER';
    const required={id:'f'+i,kind,cell:i,value:current[i]};
    if(kind==='DERIVED') required.from=derived[i];
    if(kind==='PLAYER') scope='PLAYER_CONDITIONAL';
    equal(fact,required);
    ids.push(fact.id);
    b[fact.cell]=fact.value;
  }
  const pool=[];
  for(let v=1;v<=n*n;v++) if(b.indexOf(v)<0) pool.push(v);
  charge();
  equal(nodes[j++],{id:'i',kind:'INVENTORY',premiseIds:ids,available:pool});
  ensure(j<nodes.length);
  const root=nodes.at(-1);
  const domain=['DOMAIN_SINGLE','EMPTY_DOMAIN'].includes(root.ruleId);
  const removed=new Set(), refs=[];
  for(;j<nodes.length;j++) {
    charge();
    const node=nodes[j], last=j===nodes.length-1;
    const id='s'+refs.length;
    equal(Object.keys(node).sort(),['conclusion','evidence','explain','id','premiseIds','ruleId','ruleVersion']);
    ensure(node.id===id && node.ruleVersion===1);
    equal(node.premiseIds,last?['i',...refs]:['i']);
    const c=verifyRule(n,b,pool,node,removed);
    if(!last) {
      ensure(domain && c.kind==='ELIMINATE' && c.cell===root.evidence.cell && !removed.has(c.value));
      removed.add(c.value);
    }
    refs.push(id);
  }
  equal(roots,[root.id]);
  equal(Object.keys(p).sort(),['context','nodes','proofVersion','roots','ruleSetVersion',
    'schemaVersion','scope','sourceFingerprint','step']);
  ensure(p.schemaVersion===1 && p.proofVersion===1 && p.ruleSetVersion==='elementary-1' &&
    p.sourceFingerprint===fingerprint(s,context) && p.context===context &&
    p.step===step && p.scope===scope);
  return {scope,conclusion:root.conclusion,root:root.id};
}

// Capture immutable wire strings without invoking the caller, even at the first
// cancellation poll. Reserve one unit for entry and one per captured proof.
// A malformed or unaffordable suffix can never reach replay.
function capture(steps,maxWork) {
  if (!Array.isArray(steps)) return null;
  const count=steps.length;
  if (!limit(count,65)) return null;
  const encoded=[];
  for(let i=0;i<count && i+1<maxWork;i++) {
    try {
      const raw=Object.getOwnPropertyDescriptor(steps,i)?.value;
      encoded.push(serialize(raw));
    } catch {
      // Defer rejection to this proof's charge to preserve cancellation and
      // work-limit precedence. Never read past the first malformed proof.
      break;
    }
  }
  return {count,encoded};
}

function check(input,steps,options,single) {
  const s=snapshot(input);
  const config=record(options,['context','maxWork','isCancelled']);
  const fail=(reason,work=0)=>({valid:false,reason,work});
  if(!s || !config) return fail('INVALID_INPUT');
  const {maxWork=MAX_WORK,isCancelled,context='ACTIVE'}=config;
  if(!contexts.includes(context) || !limit(maxWork,MAX_WORK) ||
    (isCancelled!==undefined && typeof isCancelled!=='function')) return fail('INVALID_INPUT');
  const budget=meter(maxWork,isCancelled);
  try {
    const submitted=capture(steps,maxWork);
    budget.charge();
    ensure(submitted);
    const copies=[];
    for(let i=0;i<submitted.count;i++) {
      budget.charge();
      ensure(i<submitted.encoded.length);
      copies.push(JSON.parse(submitted.encoded[i]));
    }
    const current=[...(context==='GIVENS'?s.givens:s.board)];
    const derived=[], conclusions=[];
    let clash=null, consistency='UNKNOWN';
    for(const [i,p] of copies.entries()) {
      budget.charge();
      const result=replayOne(p,s,context,current,derived,i,budget.charge);
      conclusions.push(result);
      const c=result.conclusion;
      if(c.kind==='ASSIGN' && context==='GIVENS') {
        const actual=s.board[c.cell], other=s.board.indexOf(c.value);
        if(actual && actual!==c.value) clash={cell:c.cell,actual,required:c.value};
        else if(other>=0 && other!==c.cell) clash={cell:other,actual:c.value,requiredCell:c.cell};
      }
      if(c.kind!=='ASSIGN' || clash) {
        ensure(i===copies.length-1);
        if(c.kind==='CONTRADICTION') consistency='CONTRADICTION_PROVED';
      } else if(!single) {
        current[c.cell]=c.value;
        derived[c.cell]={step:i,root:result.root};
      }
    }
    budget.charge();
    if(validateCompletion({n:s.n,board:current,givens:s.givens}).valid) consistency='WITNESSED';
    return {valid:true,conclusions,consistency,entryConflict:clash,board:current,work:budget.work};
  } catch(e) {
    return fail(e instanceof LimitError?e.message:'REJECTED',budget.work);
  }
}

export function checkProof(input,proof,options={}) {return check(input,[proof],options,true);}
export function checkTrace(input,steps,options={}) {return check(input,steps,options,false);}
