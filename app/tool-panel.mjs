import {assignment,coord,explain} from './proofs.mjs';
import {transforms} from './tools.mjs';

import {labels,geometry,x,t,msg} from './locale.mjs';
function name(id){const [op,extra]=id.split('+');return geometry[op]+(extra?' + '+x.suffix:'')}
const button=(id,text,attr='')=>'<button type="button" data-id="'+id+'" '+attr+'>'+text+'</button>';
const strong='class="primary"';
export function controls(s,complete,p,blocked){
  const play=s.mode==='Play',disabled=s.cell===null||s.draft||s.givens[s.cell];
  if(blocked)return '<p>'+x.blocked+'</p>';
  const row=complete?button('preview',x.preview):
    button('active',x.active)+(play?button('givens',x.givens)+
    button('reveal',x.reveal,disabled?'disabled':''):'');
  let text='<div class="actions6">'+row+'</div>';
  if(!p)return text;
  const at=i=>coord(s.n,i);
  const status=p.status;
  text+='<section class="advice" tabindex="-1" aria-labelledby="adviceTitle" data-outcome="'+status+'">'+
    '<h2 id="adviceTitle">'+(p.proof&&!p.open?x.reason:labels[status])+'</h2>';
  if(status==='PENDING')return text+button('stopHint',x.stop)+'</section>';
  if(p.proof){
    const info=explain(p.result);
    text+='<p><b>'+info.scope+'</b></p>'+
      (info.assumptions?'<p>'+x.assumed+' · '+info.assumptions+'</p>':'')+
      '<ol>'+info.reasons.map(x=>'<li>'+x+'</li>').join('')+'</ol>'+
      '<details><summary>'+x.premises+'</summary><p>'+x.original+' · '+(info.facts||t.None)+
      '</p><p>'+x.unused+' · '+(info.inventory||t.None)+'</p></details>';
    if(!p.open)text+=button('conclusion',x.show,strong);
    else{
      text+='<p class="conclusion">'+info.conclusion+'</p>';
      if(assignment(p.result,s))text+=button('apply',x.apply,strong);
      else if(s.draft)text+='<p>'+x.finish+'</p>';
    }
  }else if(status==='CONSENT'){
    text+='<p>'+msg('consent',at(p.cell))+(p.old?msg('old',p.old):'')+x.unchanged+'</p>'+button('consent',x.answer,strong);
  }else if(status==='ANSWER'){
    text+='<p>'+at(p.cell)+' = '+p.value+'</p>'+button('apply',p.old?msg('replace',p.old,p.value,at(p.cell)):msg('enter',p.value,at(p.cell)),strong);
  }else if(status==='DUPLICATE'){
    text+='<p>'+msg('duplicate',at(p.cell),p.value,at(p.other))+'</p>';
  }else if(status==='PREVIEW'){
    text+='<p>'+x.read+'</p><label>'+x.transform+'<select id="operation">'+
      transforms.map(x=>'<option value="'+x+'" '+(p.id===x?'selected':'')+'>'+name(x)+'</option>').join('')+'</select></label>'+
      '<p>'+name(p.id)+(p.id==='identity'?' · '+x.same:' · '+x.different)+'</p>'+
      '<div class="previewPort"><div class="previewGrid '+(s.large?'big':'')+'" style="--size:'+s.n+'">'+
      p.board.map((v,i)=>'<span aria-label="'+at(i)+' '+x.equals+' '+v+'">'+v+'</span>').join('')+'</div></div>';
  }
  return text+button('dismiss',status==='CONSENT'?t.cancel:x.close)+'</section>';
}
