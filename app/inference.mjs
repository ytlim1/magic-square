import {deduce} from '../src/deduction.mjs';
import {snapshot,serialize,MAX_WORK,MAX_BYTES,fingerprint,limit} from '../src/proof-wire.mjs';
export const RESPONSE=MAX_BYTES+2048;
export const WORK=250000;
export function task(s,context,token,maxWork=WORK){
  const input=snapshot({n:s.n,board:s.board,givens:s.givens});
  if(!input||!['ACTIVE','GIVENS'].includes(context)||!limit(maxWork,MAX_WORK)||
    typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token))throw Error('INVALID_INPUT');
  return Object.freeze({input,context,token,maxWork});
}
// The worker never receives a session, certificate or solution.
export function infer(request,options={}){
  const {input,context,token,maxWork}=request;
  const result=deduce(input,{...options,context,maxWork});
  const {proof,status,entryConflict,consistency}=result;
  if(result.steps.length!==(proof?1:0)||proof&&result.steps[0]!==proof)throw Error('VERIFICATION_FAILED');
  if(proof)serialize(proof);
  return serialize({token,context,source:fingerprint(input,context),proof,status,entryConflict,consistency},RESPONSE);
}
