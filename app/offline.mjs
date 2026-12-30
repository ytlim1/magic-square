import {language,choose,t,x} from './locale.mjs';
import {revision} from './revision.mjs';
const by=id=>document.getElementById(id),sw=navigator.serviceWorker;
const scope=new URL('../',import.meta.url).href;
const script=new URL('sw.js',scope).href;
let state='pending',action='pending',stored=true,busy=false,sequence=0;
let available=false,checkedUntil=0,prepared=null,observed=null;
let checkpoint,saveStates;
function paintStatus(){
 let status=state;
 if(action==='reopen'){
  // SAVED is emitted only after the latest IndexedDB transaction commits.
  const states=saveStates();
  if(states.some(s=>!['FRESH','SAVED','SAVING','LOADING'].includes(s)))status='saveProblem';
  else if(states.some(s=>s==='SAVING'||s==='LOADING'))status='savingProgress';
 }
 by('offline').textContent=x[status]+(stored?'':' '+x.storage);
 by('offline').dataset.state=status;
}
export function saveChanged(){
 if(action==='reopen')paintStatus();
}
function paint(){
 document.documentElement.lang=language;
 document.title=t.title;
 by('language').value=language;
 by('langLabel').textContent=x.language;
 by('about').textContent=x.info;
 by('instructions').textContent=x.instructions;
 by('prepare').textContent=action==='reopen'?'':x[action];
 by('prepare').disabled=busy||action==='pending'||action==='upToDate';
 by('prepare').hidden=action==='reopen';
 by('version').textContent=x.revision+' '+revision+' · '+(matchMedia('(display-mode: standalone)').matches||navigator.standalone?x.installed:x.browser);
 paintStatus();
}
function show(status,button){
 if(button==='reopen'&&action!=='reopen')checkpoint();
 state=status;action=button;paint();
}
function verify(worker,repair=false){
 return new Promise((resolve,reject)=>{
  const c=new MessageChannel();
  const timer=setTimeout(()=>{c.port1.close();reject()},repair?30000:10000);
  c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data)};
  worker.postMessage(repair?'repair':'verify',[c.port2]);
 });
}
function installed(worker){
 return new Promise((resolve,reject)=>{
  function changed(){
   if(!['redundant','installed','activated'].includes(worker.state))return;
   worker.removeEventListener('statechange',changed);
   if(worker.state==='redundant')reject();else resolve();
  }
  worker.addEventListener('statechange',changed);changed();
 });
}
// The worker script is outside its own asset cache. Read only its revision,
// leaving installation and asset integrity checks to the browser and worker.
async function hasUpdate(){
 const r=await fetch(script,{cache:'no-store',redirect:'error',mode:'same-origin',signal:AbortSignal.timeout(15000)});
 if(!r.ok||r.url!==script)throw Error();
 const match=/^const revision="(8-013-[a-f0-9]{64})",assets=/.exec(await r.text());
 if(!match)throw Error();
 return match[1]!==revision;
}
function observe(r){
 if(r===observed)return;
 observed=r;
 r.addEventListener('updatefound',()=>{
  r.installing?.addEventListener('statechange',refresh);
  refresh();
 });
}
async function refresh(){
 if(busy)return;
 const id=++sequence;
 try{
  const r=await sw.getRegistration(scope);
  if(id!==sequence)return;
  if(r?.scope!==scope)return show('idle','enable');
  observe(r);
  if(r.installing){
   r.installing.addEventListener('statechange',refresh);
   return show('pending','pending');
  }
  if(r.waiting&&r.active){
   if(r.waiting===prepared)return show('update','reopen');
   return show('available','install');
  }
  const w=r.active;
  if(!w||w.scriptURL!==script)return show('failed','enable');
  if(w.state==='activating'){w.addEventListener('statechange',refresh,{once:true});return show('pending','pending')}
  const version=await verify(w);
  if(id!==sequence)return;
  if(!version)return show('failed','repair');
  if(version!==revision||sw.controller!==w)return show('reload','reopen');
  if(available)return show('available','install');
  if(navigator.onLine===false)checkedUntil=0;
  show('ready',Date.now()<checkedUntil?'upToDate':'check');
 }catch{if(id===sequence)show('failed','enable')}
}
async function run(){
 if(busy)return;
 const requested=action;
 busy=true;sequence++;checkedUntil=0;
 show('pending','pending');
 try{
  let r=await sw.getRegistration(scope);
  if(r?.scope!==scope){
   r=await sw.register(script,{scope,updateViaCache:'none'});
  }else if(requested==='check'&&!r.waiting&&!r.installing){
   available=await hasUpdate();
   if(!available)checkedUntil=Date.now()+15000;
  }else if(!r.waiting&&!r.installing){
   if(requested==='repair'&&r.active){
    if(!await verify(r.active,true))throw Error();
   }else await r.update();
  }
  if(r.installing)await installed(r.installing);
  if(requested==='install'){
   // Keep the current board running until all old windows close.
   const w=r.waiting;
   if(!w||w.scriptURL!==script||!await verify(w))throw Error();
   prepared=w;available=false;
  }
 }catch{
  busy=false;
  show(requested==='check'?'checkFailed':'failed',requested);
  return;
 }
 busy=false;
 await refresh();
 if(checkedUntil)setTimeout(refresh,15100);
}
paint();
export function init(redraw,commitTime,getSaveStates){
 checkpoint=commitTime;
 saveStates=getSaveStates;
 by('language').onchange=e=>{stored=choose(e.target.value);paint();redraw()};
 by('prepare').onclick=run;
 sw?.addEventListener('message',e=>{
  if(e.source===sw.controller&&e.data==='damaged'&&!busy){sequence++;show('failed','repair')}
 });
 for(const event of ['pageshow','offline','online','focus'])window.addEventListener(event,refresh);
 sw?.addEventListener('controllerchange',refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 setInterval(()=>{if(!document.hidden&&sw?.controller)refresh()},15000);
 refresh();
}
