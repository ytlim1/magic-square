import {constructSquare,getSupportedMethods} from '../src/construction.mjs';
import {validateCompletion,magicConstant} from '../src/core.mjs';
import {canonicalSolution,transformSquare,getSupportedTransforms} from '../src/transforms.mjs';
import {deduce} from '../src/deduction.mjs';
import {checkProof} from '../src/proof-checker.mjs';

function requireTrue(ok){if(!ok)throw Error('INVALID_LESSON')}
function freeze(x){
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
   for(const v of Object.values(x))freeze(v);
   Object.freeze(x);
 }
 return x;
}
const seq=n=>Array.from({length:n},(_,i)=>i);
const blank=n=>Array(n*n).fill(0);
const solution=(n,id)=>constructSquare(n,id).board;
export const valid=(n,board)=>validateCompletion({n,board,givens:blank(n)}).valid;
export const choices=freeze({
 L01:[['normal',3]],L02:[['lo',3]],
 L03:[3,5,7].map(n=>['G01',n]),L04:[['G02',4],['G02',8],['durer',4]],
 L05:[['G03',6],['G04',6]],L06:[['G05',5],['G05',7],['G06',4],['G06',6],['G06',8]],
 L07:[['orbit',4]],L08:[['reason',3],['stall',4]],L09:seq(6).map(i=>['practice',3+i])
});
// Only fixed examples enter the browser. Compare against the expected shape without invoking accessors.
function exact(x,ref){
 if(!ref||typeof ref!=='object')return Object.is(x,ref);
 if(!x||typeof x!=='object'||Object.getPrototypeOf(x)!==Object.getPrototypeOf(ref))return false;
 const keys=Reflect.ownKeys(ref);
 if(Array.isArray(ref)&&x.length!==ref.length||Reflect.ownKeys(x).length!==keys.length)return false;
 return keys.every(k=>{
   const d=Object.getOwnPropertyDescriptor(x,k);
   return d&&Object.hasOwn(d,'value')&&d.enumerable===Object.prototype.propertyIsEnumerable.call(ref,k)&&exact(d.value,ref[k]);
 });
}
function options(n,id){
 if(id==='G05')return {P:[1,0,...seq(n).slice(2)],Q:seq(n)};
 if(id==='G06')return {source:solution(n,n===6?'G03':'G02'),pi:seq(n).map(i=>i<2||i>=n-2?i^1:i)};
 return {};
}
export function lesson(code,id,n,...provided){
 requireTrue(typeof code==='string'&&Object.hasOwn(choices,code)&&choices[code].some(([k,m])=>k===id&&m===n));
 const params=options(n,id);
 requireTrue(!provided.length||provided.length===1&&exact(provided[0],params));
 const frames=[],N=n*n,all=seq(N),seed=solution(3,'G01');
 let b=blank(n);
 // A question belongs to the displayed snapshot and anticipates the following operation.
 function add(type,key,args=[],quiz=null,marks=[],annotation=[]){
   requireTrue(frames.length<128&&b.length===N&&all.every(i=>Number.isInteger(b[i])&&b[i]>=0&&b[i]<=N));
   if(type==='final')requireTrue(valid(n,b));
   const prev=frames.at(-1)?.board||blank(n);
   const changed=all.filter(i=>prev[i]!==b[i]);
   frames.push(freeze({index:frames.length,type,key,args,board:[...b],changed,marks:[...marks],annotation:[...annotation],quiz}));
 }
 const ask=(key,answer,...args)=>({key,answer,args});
 if(id==='normal'){
   b=[8,1,6,3,5,7,4,9,2];add('example','total',[3,magicConstant(3)],ask('constant',260,8));
   b=[3,5,7,8,1,6,4,9,2];add('invalid','semi',[],ask('sum',6),[0,4,8]);
   b=Array(9).fill(5);add('invalid','repeat',[],ask('distinct',1));
   b=[8,1,6,3,5,7,4,9,2];add('final','constants',seq(6).map(i=>magicConstant(i+3)));
 }else if(id==='lo'){
   b=[8,1,6,3,0,7,4,9,2];add('partial','center',[],ask('center',5),[4]);
   b[4]=5;b[8]=0;add('partial','opposite',[],ask('opposite',2,8),[0,8]);
   for(const op of getSupportedTransforms().slice(0,8)){
     b=transformSquare(3,seed,op);add('final','even',[op]);
   }
 }else if(id==='G01'){
   let r=0,c=(n-1)/2,move='first';
   for(let v=1;v<=N;v++){
     add(v===1?'blank':'partial',move,[v],ask('position',10*(r+1)+c+1,v));
     b[n*r+c]=v;
     const y=(r+n-1)%n,x=(c+1)%n;
     if(b[n*y+x]){r=(r+1)%n;move='blocked'}
     else{move=!r||c===n-1?'wrap':'diagonal';r=y;c=x}
   }
   add('final','done',[magicConstant(n)]);
 }else if(id==='G02'){
   const mask=all.filter(i=>{const r=Math.floor(i/n)%4,c=i%4;return r===c||r+c===3});
   for(let r=0;r<n;r++){
     add(r?'partial':'blank','fill',[r+1],ask('rowStart',n*r+1,r+1));
     for(let j=0;j<n;j++)b[n*r+j]=n*r+j+1;
   }
   add('mask','mask',[N+1],ask('complement',N,N+1,1),mask);
   for(const i of mask)b[i]=N+1-b[i];
   add('final','done',[magicConstant(n)]);
 }else if(id==='durer'){
   b=[16,3,2,13,5,10,11,8,9,6,7,12,4,15,14,1];
   add('example','engraving',[],ask('year',1514),[13,14]);add('final','alternative');
 }else if(id==='G03'){
   for(const [j,offset] of [0,18,27,9].entries()){
     add(j?'partial':'blank','copy',[j+1,offset,seed.join(' ')],ask('offset',8+offset,offset));
     seed.forEach((v,k)=>b[(j>>1)*18+(j%2)*3+6*Math.floor(k/3)+k%3]=v+offset);
   }
   for(const i of [0,7,12]){
     add('swap','exchange',[Math.floor(i/6)+1,i%6+1,Math.floor(i/6)+4],ask('swapValue',b[i+18]),[i,i+18]);
     [b[i],b[i+18]]=[b[i+18],b[i]];
   }
   add('final','balanced');
 }else if(id==='G04'){
   for(let k=1;k<=9;k++){
     const p=seed.indexOf(k),i=12*Math.floor(p/3)+2*(p%3),t='LLLLULULU'[p];
     const digits=t==='L'?[4,1,2,3]:[1,4,2,3],cells=[i,i+1,i+6,i+7],base=4*(k-1);
     add(k===1?'blank':'partial','tile',[k,t,base,digits.join(' ')],ask('tile',base+digits[0]),cells);
     cells.forEach((cell,j)=>b[cell]=base+digits[j]);
   }
   add('final','done',[111]);
 }else if(id==='G05'){
   const {P,Q}=params;
   const high=all.map(i=>P[(Math.floor(i/n)+2*(i%n))%n]),low=all.map(i=>Q[(2*Math.floor(i/n)+i%n)%n]);
   add('digits','high',[n,P.join(', ')],ask('low',0),[],high);
   add('digits','low',[n,Q.join(', ')],ask('combine',n+1,n,1,0),[],low);
   b=high.map((v,i)=>n*v+low[i]+1);
   add('final','combine',[n,b[0],b[N-1],b[0]+b[N-1],N+1],ask('pair',b[0]+b[N-1]),[0,N-1]);
 }else if(id==='G06'){
   const {source,pi}=params;b=[...source];
   add('example','rows',[pi.join(', ')],ask('source',pi[0]+1));
   b=pi.flatMap(y=>source.slice(y*n,y*n+n));
   add('intermediate','columns',[pi.join(', ')],ask('columnValue',b[pi[0]]),[0,pi[0]]);
   b=b.map((_,i)=>source[n*pi[Math.floor(i/n)]+pi[i%n]]);
   add('final','mirror',[n]);
 }else if(id==='orbit'){
   const original=solution(4,'G02');
   for(const op of getSupportedTransforms()){
     b=transformSquare(4,original,op);
     requireTrue(canonicalSolution(4,b)===canonicalSolution(4,original));
     add('final','orbit',[op],ask('complement',17-b[0],17,b[0]),[0]);
   }
 }else if(id==='reason'){
   b=[2,7,0,0,0,0,0,0,0];
   const input={n,board:b,givens:[2,0,0,0,0,0,0,0,0]};
   const proof=deduce(input,{context:'ACTIVE',maxWork:250000}).proof;
   const checked=checkProof(input,proof,{context:'ACTIVE',maxWork:100000});
   requireTrue(checked.valid&&checked.conclusions[0].conclusion.value===6&&checked.conclusions[0].conclusion.cell===2);
   add('partial','residual',[],ask('incoming',6),[2]);b[2]=6;
   add('partial','inventory',[],ask('partner',4),[3,6]);
   add('partial','pairs',[],ask('countPairs',2));
   b=[6,1,8,0,0,0,0,0,0];add('partial','guess',[],ask('unique',0));
 }else if(id==='stall'){
   b=blank(4);requireTrue(deduce({n:4,board:b,givens:blank(4)},{context:'ACTIVE',maxWork:250000}).status==='STALLED');
   add('blank','stall',[],ask('impossible',0));
 }else add('practice','practice',[magicConstant(n)]);
 if(id.startsWith('G')){
   requireTrue(getSupportedMethods(n).includes(id));
   const expected=constructSquare(n,id,params);
   requireTrue(expected.version==='1.0.0'&&frames.at(-1).type==='final'&&exact(b,expected.board));
 }
 return freeze({code,id,n,params,frames});
}
export function verifyTrace(x,code,id,n){
 try{return exact(x,lesson(code,id,n))}catch{return false}
}
