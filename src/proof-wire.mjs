// Shared input/wire mechanics only. No inference rules or proof evaluation.
import {decodeBoard} from './core.mjs';

export const MAX_BYTES=32768, MAX_NODES=100, MAX_WORK=5000000;
export const contexts=['ACTIVE','GIVENS'];
Object.freeze(contexts);

export function record(x,keys) {
  if (!x || typeof x!=='object' || ![Object.prototype,null].includes(Object.getPrototypeOf(x))) return null;
  const out=Object.create(null);
  for (const k of Reflect.ownKeys(x)) {
    const d=Object.getOwnPropertyDescriptor(x,k);
    if (!keys.includes(k) || !Object.hasOwn(d,'value') || d.value===undefined) return null;
    out[k]=d.value;
  }
  return out;
}

export function snapshot(input) {
  const s=record(input,['n','board','givens']);
  if (!s || !Number.isInteger(s.n) || s.n<3 || s.n>8) return null;
  for (const k of ['board','givens']) {
    const a=s[k];
    if (!Array.isArray(a) || a.length!==s.n*s.n) return null;
    s[k]=Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,i)?.value);
  }
  return decodeBoard(s).snapshot??null;
}

// Reversible, exact binding, with no digest collision or locale dependency.
export function fingerprint(s,context) {
  return ['ms-hint-v1',context,s.n,s.givens.join(','),s.board.join(',')].join('|');
}

export function limit(x,max) {return Number.isSafeInteger(x) && x>=0 && x<=max;}

export function meter(maxWork,isCancelled) {
  let work=0;
  const stop=reason=>{throw new LimitError(reason);};
  function charge() {
    if (isCancelled) {
      let flag;
      try {flag=isCancelled();} catch {stop('ADAPTER_ERROR');}
      if (typeof flag!=='boolean') stop('ADAPTER_ERROR');
      if (flag) stop('CANCELLED');
    }
    if (work>=maxWork) stop('BUDGET_EXHAUSTED');
    work++;
  }
  return {charge,get work(){return work;}};
}
export class LimitError extends Error {}

// Canonical ASCII JSON. Validate hostile shapes before recursion or stringification.
// Reject accessors, non-data keys, cycles, holes and values outside the wire subset.
export function serialize(value, cap=MAX_BYTES) {
  let bytes=0;
  const stack=new Set();
  function check(ok) {if (!ok) throw new TypeError('INVALID_WIRE');}
  function emit(s) {bytes+=s.length; check(bytes<=cap); return s;}
  function visit(x,depth) {
    check(depth<=12);
    if (typeof x==='string') {
      check(x.length<=1024 && /^[ -~]*$/.test(x));
      return emit(JSON.stringify(x));
    }
    if (x===null || typeof x==='boolean' || Number.isSafeInteger(x)) return emit(String(x));
    check(x && typeof x==='object' && !stack.has(x));
    stack.add(x);
    const array=Array.isArray(x);
    if (array) check(x.length<=MAX_NODES);
    else check([Object.prototype,null].includes(Object.getPrototypeOf(x)));
    const keys=Reflect.ownKeys(x);
    check(keys.length<=(array?MAX_NODES+1:32));
    if (array) {
      check(keys.length===x.length+1 && keys.pop()==='length');
      check(keys.every((k,i)=>k===String(i)));
    } else {
      check(keys.every(k=>typeof k==='string' && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(k)));
      keys.sort();
    }
    let text=emit(array?'[':'{');
    for (const [i,key] of keys.entries()) {
      const d=Object.getOwnPropertyDescriptor(x,key);
      check(d.enumerable && Object.hasOwn(d,'value'));
      if (i) text+=emit(',');
      if (!array) text+=emit(JSON.stringify(key)+':');
      text+=visit(d.value,depth+1);
    }
    stack.delete(x);
    return text+emit(array?']':'}');
  }
  return visit(value,0);
}
