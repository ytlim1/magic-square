import {choices,lesson,valid} from './lessons.mjs';
import {words as w,text,questions,fmt} from './locale.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const b=(id,name,attr='')=>'<button type="button" data-study="'+id+'" '+attr+'>'+esc(name)+'</button>';
const primary='class="primary"';
const pressed=x=>'aria-pressed="'+x+'"';
const disabled=x=>x?'disabled':'';
const pick=(el,id)=>el.querySelector('[data-study="'+id+'"]');
const coord=(i,n)=>[1+Math.floor(i/n),1+i%n];
const label=op=>op.split('+').map(k=>w[k]).join(' + ');
export function study(){
 let plan=null,index=0,option=0,large=false,board=[],cell=0,error=false;
 function open(code,o=0){
   index=cell=0;option=o;error=false;plan=null;board=[];
   if(!code)return;
   try{
     const [id,n]=choices[code][o];plan=lesson(code,id,n);board=Array(n*n).fill(0);
   }catch{error=true}
 }
 function render(available){
   if(!plan)return '<section class="study"><h1>'+w.title+'</h1><p>'+w.intro+'</p>'+
     (error?'<p role="alert">'+w.fail+'</p>':'')+'<div class="syllabus">'+Object.keys(choices).map(code=>
       b(code,code+' · '+w[code])).join('')+'</div></section>';
   const {code,id,n,frames}=plan,f=frames[index],practice=id==='practice',q=f.quiz;
   const desc=f.args.map(x=>typeof x==='string'&&['orbit','even'].includes(f.key)?label(x):x);
   const picker=choices[code].length>1?'<label>'+w.select+' <select data-study="select">'+choices[code].map(([m,size],j)=>
     '<option value="'+j+'" '+(option===j?'selected':'')+'>'+esc(fmt(w.method,w[m],size))+'</option>').join('')+'</select></label>':'';
   const cells=(practice?board:f.board).map((v,i)=>{
     const changed=!practice&&f.changed.includes(i),mark=f.marks.includes(i),digit=f.annotation.length>0;
     const name=[fmt(w.cell,...coord(i,n),digit?fmt(w.digit,f.annotation[i]):v||w.empty),changed?w.changed:'',mark?w.marked:'',practice?w.edit:''].filter(Boolean).join(', ');
     const attr='aria-label="'+esc(name)+'" class="studyCell'+(changed?' changed':'')+(mark?' marked':'')+'"';
     return practice?b('square'+i,v||'',attr+' tabindex="'+(i===cell?0:-1)+'" '+pressed(i===cell)):
      '<span role="img" '+attr+'>'+(digit?f.annotation[i]:v||'')+'</span>';
   }).join('');
   const entry='<label for="prediction">'+(practice?fmt(w.number,...coord(cell,n)):w.answer)+'</label>'+
     '<input id="prediction" inputmode="numeric" autocomplete="off" maxlength="'+(practice?2:4)+'" data-study="input">';
   const action=practice?entry+b('put',w.enter,primary)+b('erase',w.clear)+b('validate',w.validate):
    q?'<strong>'+w.prediction+'</strong><p>'+esc(fmt(questions[q.key][0],...q.args))+'</p>'+entry+b('check',w.check,primary)+b('show',w.show):'';
   const routes=practice?'<p>'+w.route+'</p>'+b('play',w.play,disabled(!available('Play')))+b('construct',w.construct,disabled(!available('Construct'))):'';
   const progress=fmt(w.step,index+1,frames.length);
   return '<section class="study"><h1>'+code+' · '+w[code]+'</h1><div class="studyTop">'+b('list','← '+w.lessons)+picker+'</div>'+
     '<p>'+w['intro'+code]+'</p><div class="studyBody"><div class="studyBoard">'+
     '<div class="studyTop"><strong>'+fmt(w.status,w[f.type==='invalid'?'invalidBoard':f.type],n)+'</strong><div>'+b('fit',w.fit,pressed(!large))+b('large',w.large,pressed(large))+'</div></div>'+
     '<div class="studyPort" tabindex="0" role="group" aria-label="'+w[code]+'"><div class="studyGrid'+(large?' big':'')+'" style="--order:'+n+'">'+cells+'</div></div>'+
     (practice?'':'<p class="legend">'+w.key+'</p>')+'</div><article class="exercise">'+
     (practice?'':'<strong class="step">'+progress+'</strong>')+'<p>'+esc(fmt(text[f.key],...desc))+'</p>'+action+
     '<p class="result" role="status"></p><div class="studyNav">'+(practice?'':b('previous',w.back,disabled(!index)))+
     b('restart',practice?w.restart:w.replay)+(practice?'':b('next',w.next,disabled(index===frames.length-1)))+'</div>'+routes+'</article></div></section>';
 }
 function bind(root,refresh,route){
   const section=root.querySelector('.study');if(!section)return;
   const current=()=>root.contains(section);
   const input=pick(section,'input'),result=section.querySelector('.result');
   const say=x=>{result.textContent=x};
   function step(action){
     if(!current())return;
     if(Object.hasOwn(choices,action)){open(action);return refresh()}
     if(!plan)return;
     const {code,n,frames,id}=plan,practice=id==='practice';
     if(action==='list'){open();return refresh(code)}
     if(action==='select'){open(code,Number(pick(section,'select').value));return refresh('select')}
     if(action==='fit'||action==='large'){large=action==='large';return refresh(action)}
     if(action==='restart'){open(code,option);return refresh('restart')}
     if(practice){
       if(action==='play'||action==='construct'){open();return route(action==='play'?'Play':'Construct')}
       if(/^square\d+$/.test(action)){
         const i=Number(action.slice(6));if(i>=board.length)return;
         cell=i;return refresh(action);
       }
       if(action==='put'||action==='erase'){
         const v=action==='erase'?0:Number(input.value);
         if(action==='put'&&(!/^[1-9]\d?$/.test(input.value)||v>n*n))return say(fmt(w.invalid,n*n));
         const old=cell;board[cell]=v;
         if(v)cell=(cell+1)%board.length;
         return refresh('input',v?fmt(w.placed,v,...coord(old,n)):w.cleared);
       }
       if(action==='validate'){
         const used=board.filter(Boolean);
         return say(valid(n,board)?w.valid:new Set(used).size!==used.length?w.duplicate:board.includes(0)?w.incomplete:w.wrong);
       }
       return;
     }
     if(action==='next'||action==='previous'){
       const dest=index+(action==='next'?1:-1);
       if(dest<0||dest>=frames.length)return;
       index=dest;
       return refresh(pick(section,action)&&((!index&&action==='previous')||(index===frames.length-1&&action==='next'))?'restart':action,fmt(w.step,index+1,frames.length));
     }
     const q=frames[index].quiz;
     if(q&&(action==='check'||action==='show')){
       const [,hint,explanation]=questions[q.key];
       const detail=explanation?fmt(explanation,...frames[index].args):hint;
       if(action==='show')return say(fmt(w.shown,q.answer,detail));
       const ok=/^\d{1,4}$/.test(input.value)&&Number(input.value)===q.answer;
       say(fmt(ok?w.yes:w.try,ok?detail:hint));if(!ok){input.focus();input.select()}
     }
   }
   for(const el of section.querySelectorAll('button'))el.onclick=()=>step(el.dataset.study);
   const select=pick(section,'select');if(select)select.onchange=()=>step('select');
   section.onkeydown=e=>{
     if(!current()||e.ctrlKey||e.metaKey||e.altKey)return;
     if(e.key==='Escape'&&plan&&e.target!==select){e.preventDefault();return step('list')}
     if(e.target===input&&e.key==='Enter'){e.preventDefault();return step(plan.id==='practice'?'put':'check')}
     if(!e.target.dataset.study?.startsWith('square'))return;
     const n=plan.n,i=cell;
     const dest={ArrowLeft:i%n?i-1:i,ArrowRight:i%n<n-1?i+1:i,ArrowUp:i>=n?i-n:i,ArrowDown:i+n<n*n?i+n:i}[e.key];
     if(dest!==undefined){e.preventDefault();step('square'+dest)}
     else if(/^[0-9]$/.test(e.key)){e.preventDefault();input.value=e.key;input.focus()}
     else if(e.key==='Delete'){e.preventDefault();step('erase')}
   };
 }
 return {open,render,bind};
}
