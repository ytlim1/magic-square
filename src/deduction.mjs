import {getLines,magicConstant,validateCompletion} from './core.mjs';
import {contexts,fingerprint,limit,LimitError,MAX_BYTES,MAX_NODES,MAX_WORK,
  meter,record,snapshot} from './proof-wire.mjs';

const rules=Object.freeze(['LINE_SINGLE','INVENTORY_LAST','ORDER3_CENTER',
  'LINE_BOUND_CONFLICT','LINE_LAST_CONFLICT','ORDER3_CENTER_CONFLICT',
  'CANDIDATE_BOUND','PAIR_SUPPORT','DOMAIN_SINGLE','EMPTY_DOMAIN']);
export function getRules() {return rules.map(ruleId=>({ruleId,ruleVersion:1}));}

const sum=a=>a.reduce((s,v)=>s+v,0);
function bounds(pool,k) {
  return {lower:sum(pool.slice(0,k)),upper:sum(pool.slice(pool.length-k))};
}
const outside=(x,b)=>x<b.lower || x>b.upper;
const assign=(cell,value)=>({kind:'ASSIGN',cell,value});
const contradiction=()=>({kind:'CONTRADICTION'});
function rule(ruleId,conclusion,evidence) {return {ruleId,conclusion,evidence};}

function conflict(source,context,c) {
  if (context!=='GIVENS' || c.kind!=='ASSIGN') return null;
  const actual=source.board[c.cell];
  if (actual && actual!==c.value) return {cell:c.cell,actual,required:c.value};
  const other=source.board.indexOf(c.value);
  if (other>=0 && other!==c.cell) return {cell:other,actual:c.value,requiredCell:c.cell};
  return null;
}

function examine(source,context,board,charge,prefer) {
  const {n}=source, target=magicConstant(n);
  const pool=[], blanks=[];
  for(let i=0;i<board.length;i++) {
    if (!board.includes(i+1)) pool.push(i+1);
    if (!board[i]) blanks.push(i);
  }
  const make=(root,prior=[])=>({root,prior,pool});
  const proposed=[];
  if(n===3) {
    if ((board[4] && board[4]!==5) || (!board[4] && !pool.includes(5))) {
      return make(rule('ORDER3_CENTER_CONFLICT',contradiction(),{center:board[4],fiveAt:board.indexOf(5)}));
    }
  }
  if (pool.length===1) proposed.push(make(rule('INVENTORY_LAST',assign(blanks[0],pool[0]),{})));
  const incident=board.map(()=>[]);
  for(const {lineId,indices} of getLines(n)) {
    charge();
    const open=indices.filter(i=>!board[i]);
    const residual=target-sum(indices.map(i=>board[i]));
    const ev={lineId,residual,empty:open.length};
    if(open.length===1) {
      if(!pool.includes(residual)) return make(rule('LINE_LAST_CONFLICT',contradiction(),ev));
      proposed.push(make(rule('LINE_SINGLE',assign(open[0],residual),ev)));
    } else {
      const b=bounds(pool,open.length);
      if(outside(residual,b)) return make(rule('LINE_BOUND_CONFLICT',contradiction(),{...ev,...b}));
    }
    for(const i of open) incident[i].push(ev);
  }
  if(!pool.length) return null;
  if(n===3 && !board[4]) proposed.push(make(rule('ORDER3_CENTER',assign(4,5),{})));

  let firstCut;
  // Inspect every domain before returning any positive advice.
  for(const cell of blanks) {
    const cuts=[], survivors=[];
    for(const value of pool) {
      const rest=pool.filter(v=>v!==value);
      let cut;
      for(const ev of incident[cell]) {
        charge();
        const need=ev.residual-value;
        const conclusion={kind:'ELIMINATE',cell,value};
        if(ev.empty===2) {
          if (!rest.includes(need)) cut=rule('PAIR_SUPPORT',conclusion,{...ev,partner:need});
        } else {
          const b=bounds(rest,ev.empty-1);
          if(outside(need,b)) cut=rule('CANDIDATE_BOUND',conclusion,{...ev,...b});
        }
        if(cut) break;
      }
      if(cut) {
        cuts.push(cut);
        firstCut??=make(cut);
      } else survivors.push(value);
    }
    if(!survivors.length) return make(rule('EMPTY_DOMAIN',contradiction(),{cell}),cuts);
    if(survivors.length===1) proposed.push(make(rule('DOMAIN_SINGLE',assign(cell,survivors[0]),{cell}),cuts));
  }
  const clash=proposed.find(p=>conflict(source,context,p.root.conclusion));
  if(clash) return clash;
  if(prefer==='ELIMINATE' && firstCut) return firstCut;
  return proposed[0]??firstCut??null;
}

function packageStep(source,context,board,derived,step,choice,charge) {
  const nodes=[];
  let scope='GIVENS_ONLY';
  board.forEach((value,cell)=>{
    if(!value) return;
    charge();
    const kind=derived.has(cell)?'DERIVED':source.givens[cell]?'GIVEN':'PLAYER';
    if(kind==='PLAYER') scope='PLAYER_CONDITIONAL';
    const fact={id:'f'+cell,kind,cell,value};
    if(kind==='DERIVED') fact.from=derived.get(cell);
    nodes.push(fact);
  });
  nodes.push({id:'i',kind:'INVENTORY',premiseIds:nodes.map(f=>f.id),available:choice.pool});
  const refs=[];
  for(const part of [...choice.prior,choice.root]) {
    charge();
    const id='s'+refs.length;
    const {ruleId,conclusion,evidence}=part;
    const args={...conclusion,...evidence};
    const premiseIds=part===choice.root?['i',...refs]:['i'];
    nodes.push({id,ruleId,ruleVersion:1,premiseIds,conclusion,evidence,
      explain:{messageKey:'hint.'+ruleId,args}});
    refs.push(id);
  }
  const proof={schemaVersion:1,proofVersion:1,ruleSetVersion:'elementary-1',context,step,
    sourceFingerprint:fingerprint(source,context),scope,nodes,roots:[refs.at(-1)]};
  const bytes=JSON.stringify(proof).length;
  if(nodes.length>MAX_NODES || bytes>MAX_BYTES) throw new LimitError('PROOF_TOO_LARGE');
  return {proof,bytes};
}

function execute(input,options,single) {
  const s=snapshot(input);
  const config=record(options,single?['context','maxWork','isCancelled','prefer']:
    ['context','maxWork','isCancelled','maxSteps']);
  const invalid={status:'INVALID_INPUT',consistency:'UNKNOWN',steps:[]};
  if(!s || !config) return invalid;
  const {context='ACTIVE',maxWork=MAX_WORK,maxSteps=65,isCancelled,prefer='ASSIGN'}=config;
  if(!contexts.includes(context) || !limit(maxWork,MAX_WORK) || !limit(maxSteps,65) ||
    (isCancelled!==undefined && typeof isCancelled!=='function') ||
    !['ASSIGN','ELIMINATE'].includes(prefer)) return invalid;
  const budget=meter(maxWork,isCancelled);
  const board=[...(context==='GIVENS'?s.givens:s.board)], derived=new Map(), steps=[];
  const metrics={rules:{},placements:0,eliminations:0,maxProofBytes:0,maxNodes:0};
  function finish(status,entryConflict=null) {
    const consistency=status==='COMPLETE_VALID'?'WITNESSED':
      status==='CONTRADICTION'?'CONTRADICTION_PROVED':'UNKNOWN';
    return {status,consistency,context,steps,entryConflict,board,
      metrics:{...metrics,work:budget.work,traceLength:steps.length,unresolved:board.filter(v=>!v).length}};
  }
  try {
    while(true) {
      budget.charge();
      if(!board.includes(0) && validateCompletion({n:s.n,board,givens:s.givens}).valid) {
        return finish('COMPLETE_VALID');
      }
      if(steps.length>=maxSteps) return finish('BUDGET_EXHAUSTED');
      const next=examine(s,context,board,budget.charge,prefer);
      if(!next) return finish('STALLED');
      const {proof,bytes}=packageStep(s,context,board,derived,steps.length,next,budget.charge);
      budget.charge();
      steps.push(proof);
      metrics.maxProofBytes=Math.max(metrics.maxProofBytes,bytes);
      metrics.maxNodes=Math.max(metrics.maxNodes,proof.nodes.length);
      for(const node of proof.nodes) if(node.ruleId) {
        metrics.rules[node.ruleId]=(metrics.rules[node.ruleId]??0)+1;
        if(node.conclusion.kind==='ELIMINATE') metrics.eliminations++;
      }
      const c=next.root.conclusion;
      if(c.kind==='CONTRADICTION') return finish('CONTRADICTION');
      const clash=conflict(s,context,c);
      if(clash) return finish('ENTRY_CONFLICT',clash);
      if(single) return finish('DEDUCTION');
      if(c.kind==='ELIMINATE') return finish('STALLED');
      board[c.cell]=c.value;
      derived.set(c.cell,{step:proof.step,root:proof.roots[0]});
      metrics.placements++;
    }
  } catch(e) {
    if(!(e instanceof LimitError)) throw e;
    return finish(e.message);
  }
}

export function deduce(input,options={}) {
  const result=execute(input,options,true);
  return {...result,proof:result.steps[0]??null};
}
export function trace(input,options={}) {return execute(input,options,false);}
