import {MAX_TIME} from './schema.mjs';
export function active(s,page,visible,focused,finished){
  return !!s&&s.timer.enabled&&!s.timer.paused&&page==='editor'&&visible&&focused&&!finished;
}
export function clock(now=()=>performance.now()){
  let last=null;
  const sample=()=>{
    const n=now();
    return Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER?Math.floor(n):null;
  };
  return {
    sync(eligible){last=eligible?sample():null},
    read(elapsed,commit=false){
      const n=sample(),delta=last===null||n===null?0:n-last;
      if(commit)last=n;
      return delta>0&&delta<=MAX_TIME-elapsed?elapsed+delta:elapsed;
    }
  };
}
export const display=ms=>[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
  .map(x=>String(x).padStart(2,'0')).join(':');
