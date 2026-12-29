import {decode,encode,ensure} from './schema.mjs';
export const DB='magic-square.pwa.sessions.v1', STORE='modes';
// IndexedDB cursor results are structured clones. Keep ordinary strings as
// strings and reserve undefined exclusively for an absent cursor. All other
// supported rows get distinct opaque handles to private, exact token streams.
const observations=new WeakMap();
const ARRAY=Symbol(),OBJECT=Symbol(),END=Symbol();
function capture(value){
  if(typeof value==='string'&&value.length<=65536)return value;
  const tokens=[],seen=new WeakSet();
  let nodes=0,units=0;
  function check(ok){if(!ok)throw Error('REFUSED')}
  function string(s){check((units+=s.length)<=65536);tokens.push(s)}
  function visit(v,depth){
    check(depth<=12&&++nodes<=512);
    if(typeof v==='string'){string(v);return}
    if(v===null||v===undefined||typeof v==='boolean'||Number.isFinite(v)){
      tokens.push(v);return;
    }
    check(typeof v==='object'&&!seen.has(v));
    seen.add(v);
    const array=Array.isArray(v);
    check(array?Object.getPrototypeOf(v)===Array.prototype&&v.length<=128:
      Object.getPrototypeOf(v)===Object.prototype);
    tokens.push(array?ARRAY:OBJECT);
    // Only enumerable own string keys survive cloning of plain records.
    // Stop at the first excess field, without serializing the entire row.
    let count=0;
    for(const key in v){
      check(Object.hasOwn(v,key)&&count<128&&(!array||key===String(count)));
      count++;string(key);
      const prop=Object.getOwnPropertyDescriptor(v,key);
      check(prop?.enumerable&&Object.hasOwn(prop,'value'));
      visit(prop.value,depth+1);
    }
    check(!array||count===v.length);
    tokens.push(END);
  }
  visit(value,0);
  const handle=Object.freeze(Object.create(null));
  observations.set(handle,tokens);
  return handle;
}
function matches(current,expected){
  if(typeof current==='string'||current===undefined)return current===expected;
  const a=observations.get(current),b=observations.get(expected);
  return !!a&&!!b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
}
export function openStore(lost,provider){
  return new Promise((resolve,reject)=>{
    let closed=false;
    const fail=()=>{closed=true;reject(Error('UNAVAILABLE'))};
    const request=(provider??globalThis.indexedDB).open(DB,1);
    request.onblocked=request.onerror=fail;
    request.onupgradeneeded=e=>{
      if(closed||e.oldVersion!==0)request.transaction.abort();
      else request.result.createObjectStore(STORE);
    };
    request.onsuccess=()=>{
      const db=request.result;
      if(closed||!db.objectStoreNames.contains(STORE)){db.close();fail();return}
      db.onclose=db.onversionchange=()=>{closed=true;db.close();lost()};
      function run(mode,write,expected,next){
        return new Promise((ok,no)=>{
          ensure(!closed&&['Play','Construct'].includes(mode));
          const tx=db.transaction(STORE,write?'readwrite':'readonly'),store=tx.objectStore(STORE);
          let value,reason='ERROR';
          tx.oncomplete=()=>ok(value);
          tx.onabort=()=>no(Error(reason));
          const req=store.openCursor(mode);
          req.onsuccess=()=>{
            try{value=req.result?capture(req.result.value):undefined}
            catch{reason='REFUSED';tx.abort();return}
            if(!write)return;
            // Compare exact bytes, including generation and session identity.
            if(!matches(value,expected)){reason=value===undefined?'LOST':'CONFLICT';tx.abort();return}
            try{store.put(next,mode)}
            catch{reason='ERROR';tx.abort()}
          };
        });
      }
      resolve({read:mode=>run(mode,false),cas:(mode,old,next)=>run(mode,true,old,next),close:()=>db.close()});
    };
  });
}
export class Channel{
  constructor(mode,pack,store,notify=()=>{}){
    Object.assign(this,{mode,pack,store,notify,status:'LOADING',generation:0,serial:0,running:false});
  }
  state(status){this.status=status;this.notify()}
  lost(){this.locked=true;this.state('LOST')}
  async restore(){
    if(!this.store){this.locked=true;this.state('UNAVAILABLE');return}
    try{this.raw=await this.store.read(this.mode)}
    catch(e){this.locked=true;this.state(e.message==='REFUSED'?'REFUSED':'UNAVAILABLE');return}
    if(this.locked)return;
    if(this.raw===undefined||typeof this.raw==='string'&&/^discarded-v1:[a-f0-9-]{36}$/.test(this.raw)){this.state('FRESH');return}
    if(this.mode==='Play'&&!this.pack.valid){this.locked=true;this.state('UNVERIFIED');return}
    try{
      const x=decode(this.raw,this.mode,this.pack);
      this.generation=x.generation;
      if(x.migrate){
        const next=encode(x.payload,this.mode,this.pack,x.generation+1);
        try{await this.store.cas(this.mode,this.raw,next)}
        catch{this.locked=true;this.state('MIGRATION_FAILED');return}
        this.generation++;this.raw=next;
      }
      if(this.locked)return;
      this.state('SAVED');return x.payload;
    }catch{this.locked=true;this.state('INVALID')}
  }
  async discard(){
    if(this.status!=='INVALID')return;
    this.state('SAVING');
    try{
      const marker='discarded-v1:'+crypto.randomUUID();
      await this.store.cas(this.mode,this.raw,marker);
      this.raw=marker;this.generation=0;this.locked=false;this.state('FRESH');
    }catch(e){this.state(['CONFLICT','LOST','REFUSED'].includes(e.message)?e.message:'INVALID')}
  }
  save(payload){
    if(this.locked)return;
    // At most one immutable in-flight snapshot and one latest replacement.
    this.latest=payload;this.serial++;
    if(this.status!=='ERROR')return this.drain();
  }
  retry(){if(this.status==='ERROR'&&!this.locked)return this.drain()}
  async drain(){
    if(this.running||this.locked)return;
    this.running=true;
    try{
      while(this.latest&&!this.locked){
        this.state('SAVING');
        const ticket=this.serial,next=encode(this.latest,this.mode,this.pack,this.generation+1);
        await this.store.cas(this.mode,this.raw,next);
        this.raw=next;this.generation++;
        if(ticket===this.serial&&!this.locked){this.latest=null;this.state('SAVED')}
      }
    }catch(e){
      if(this.locked)return;
      this.locked=['CONFLICT','LOST','REFUSED'].includes(e.message);
      this.state(this.locked?e.message:'ERROR');
    }finally{this.running=false}
  }
}
