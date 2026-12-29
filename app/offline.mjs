import {language,choose,t,x} from './locale.mjs';
import {revision} from './revision.mjs';
const by=id=>document.getElementById(id),sw=navigator.serviceWorker;
let state='idle',waiting=false,sequence=0,stored=true;
function paint(){
 document.documentElement.lang=language;
 document.title=t.title;
 by('language').value=language;
 by('langLabel').textContent=x.language;
 by('about').textContent=x.info;
 by('instructions').textContent=x.instructions;
 by('prepare').textContent=x.prepare;
 by('version').textContent=x.revision+' '+revision+' · '+(matchMedia('(display-mode: standalone)').matches||navigator.standalone?x.installed:x.browser);
 by('offline').textContent=x[state]+(waiting?' · '+x.update:'')+(stored?'':' '+x.storage);
 by('offline').dataset.state=state;
}
paint();
export function init(redraw){
 by('language').onchange=e=>{stored=choose(e.target.value);paint();redraw()};
 const scope=new URL('../',import.meta.url).href;
 async function verify(repair=false){
  const id=++sequence;
  const current=sw?.controller;
  try{
   if(!sw||!isSecureContext)throw Error();
   const r=await sw.getRegistration(scope);
   if(id!==sequence)return;
   if(!r||r.scope!==scope){state='idle';waiting=false;return}
   waiting=!!r.waiting;
   if(!current||current!==r.active||current.scriptURL!==scope+'sw.js'){
    state=r.active?'reload':r.installing?'pending':'failed';return
   }
   const value=await new Promise((resolve,reject)=>{
    const c=new MessageChannel();
    const timer=setTimeout(()=>{c.port1.close();reject()},repair?30000:10000);
    c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data)};
    current.postMessage(repair?'repair':'verify',[c.port2]);
   });
   if(id===sequence)state=value===revision&&current===sw.controller&&current.state==='activated'?'ready':'failed';
  }catch{if(id===sequence)state='failed'}
  finally{if(id===sequence)paint()}
 }
 by('prepare').onclick=async()=>{
  sequence++;state='pending';paint();
  try{
   const old=await sw.getRegistration(scope);
   const r=await sw.register('./sw.js',{scope,updateViaCache:'none'});
   if(old?.scope===scope&&!r.installing)await r.update();
   const w=r.installing;
   if(w)await new Promise((resolve,reject)=>{
    function changed(){
     if(w.state==='redundant')reject();
     if(w.state==='activated'||(w.state==='installed'&&r.active))resolve();
    }
    w.addEventListener('statechange',changed);changed();
   });
   await verify(true);
  }catch{sequence++;state='failed';paint()}
 };
 sw?.addEventListener('message',e=>{if(e.source===sw.controller&&e.data==='damaged'){sequence++;state='failed';paint()}});
 for(const event of ['pageshow','offline','online','focus'])window.addEventListener(event,()=>verify());
 sw?.addEventListener('controllerchange',()=>verify());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify()});
 setInterval(()=>{if(!document.hidden&&state!=='pending'&&sw?.controller)verify()},15000);
 verify();
}
