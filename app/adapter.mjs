// Browser port of v3 pack validation. Hash the pinned bytes before parsing.
import {canonicalPuzzle,canonicalMask,canonicalSolution} from '../src/transforms.mjs';
import {validWitness} from '../src/witness.mjs';
export const PIN='093b92d102b5d934adb213e569053761131df99ed27bf11769759c4720f5b58f';
function requireData(ok){if(!ok)throw Error('INTEGRITY_ERROR')}
function integer(x,a,b){requireData(Number.isSafeInteger(x)&&x>=a&&x<=b)}
function keys(o,k){requireData(Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x)))}
function freeze(o){
  if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o)}
  return o;
}
function canonical(o){
  return JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}
const same=(a,b)=>canonical(a)===canonical(b);
async function hash(text){
  requireData(globalThis.isSecureContext!==false&&globalThis.crypto?.subtle);
  const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(data),v=>v.toString(16).padStart(2,'0')).join('');
}
const digest=x=>hash(canonical(x));
async function identities(n,givens,solution){
  return {oriented:await digest({givens,n,rulesVersion:rules}),puzzle:canonicalPuzzle(n,givens),
    mask:canonicalMask(n,givens.map(v=>+!!v)),family:canonicalSolution(n,solution)};
}
const schema=1,rules='normal-main-diagonal-v1',rubric='size-relative-v1',packId='magic-square-relative-v3';
const names=Array.from({length:6},(_,i)=>'order-'+(i+3)+'.json');
const tiers=['Easy','Medium','Hard','Expert'];
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const MAX_BYTES=1024*1024,MAX_RECORDS=164;
const validatedPacks=new WeakSet();
function parse(raw,max){
 requireData(typeof raw==='string'&&raw.length<=max&&/^[\x20-\x7e]*$/.test(raw));const x=JSON.parse(raw);
 requireData(canonical(x,max)===raw);return x;
}
function stats(records){
 const mask=new Set(),counts=new Set(),families=new Map();
 for(const r of records){mask.add(r.identities.mask);counts.add(r.givens.filter(v=>!v).length);families.set(r.identities.family,(families.get(r.identities.family)??0)+1);}
 return {masks:mask.size,blankCounts:[...counts].sort((a,b)=>a-b),families:families.size,concentration:[...families.values()].sort((a,b)=>b-a)};
}
export async function validatePack(rawManifest,inputFiles){
 try{
  requireData(typeof rawManifest==='string'&&rawManifest.length<=MAX_BYTES&&!/[^ -~]/.test(rawManifest));
  // Capture all six strings synchronously before Web Crypto yields.
  const descriptors=Object.getOwnPropertyDescriptors(inputFiles);
  requireData([Object.prototype,null].includes(Object.getPrototypeOf(inputFiles))&&Reflect.ownKeys(descriptors).length===6);
  let total=rawManifest.length;
  for(const name of names){
    const v=descriptors[name]?.value;
    requireData(typeof v==='string'&&(total+=v.length)<=MAX_BYTES&&!/[^ -~]/.test(v));
  }
  requireData(await hash(rawManifest)===PIN);
  const m=parse(rawManifest,MAX_BYTES);
  keys(m,['packId','version','schema','rules','rubric','minAppSchema','files','matrix','references','evidenceManifestDigest']);
  requireData(m.packId===packId&&m.version===3&&m.schema===schema&&m.rules===rules&&m.rubric===rubric&&m.minAppSchema===1&&hex(m.evidenceManifestDigest));
  requireData(Array.isArray(m.files)&&m.files.length===6&&Array.isArray(m.matrix)&&m.matrix.length===24&&Array.isArray(m.references)&&m.references.length<=MAX_RECORDS);
  const refs=new Map();for(const r of m.references){keys(r,['puzzleId','certificateId','evidenceDigest','ratingDigest']);requireData(Object.values(r).every(hex)&&!refs.has(r.puzzleId));refs.set(r.puzzleId,r);}
  const ids=new Set(),certIds=new Set(),orbits=new Set(),records=[];let bytes=rawManifest.length;
  for(let i=0;i<6;i++){
   const f=m.files[i],name=names[i];keys(f,['path','bytes','sha256']);
   requireData(f.path===name&&hex(f.sha256));integer(f.bytes,0,MAX_BYTES);bytes+=f.bytes;requireData(bytes<=MAX_BYTES);
   const content=descriptors[name].value;requireData(typeof content==='string'&&content.length<=MAX_BYTES&&content.length===f.bytes&&await hash(content)===f.sha256);
   const a=parse(content,MAX_BYTES);requireData(Array.isArray(a)&&a.length<=MAX_RECORDS&&records.length+a.length<=MAX_RECORDS);
   for(const r of a){
    keys(r,['schema','rules','rubric','puzzleId','puzzleDigest','n','givens','identities','certificateId','evidenceDigest','rating','solution']);
    keys(r.rating,['label','tier','rubric','ratingDigest']);keys(r.identities,['oriented','puzzle','mask','family']);
    // Original groups keep their certified ratings and shuffle order.
    const legacy=r.rating.label==='Easy'||(r.n>=7&&r.rating.label==='Hard');
    const expected=legacy?'structural-5d-v2':rubric;
    requireData(r.schema===schema&&r.rules===rules&&r.rubric===expected&&r.n===i+3&&r.rating.rubric===expected&&tiers.slice(0,3).includes(r.rating.label)&&r.rating.tier===tiers.indexOf(r.rating.label)+1&&hex(r.rating.ratingDigest));
    requireData(Array.isArray(r.givens)&&r.givens.includes(0)&&validWitness(r.n,r.solution,r.givens));
    const x=await identities(r.n,r.givens,r.solution);
    requireData(same(x,r.identities)&&r.puzzleId===x.oriented&&r.puzzleDigest===x.oriented&&!ids.has(r.puzzleId)&&!certIds.has(r.certificateId)&&!orbits.has(x.puzzle));
    const ref=refs.get(r.puzzleId);requireData(ref&&ref.certificateId===r.certificateId&&ref.evidenceDigest===r.evidenceDigest&&ref.ratingDigest===r.rating.ratingDigest&&hex(r.certificateId)&&hex(r.evidenceDigest)&&await digest({domain:'stage-5c-certificate-v1',evidenceDigest:r.evidenceDigest})===r.certificateId);
    ids.add(r.puzzleId);certIds.add(r.certificateId);orbits.add(x.puzzle);records.push(r);
   }
  }
  requireData(records.length===MAX_RECORDS&&refs.size===records.length&&records.length<=MAX_RECORDS);
  for(let i=0;i<m.matrix.length;i++){
   const x=m.matrix[i],n=3+Math.floor(i/4),tier=tiers[i%4],subset=records.filter(r=>r.n===n&&r.rating.label===tier);
   requireData(x.n===n&&x.tier===tier&&typeof x.available==='boolean'&&x.packedCount===subset.length&&typeof x.reason==='string');
   if(x.available){
    keys(x,['n','tier','available','reason','packedCount','masks','blankCounts','families','concentration']);
    requireData(tier!=='Expert'&&x.reason==='PROVISIONAL'&&subset.length>=(tier==='Easy'?12:6));
    const d=stats(subset);
    // The two new Lo Shu tiers have exactly three and two clues respectively.
    const loShu=n===3&&tier!=='Easy';
    requireData(loShu?same(d.blankCounts,[tier==='Medium'?6:7]):d.blankCounts.length>=3);
    requireData(same(d,{masks:x.masks,blankCounts:x.blankCounts,families:x.families,concentration:x.concentration})&&d.masks>=4&&d.families>=(n===3?1:3));
   }else{
    keys(x,['n','tier','available','reason','packedCount']);requireData(subset.length===0&&tier!=='Easy'&&(tier==='Expert'?x.reason==='UNAUTHORIZED_RULESET':['DIVERSITY_SHORTFALL','COUNT_SHORTFALL'].includes(x.reason)));
   }
  }
  const result=freeze({valid:true,records,manifest:m,bytes});validatedPacks.add(result);return result;
 }catch{return {valid:false,reason:'INVALID_PACK'};}
}
// Pure deterministic ordering; caller passes cursor, not persistent history.
// A new seed/session after exhaustion is an explicit caller choice.
export function selectPuzzle(validated,{n,tier,seed,cursor=0}){
 try{
  requireData(validatedPacks.has(validated));
  integer(n,3,8);integer(seed,1,0xffffffff);integer(cursor,0,MAX_RECORDS);requireData(tiers.includes(tier));
  const records=validated.records.filter(x=>x.n===n&&x.rating.label===tier).slice().sort((a,b)=>(a.puzzleId<b.puzzleId?-1:a.puzzleId>b.puzzleId?1:0));
  if(!records.length)return {status:'UNAVAILABLE'};
  if(cursor>=records.length)return {status:'EXHAUSTED',count:records.length};
  let s=seed>>>0;for(let i=records.length-1;i>0;i--){s=(Math.imul(s,1664525)+1013904223)>>>0;const j=s%(i+1);[records[i],records[j]]=[records[j],records[i]];}
  return freeze({status:'SELECTED',puzzle:records[cursor],nextCursor:cursor+1,count:records.length});
 }catch{return {status:'INVALID_INPUT'};}
}

export async function loadCatalogue(request=fetch){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
  let remaining=MAX_BYTES;
  async function read(name){
    const response=await request(new URL('../packs/'+name,import.meta.url),{signal:abort.signal,redirect:'error',cache:'no-store'});
    requireData(response.ok&&Number(response.headers.get('content-length'))<=remaining);
    const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
    let text='';
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      remaining-=value.byteLength;
      requireData(remaining>=0&&value.byteLength>0);
      text+=decoder.decode(value,{stream:true});
    }
    return text+decoder.decode();
  }
  try{
    const manifest=await read('manifest.json'),files={};
    requireData(await hash(manifest)===PIN);
    for(const name of names)files[name]=await read(name);
    return await validatePack(manifest,files);
  }catch{return {valid:false,reason:'INVALID_PACK'}}
  finally{clearTimeout(timer);abort.abort()}
}
