import {words,x} from './locale.mjs';
import {display} from './clock.mjs';
import {revision} from './revision.mjs';
import {controls,extraTools} from './tool-panel.mjs';
import {t} from './locale.mjs';
import {levels,view} from './controller.mjs';
const btn=(id,label,attr='')=>'<button type="button" data-id="'+id+'" '+attr+'>'+label+'</button>';
const logo='<span class="logo" aria-hidden="true">'+('<i></i>'.repeat(9))+'</span>';
const sizes=[3,4,5,6,7,8],size=n=>n+' × '+n;
const modes=['Play','Construct'];
const options=(list,current)=>list.map(x=>'<option '+(x===current?'selected':'')+' value="'+x+'">'+t[x]+'</option>').join('');
const group=(name,title,values,current,allow=()=>true)=>'<fieldset><legend>'+title+'</legend><div class="choices '+name+'">'+values.map(x=>
  btn(name+'-'+x,(typeof x==='number'?size(x):t[x])+(!allow(x)?'<small>'+t.unavailable+'</small>':''),
    'aria-pressed="'+(x===current)+'" '+(allow(x)?'':'disabled'))).join('')+'</div></fieldset>';
function home(a){
  const resume=m=>{const g=a.games.get(m);return g?btn('resume-'+m,t.resume+' · '+t[m]+' '+size(g.n)):''};
  return '<section class="welcome"><h1>'+t.intro+'</h1><p>'+t.rules+'</p>'+
    '<div class="samples">'+sizes.map(n=>'<span><i aria-hidden="true" style="--n:'+n+'">'+'<b></b>'.repeat(n*n)+'</i>'+n+'×'+n+'</span>').join('')+'</div>'+
    '<p>'+t.steps+'</p>'+btn('setup-Play',t.Play+' →','class="primary" '+(!a.available('Play')&&!a.available('Construct')?'disabled':''))+
    resume('Play')+resume('Construct')+
    (!a.pack?.valid?'<p role="status">'+(a.pack?t.failed:t.loading)+'</p>':'')+
    '<details><summary>'+t.math+'</summary><p>'+t.target+' = n(n² + 1) / 2</p><table><thead><tr><th>'+t.order+'</th><th>'+t.target+'</th></tr></thead><tbody>'+
    sizes.map(n=>'<tr><th scope="row">'+size(n)+'</th><td>'+n*(n*n+1)/2+'</td></tr>').join('')+'</tbody></table></details>'+
    btn('learn',words.open+' →')+'</section>';
}
function setup(a){
  const f=a.forms[a.mode],blank=a.mode==='Construct';
  const allow=tier=>tier==='Construct'?a.available('Construct'):a.available('Play')&&a.pack.manifest.matrix.some(x=>x.n===f.n&&x.tier===tier&&x.available);
  return '<section class="setup panel"><h1>'+t.Play+'</h1>'+group('n',t.order,sizes,f.n)+
    group('tier',t.difficulty,['Easy','Medium','Hard','Construct'],blank?'Construct':f.tier,allow)+(blank?'':'<p>'+t.provisional+'</p>')+
    group('help',t.assistance,levels,f.help)+'<p>'+t.explain+'</p><p role="status">'+(t[a.message]||'')+'</p>'+
    btn('start',(a.message==='EXHAUSTED'?t.newSequence:blank?t.build:t.start)+' →','class="primary" '+(!allow(blank?'Construct':f.tier)?'disabled':''))+'</section>';
}
function board(s,v,large){
  const n=s.n, line=(i,label)=>{
    const r=v.rails[i],content=r?.sum??(r?.correct?'✓':'');
    return '<span class="rail '+(r?.correct?'good':'')+'" '+(content!==''?'aria-label="'+label+' '+content+(r.correct?' '+t.correct:'')+'"':'')+'>'+content+'</span>';
  };
  const cells=s.board.map((x,i)=>{
    const y=Math.floor(i/n)+1,c=i%n+1,g=s.givens[i],selected=i===s.cell;
    const label=t.row+' '+y+', '+t.col+' '+c+', '+(x||t.empty)+', '+(g?t.fixed:t.editable);
    return btn('cell-'+i,x||'','class="cell '+(g?'given':'')+'" tabindex="'+(i===(s.cell??s.givens.indexOf(0))?0:-1)+'" aria-pressed="'+selected+'" aria-label="'+label+'"')+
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
    if(a.page==='home'&&status==='FRESH')return '';
    const issue=!['FRESH','SAVING','SAVED'].includes(status);
    return '<div class="save '+(issue?'warning':'')+'" data-mode="'+mode+'" data-state="'+status+'"><span>'+(a.page==='editor'&&!issue?'':t[mode]+' · ')+t[status==='UNAVAILABLE'?'UNAVAILABLE_STORE':status]+'</span>'+
      (status==='ERROR'?btn('retry-'+mode,t.retry):'')+
      (status==='INVALID'&&a.page==='home'?btn('discard-'+mode,t.discard):'')+
      (issue?btn('reload-'+mode,t.reload):'')+'</div>';
  }).join('');
}
function editor(a,s){
  const v=view(s),{stock}=v;
  const complete=v.status==='COMPLETE_VALID';
  const message=t[a.message]||t[v.status]||(s.draft?s.draft+' · '+t.hint:s.cell===null?t.SELECT_FIRST:t.pick);
  const details=v.errors.map(reason=>{
    const [,kind,index]=reason.split(':');
    return kind==='d'?(index==='0'?t.main:t.other):(kind==='r'?t.row:t.col)+' '+(+index+1);
  });
  const more='<section id="extras" '+(a.more?'':'hidden')+'>'+
    '<div class="bar"><label>'+t.assistance+' <select id="help">'+options(levels,s.help)+'</select></label>'+
    btn('fit',t.fit,'aria-pressed="'+!a.large+'"')+btn('large',t.large,'aria-pressed="'+a.large+'"')+'</div>'+
    '<div class="actions6">'+extraTools(s,complete,a.blocked())+
    btn('enabled',s.timer.enabled?t.disable:t.enable,'aria-pressed="'+s.timer.enabled+'"')+
    (s.timer.enabled?btn('paused',s.timer.paused?t.run:t.pause):'')+
    btn('setup-'+s.mode,t.change)+btn('reset',t.reset)+
    (a.games.canRecover(s.mode)?btn('recover',t.recover):'')+'</div>'+
    '<small>'+s.cursor+' '+t.undoRange+' · 512 '+x.max+'</small></section>';
  const buttons=stock.availableValues.map(n=>btn('stock-'+n,n)).join('');
  return '<div class="playHead">'+btn('home','‹ '+t.home)+
    '<h1>'+s.n+'×'+s.n+' · '+(s.tier?t[s.tier]:t.Construct)+'</h1>'+
    btn('more',t.more+' '+(a.more?'−':'+'),'aria-controls="extras" aria-expanded="'+!!a.more+'"')+'</div>'+
    more+'<div class="playStats"><strong>'+t.target+' '+v.target+'</strong>'+
    '<span aria-label="'+t.filled+'">'+stock.filledCount+'/'+s.board.length+'</span>'+
    (s.timer.enabled?'<output id="elapsed" aria-live="off"></output>':'')+
    '<div id="saves" role="status">'+saving(a)+'</div></div>'+
    '<div class="editor'+(s.mode==='Construct'&&s.n===5?' blankFive':'')+'"><section class="left">'+board(s,v,a.large)+
    '<div class="moves">'+btn('undo','↶ '+t.undo,s.cursor?'':'disabled')+
    btn('redo','↷ '+t.redo,s.cursor<s.history.length?'':'disabled')+btn('clear',t.clear)+
    (complete?btn('summary',t.summary,'class="primary"'):btn('active',t.quickHint,a.blocked()?'disabled':''))+'</div>'+
    controls(s,complete,a.tools.get(),a.blocked(),true)+'</section>'+
    '<section class="tools"><div class="selection"><strong>'+
    (s.cell===null?t.inventory:t.row+' '+(Math.floor(s.cell/s.n)+1)+' · '+t.col+' '+(s.cell%s.n+1))+
    '</strong><small><span class="scrollCue" hidden>'+t.scrollNumbers+' ↕ · </span>'+stock.emptyCount+' '+t.remaining+'</small></div>'+
    '<p class="feedback'+(!s.draft&&!a.message&&!complete&&!details.length?' sr':'')+'">'+message+
    (details.length?' '+t.wrong+' — '+details.join(', '):'')+'</p>'+
    '<div class="stock" role="group" aria-label="'+t.inventory+'">'+buttons+'</div></section></div>';
}
function summary(s,a){
  const v=view(s),end=a.games.atEnd(s);
  const next=s.mode==='Construct'?t.newBlank:end?t.newSequence:t.nextPuzzle;
  const stat=(key,label,value)=>'<div data-stat="'+key+'"><dt>'+label+'</dt><dd>'+value+'</dd></div>';
  return '<section class="resultCard panel setup">'+
    '<div class="medal" aria-hidden="true"><span>✓</span></div>'+
    '<p class="congrats">'+t.congrats+'</p><h1>'+t.COMPLETE_VALID+'</h1>'+
    '<p class="resultMode">'+size(s.n)+' · '+(s.tier?t[s.tier]:t.Construct)+'</p>'+
    '<dl>'+stat('target',t.target,v.target)+
    (s.timer.enabled?stat('time',t.finishTime,display(s.timer.elapsed)):'')+
    stat('moves',t.moves,s.folded+s.cursor)+
    stat('hints',s.hints.partial?t.sinceUpdate:t.hintsUsed,s.hints.count)+'</dl>'+
    '<p class="balance">'+t.balanced.replace('{0}',2*s.n+2)+'</p>'+
    (v.incident?'<p role="alert">'+t.incident+'</p>':'')+
    (end?'<p class="endNote">'+t.sequenceEnd+'</p>':'')+
    btn('next',next+' →','class="primary"')+
    '<div class="resultNav">'+btn('review',t.review)+btn('home',t.home)+'</div>'+
    '<div class="resultNav">'+btn('setup-'+s.mode,t.change)+extraTools(s,true,a.blocked())+'</div>'+
    controls(s,true,a.tools.get(),a.blocked(),true)+'</section>';
}
export function render(a){
  const s=a.games.get(a.mode);
  if(a.page==='editor')return editor(a,s);
  if(a.page==='summary')return '<div id="saves" role="status">'+saving(a)+'</div>'+summary(s,a);
  const rev=a.page==='home'?'<small class="revision">'+t.rev+' '+revision.split('-').pop().slice(0,8)+'</small>':'';
  return '<header>'+btn('home',logo+'<span>'+t.title+rev+'</span>','class="brand"')+(a.page==='home'?'':btn('homeLink','← '+t.home))+'</header>'+
    '<div id="saves" role="status">'+saving(a)+'</div>'+
    (a.page==='learn'?a.study.render(a.available):a.page==='home'?home(a):setup(a))+
    '<footer>'+t.memory+'</footer>';
}
