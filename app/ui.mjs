import {words,x} from './locale.mjs';
import {controls} from './tool-panel.mjs';
import {t} from './locale.mjs';
import {levels,view} from './controller.mjs';
const btn=(id,label,attr='')=>'<button type="button" data-id="'+id+'" '+attr+'>'+label+'</button>';
const logo='<span class="logo" aria-hidden="true">'+('<i></i>'.repeat(9))+'</span>';
const art='<div class="art" aria-hidden="true"><div class="sun"></div><div class="tiles">'+
  [8,'',6,'',5,'',4,'',2].map(v=>'<b>'+v+'</b>').join('')+'</div></div>';
const sizes=[3,4,5,6,7,8],size=n=>n+' × '+n;
const modes=['Play','Construct'];
const options=(list,current)=>list.map(x=>'<option '+(x===current?'selected':'')+' value="'+x+'">'+t[x]+'</option>').join('');
const group=(name,title,values,current,allow=()=>true)=>'<fieldset><legend>'+title+'</legend><div class="choices '+name+'">'+values.map(x=>
  btn(name+'-'+x,(typeof x==='number'?size(x):t[x])+(!allow(x)?'<small>'+t.unavailable+'</small>':''),
    'aria-pressed="'+(x===current)+'" '+(allow(x)?'':'disabled'))).join('')+'</div></fieldset>';
function home(a){
  return '<section class="hero"><div><p class="eyebrow">01 — 64 &nbsp; / &nbsp; 3 × 3 – 8 × 8</p><h1>'+t.intro+'</h1><p>'+t.rules+'</p></div>'+art+'</section>'+
  '<section class="cards">'+modes.map((mode,i)=>{
    const s=a.games?.get(mode);
    return '<article><span class="symbol" aria-hidden="true">'+(i?'＋':'◩')+'</span><h2>'+t[mode]+'</h2><p>'+(i?t.buildInfo:t.playInfo)+'</p>'+
      (s?btn('resume-'+mode,t.resume+' · '+size(s.n)+' →','class="primary"'):'')+
      btn('setup-'+mode,(s?t.setup:t[mode])+' →',(s?'':'class="primary" ')+((!i&&!a.pack?.valid)||['INVALID','REFUSED','MIGRATION_FAILED'].includes(a.channels[mode].status)?'disabled':''))+'</article>';
  }).join('')+'<article class="learnCard"><h2>'+words.title+'</h2><p>'+words.intro+'</p>'+btn('learn',words.open,'class="primary"')+'</article></section>'+(!a.pack?.valid?'<p role="status">'+(a.pack?t.failed:t.loading)+'</p>':'');
}
function setup(a){
  const play=a.mode==='Play',f=a.forms[a.mode];
  const allow=tier=>a.pack.manifest.matrix.some(x=>x.n===f.n&&x.tier===tier&&x.available);
  return '<section class="setup panel"><h1>'+t[a.mode]+'</h1>'+group('n',t.order,sizes,f.n)+
    (play?group('tier',t.difficulty,['Easy','Medium','Hard','Expert'],f.tier,allow)+'<p>'+t.provisional+'</p>':'')+
    group('help',t.assistance,levels,f.help)+'<p>'+t.explain+'</p><p role="status">'+(t[a.message]||'')+'</p>'+
    btn('start',(a.message==='EXHAUSTED'?t.newSequence:play?t.start:t.build)+' →','class="primary" '+(play&&!allow(f.tier)?'disabled':''))+'</section>';
}
function board(s,v,large){
  const n=s.n, line=(i,label)=>{
    const r=v.rails[i],content=r?.sum??(r?.correct?'✓':'');
    return '<span class="rail '+(r?.correct?'good':'')+'" '+(content!==''?'aria-label="'+label+' '+content+(r.correct?' '+t.correct:'')+'"':'')+'>'+content+'</span>';
  };
  const cells=s.board.map((x,i)=>{
    const y=Math.floor(i/n)+1,c=i%n+1,g=s.givens[i],selected=i===s.cell;
    const label=t.row+' '+y+', '+t.col+' '+c+', '+(x||t.empty)+', '+(g?t.fixed:t.editable);
    return btn('cell-'+i,x||'','class="cell '+(g?'given':'')+'" tabindex="'+(selected?0:-1)+'" aria-pressed="'+selected+'" aria-label="'+label+'"')+
      (c===n?line(y-1,t.row+' '+y):'');
  }).join('');
  return '<div class="viewport"><div role="group" aria-label="'+size(n)+' '+t.title+'" class="grid '+(large?'large':'')+'" style="--n:'+n+'">'+cells+
    s.board.slice(0,n).map((_,i)=>line(n+i,t.col+' '+(i+1))).join('')+'</div></div>'+
    '<div class="legend">'+(s.mode==='Play'?'<span>◆ '+t.givenKey+'</span>':'')+
    (v.rails.slice(-2).some(Boolean)?'<span>'+t.diagonals+' ↘ '+line(2*n,t.main)+' ↙ '+line(2*n+1,t.other)+'</span>':'')+'</div>';
}
export function saving(a){
  if(a.page==='learn')return (a.pack?.valid?'':'<p>'+t.failed+'</p>')+modes.map(m=>{const k=a.channels[m].status;return ['FRESH','SAVED'].includes(k)?'':'<span>'+t[m]+' · '+t[k==='UNAVAILABLE'?'UNAVAILABLE_STORE':k]+'</span>'}).join('');
  return (a.page==='home'?modes:[a.mode]).map(mode=>{
    const status=a.channels[mode].status;
    const issue=!['FRESH','SAVING','SAVED'].includes(status);
    return '<div class="save '+(issue?'warning':'')+'" data-mode="'+mode+'" data-state="'+status+'"><span>'+t[mode]+' · '+t[status==='UNAVAILABLE'?'UNAVAILABLE_STORE':status]+'</span>'+
      (status==='ERROR'?btn('retry-'+mode,t.retry):'')+
      (status==='INVALID'&&a.page==='home'?btn('discard-'+mode,t.discard):'')+
      (issue?btn('reload-'+mode,t.reload):'')+'</div>';
  }).join('');
}
function editor(a,s){
  const v=view(s),{stock}=v;
  const complete=v.status==='COMPLETE_VALID';
  const message=t[a.message]||t[v.status]||(a.keypad?t.hint:t.pick);
  const details=v.errors.map(reason=>{
    const [,kind,index]=reason.split(':');
    return kind==='d'?(index==='0'?t.main:t.other):(kind==='r'?t.row:t.col)+' '+(+index+1);
  });
  return '<div class="top"><h1>'+t[s.mode]+' · '+size(s.n)+'</h1>'+btn('setup-'+s.mode,t.change)+'</div>'+
    '<div class="meta"><strong>'+t.target+' '+v.target+'</strong><span>'+stock.filledCount+' / '+s.board.length+' '+t.filled+'</span>'+
    (s.tier?'<span>'+t[s.tier]+' · '+x.temp+'</span>':'')+'</div>'+
    '<div class="editor"><section class="left"><div class="bar"><select id="help" aria-label="'+t.assistance+'">'+options(levels,s.help)+'</select>'+
    btn('fit',t.fit,'aria-pressed="'+!a.large+'"')+btn('large',t.large,'aria-pressed="'+a.large+'"')+'</div>'+
    board(s,v,a.large)+'<div class="bar">'+btn('undo','↶ '+t.undo,s.cursor?'':'disabled')+btn('redo','↷ '+t.redo,s.cursor<s.history.length?'':'disabled')+
    btn('reset',t.reset)+'</div><small>'+s.cursor+' '+t.undoRange+' · 512 '+x.max+'</small>'+
    (a.games.canRecover(s.mode)?btn('recover',t.recover,'class="recover"'):'')+
    '<div class="timer">'+btn('enabled',s.timer.enabled?t.disable:t.enable,'aria-pressed="'+s.timer.enabled+'"')+
    (s.timer.enabled?'<output id="elapsed" aria-live="off"></output>'+btn('paused',s.timer.paused?t.run:t.pause):'')+'</div>'+controls(s,complete,a.tools.get(),a.blocked())+'</section>'+
    '<section class="panel tools"><div class="draft"><span>'+t.row+' '+(Math.floor(s.cell/s.n)+1)+' · '+t.col+' '+(s.cell%s.n+1)+'</span><span>'+t.draft+' <b>'+(s.draft||'–')+'</b></span></div>'+
    '<p class="feedback">'+message+(details.length?' '+t.wrong+' — '+details.join(', '):'')+'</p>'+
    (complete?btn('summary',t.summary,'class="primary"'):'')+
    btn('keypad',a.keypad?t.hidePad:t.showPad,'class="toggle" aria-controls="digits" aria-expanded="'+a.keypad+'"')+
    '<div id="digits" class="pad" '+(a.keypad?'':'hidden')+'>'+[1,2,3,4,5,6,7,8,9,0].map(d=>btn('digit-'+d,d)).join('')+btn('back','⌫','aria-label="'+t.back+'"')+'</div><div class="actions">'+btn('clear',t.clear)+btn('cancel',t.cancel)+btn('enter',t.enter,'class="primary"')+'</div>'+
    '<div class="stockTitle"><strong>'+t.inventory+'</strong><small>'+stock.emptyCount+' '+t.remaining+'</small></div><div class="stock">'+
    stock.positionByValue.slice(1).map((p,i)=>btn('stock-'+(i+1),i+1,p===null?'':'disabled aria-label="'+(i+1)+' '+t.used+'"')).join('')+'</div></section></div>';
}
function summary(s,a){
  const v=view(s);
  return '<section class="panel setup"><span class="symbol">✓</span><h1>'+t.COMPLETE_VALID+'</h1><p>'+t[s.mode]+' · '+size(s.n)+'</p>'+
  (s.help==='Full'?'<p>'+t.success+' '+(2*s.n+2)+' '+x.lines+' · '+t.target+' '+v.target+'</p>':'')+
  (v.incident?'<p role="alert">'+t.incident+'</p>':'')+btn('review',t.review,'class="primary"')+btn('setup-'+s.mode,t.setup)+controls(s,true,a.tools.get(),a.blocked())+'</section>';
}
export function render(a){
  const s=a.games.get(a.mode);
  return '<header>'+btn('home',logo+t.title,'class="brand"')+(a.page==='home'?'':btn('homeLink','← '+t.home))+'</header>'+
    '<div id="saves" role="status">'+saving(a)+'</div>'+
    (a.page==='learn'?a.study.render(a.available):a.page==='home'?home(a):a.page==='setup'?setup(a):a.page==='summary'?summary(s,a):editor(a,s))+
    '<footer>'+t.memory+'</footer>';
}
