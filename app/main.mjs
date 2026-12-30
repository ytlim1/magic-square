import {study} from './learn.mjs';
import {tools} from './tools.mjs';
import {loadCatalogue} from './adapter.mjs';
import {sessions,meaningful,completion} from './controller.mjs';
import {Channel,openStore} from './storage.mjs';
import {active,clock,display} from './clock.mjs';
import {render,saving} from './ui.mjs';
import {t,x} from './locale.mjs';
import {init,saveChanged} from './offline.mjs';
const root=document.querySelector('#app'),live=document.querySelector('#live');
const form=()=>({n:3,help:'Full',tier:'Easy'});
const a={study:study(),page:'home',mode:'Play',forms:{Play:form(),Construct:form()},large:false,games:sessions(null)};
a.available=mode=>(mode==='Construct'||a.pack?.valid)&&!['INVALID','REFUSED','MIGRATION_FAILED'].includes(a.channels[mode].status);
let token=0,leaving=false,blurred=false;
const timer=clock();
const current=()=>a.games.get(a.mode);
a.blocked=()=>['CONFLICT','LOST','REFUSED','INVALID','MIGRATION_FAILED','UNVERIFIED'].includes(a.channels?.[a.mode]?.status);
let opener='';
a.tools=tools({current,page:()=>a.page,blocked:a.blocked,answer:s=>a.games.answer(s),
  update:p=>{
    // The reason and its expanded conclusion are one hint.
    if((p.proof&&!p.open)||p.status==='ANSWER'){
      if(a.games.dispatch(current(),'hintShown')==='OK')save();
    }
    const changing=p.status==='PREVIEW'&&document.activeElement?.id==='operation';
    draw();
    const region=root.querySelector('.advice');
    if(!region)return;
    live.textContent=region.querySelector('h2').textContent;
    const focus=changing?root.querySelector('#operation'):p.status==='PENDING'?root.querySelector('[data-id=stopHint]'):region;
    focus.focus({preventScroll:true});
    focus.scrollIntoView({block:'nearest'});
  }});
function eligible(){
  const s=current();
  return active(s,a.page,!leaving&&!document.hidden,!blurred&&document.hasFocus(),s&&completion(s).valid);
}
function sync(){timer.sync(eligible());tick()}
function tick(){
  const out=root.querySelector('#elapsed');
  if(out)out.textContent=display(timer.read(current().timer.elapsed));
}
function save(){
  a.channels[a.mode].save(a.games.export(a.mode));
}
function checkpoint(write=true){
  if(a.page!=='editor')return;
  const s=current(),elapsed=timer.read(s.timer.elapsed,true);
  if(elapsed!==s.timer.elapsed){
    a.games.dispatch(s,'elapsed',elapsed);
    if(write)save();
  }
  timer.sync(false);
}
function transition(){checkpoint();sync()}
function notify(){
  saveChanged();
  if(a.blocked()&&root.querySelector('.actions6')){a.tools.clear();draw()}
  const bar=root.querySelector('#saves');
  if(bar){const markup=saving(a);if(bar.dataset.last!==markup){bar.innerHTML=markup;bar.dataset.last=markup}}
}
root.addEventListener('click',async e=>{
  const id=e.target.closest('#saves button')?.dataset.id;
  if(!id)return;
  const [type,mode]=id.split('-');
  if(type==='retry')a.channels[mode].retry();
  if(type==='reload'&&confirm(t.reloadAsk))location.reload();
  if(type==='discard'&&confirm(t.discardAsk)){await a.channels[mode].discard();draw()}
});
let noticeTimer;
const stockSize=new ResizeObserver(entries=>{
  for(const {target} of entries){
    if(!target.isConnected)continue;
    const cue=target.parentElement.querySelector('.scrollCue');
    cue.hidden=target.scrollHeight<=target.clientHeight+1;
  }
});
function notice(message){
  clearTimeout(noticeTimer);
  live.textContent=message;
  live.className='notice';
  noticeTimer=setTimeout(()=>{live.className='sr';live.textContent=''},2200);
}
function draw(focus,nav=false){
  clearTimeout(noticeTimer);
  live.className='sr';
  const id=++token,s=a.games.get(a.mode),left=root.querySelector('.viewport')?.scrollLeft||0;
  const stockTop=nav?0:root.querySelector('.stock')?.scrollTop||0;
  document.body.classList.toggle('playing',a.page==='editor');
  document.body.classList.toggle('finished',a.page==='summary');
  if(s){a.large=s.large}
  stockSize.disconnect();
  root.innerHTML=render(a);tick();
  if(nav&&a.page==='summary')root.querySelector('.resultCard').classList.add('celebrate');
  const port=root.querySelector('.viewport');
  if(port){
    port.scrollLeft=left;
    const stock=root.querySelector('.stock');
    stock.scrollTop=stockTop;
    stockSize.observe(stock);
  }
  const target=focus==='help'?root.querySelector('#help'):root.querySelector('[data-id="'+focus+'"]');
  if(target&&!target.disabled)target.focus({preventScroll:true});
  else if(target?.disabled)port?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  if(nav){
    const h=root.querySelector('h1');h.tabIndex=-1;h.focus({preventScroll:true});scrollTo(0,0);
  }
  if(port){
    const selected=port.querySelector('[aria-pressed=true]')||port.querySelector('[tabindex="0"]');
    if(a.large&&s.cell!==null){
      const x=selected.getBoundingClientRect(),y=port.getBoundingClientRect();
      if(x.left<y.left+2)port.scrollLeft+=x.left-y.left-3;
      if(x.right>y.right-2)port.scrollLeft+=x.right-y.right+3;
    }
    if(focus==='more'||focus==='active')scrollTo(0,0);
    if(focus?.startsWith('cell-'))target?.scrollIntoView({block:'nearest',inline:'nearest'});
    live.textContent=root.querySelector('.feedback').textContent;
  }
  for(const b of root.querySelectorAll('button'))if(!b.closest('#saves,.study'))b.onclick=()=>{if(id===token)intent(b.dataset.id,current())};
  if(a.page==='learn'){
    a.study.bind(root,(key,message)=>{
      if(id!==token)return;
      draw(null,!key);
      const target=root.querySelector('[data-study="'+key+'"]');
      if(target){
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'nearest',inline:'nearest'});
      }
      if(message)root.querySelector('.result').textContent=message;
    },mode=>{if(id===token){if(a.available(mode))intent('setup-'+mode,current());else page('home')}});
  }
  const op=root.querySelector('#operation');
  if(op)op.onchange=()=>{if(id===token&&a.tools.get()?.status==='PREVIEW')a.tools.transform(op.value)};
  const help=root.querySelector('#help');
  if(help)help.onchange=()=>{if(id===token)command(current(),'help',help.value,'help')};
}
function page(p){a.more=false;if(a.page==='learn')a.study.open();a.tools.clear();checkpoint();a.page=p;a.message='';draw(null,true);sync()}
function command(s,type,value,focus){
  if(['stock','clear','digit','back','enter'].includes(type)&&s.cell===null)return notice(t.SELECT_FIRST);
  if(type!=='assisted')a.tools.clear();
  const persistent=['assisted','stock','enter','clear','undo','redo','reset','recover','enabled','paused','large','help'].includes(type);
  if(persistent&&s===current()){checkpoint(false);s=current()}
  const status=a.games.dispatch(s,type,value);
  if(persistent){
    if(status==='OK')save();
    sync();
  }
  a.message=status==='OK'?'':status;
  const next=a.games.get(a.mode);
  if(status==='OK'&&['stock','enter','assisted','redo'].includes(type)&&completion(next).valid)return page('summary');
  const placed=status==='OK'&&['stock','clear','enter'].includes(type);
  draw(placed?'cell-'+s.cell:focus);
  if(type==='select'&&s.givens[value])notice(t.FIXED_CLUE);
  else if(status!=='OK'&&t[status])notice(t[status]);
}
function intent(id,s){
  const [type,arg]=id.split('-');
  if(type==='more'){a.more=!a.more;return draw('more')}
  if(['cell','stock','clear','undo','redo','active','givens','reveal','preview'].includes(type))a.more=false;
  if(type==='learn'){a.study.open();return page('learn')}
  if(type==='active'||type==='givens'){opener=id;return a.tools.hint(type.toUpperCase())}
  if(type==='preview'){opener=id;return a.tools.transform('identity')}
  if(type==='reveal'){opener=id;return a.tools.reveal()}
  if(type==='consent')return a.tools.consent();
  if(type==='conclusion')return a.tools.conclude();
  if(type==='stopHint')return a.tools.cancel();
  if(type==='dismiss'){a.tools.clear();draw(a.page==='editor'&&opener!=='active'?'more':opener);return}
  if(type==='apply'){
    const ticket=a.tools.grant();
    if(ticket)command(s,'assisted',ticket,'more');
    return;
  }
  if(type==='home'||type==='homeLink')return page('home');
  if(type==='setup'||type==='resume'){
    if(a.page==='editor')checkpoint();
    a.mode=type==='setup'&&arg==='Play'&&!a.available('Play')?'Construct':arg;
    if(type==='setup'&&a.forms[a.mode].tier==='Expert')a.forms[a.mode].tier='Easy';
    return page(type==='setup'?'setup':'editor');
  }
  if(type==='next'&&a.page==='summary'&&completion(s).valid){
    if(a.blocked())return notice(x.blocked);
    if(a.games.canRecover(s.mode)&&!confirm(t.replaceAsk))return;
    const status=a.games.begin(s.mode,s.n,s.help,a.games.atEnd(s),s.tier);
    if(status!=='OK')return notice(t[status]||t.UNAVAILABLE);
    a.forms[s.mode]={n:s.n,help:s.help,tier:s.tier||'Easy'};
    save();return page('editor');
  }
  if(type==='summary'||type==='review')return page(type==='summary'?'summary':'editor');
  const f=a.forms[a.mode];
  if(a.page==='setup'){
    if(type!=='start'){
      if(type==='tier'){
        a.mode=arg==='Construct'?'Construct':'Play';
        a.forms[a.mode]={...f,tier:arg==='Construct'?'Easy':arg};
        a.message='';return draw(id);
      }
      f[type]=type==='n'?+arg:arg;a.message='';return draw(id);
    }
    if(s&&(a.games.canRecover(a.mode)||(meaningful(s)||s.timer.elapsed>0)&&completion(s).status!=='COMPLETE_VALID')&&!confirm(t.replaceAsk))return;
    const status=a.games.begin(a.mode,f.n,f.help,a.message==='EXHAUSTED',f.tier);
    if(status==='OK'){save();return page('editor')}
    a.message=status;return draw(id);
  }
  if(type==='recover'){
    if(confirm(t.recoverAsk)){a.more=false;command(s,'recover',true,'more')}
    return;
  }

  if(type==='fit'||type==='large')return command(s,'large',type==='large',id);
  if(type==='reset'){
    if((meaningful(s)||a.games.canRecover(s.mode)||s.timer.elapsed>0)&&!confirm(t.resetAsk))return;
    a.more=false;return command(s,type,true,'more');
  }
  command(s,type==='cell'?'select':type,+arg,id);
}
root.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&a.more){e.preventDefault();a.more=false;return draw('more')}
  if(e.key==='Escape'&&a.tools.get()){
    e.preventDefault();a.tools.clear();draw(opener);return;
  }
  if(a.page!=='editor'||e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==='SELECT')return;
  let s=a.games.get(a.mode);
  const grid=e.target.classList.contains('cell');
  const n=s.n,i=grid?Number(e.target.dataset.id.slice(5)):s.cell,k=e.key;
  if(k==='Escape'&&!s.draft||grid&&k==='Enter'&&!s.draft)return;
  if(grid&&k.startsWith('Arrow')){
    e.preventDefault();
    const v={ArrowLeft:i%n?i-1:i,ArrowRight:i%n<n-1?i+1:i,ArrowUp:i>=n?i-n:i,ArrowDown:i+n<n*n?i+n:i}[k];
    if(v!==undefined)command(s,'select',v,'cell-'+v);
    return;
  }
  const digit=/^[0-9]$/.test(k);
  const type=digit?'digit':({Backspace:'back',Escape:'cancel',Delete:'clear',Enter:'enter'})[k];
  if(!type||(k==='Enter'&&!grid&&['BUTTON','SUMMARY'].includes(e.target.tagName)))return;
  e.preventDefault();
  command(s,type,digit?+k:undefined,'cell-'+i);
});
root.textContent=t.restoring;
a.channels={};
let lost=false;
function unavailable(){
  lost=true;for(const channel of Object.values(a.channels))channel.lost();
}
const [pack,store]=await Promise.all([loadCatalogue(),openStore(unavailable).catch(()=>null)]);
a.pack=pack;a.games.setPack(pack);
await Promise.all(['Play','Construct'].map(async mode=>{
  const channel=a.channels[mode]=new Channel(mode,pack,store,notify);
  const data=await channel.restore();
  if(data){
    a.games.restore(mode,data);
    const {n,help,tier}=data.current;
    a.forms[mode]={n,help,tier:tier||'Easy'};
  }
}));
if(lost)unavailable();
draw();
document.addEventListener('visibilitychange',transition);
window.addEventListener('blur',()=>{blurred=true;checkpoint();tick()});
window.addEventListener('focus',()=>{blurred=false;transition()});
window.addEventListener('pagehide',()=>{leaving=true;a.tools.clear();draw();transition()});
window.addEventListener('pageshow',()=>{leaving=false;transition()});
// Checkpoint each newly displayed second while the game clock is running.
setInterval(()=>{
  if(a.page!=='editor'||!current()?.timer.enabled||!eligible())return;
  const {elapsed}=current().timer;
  if(Math.floor(timer.read(elapsed)/1000)>Math.floor(elapsed/1000))transition();
},250);
init(()=>{
 const value=root.querySelector('#prediction')?.value;
 const left=root.querySelector('.studyPort')?.scrollLeft;
 live.textContent='';
 draw();
 if(value!==undefined)root.querySelector('#prediction').value=value;
 if(left)root.querySelector('.studyPort').scrollLeft=left;
},transition,()=>Object.values(a.channels).map(channel=>channel.status));
