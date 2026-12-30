import {magicConstant,checkPlacement,inspectBoard,validateCompletion,getInventory} from '../src/core.mjs';
import {deep,snapshot,validate,MAX_TIME} from './schema.mjs';
import {consume} from './tools.mjs';
import {validWitness} from '../src/witness.mjs';
import {selectPuzzle} from './adapter.mjs';

export const levels=Object.freeze(['Full','Partial','None']);
const freeze=Object.freeze;
const fresh=()=>freeze({id:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')});
const witnesses=new WeakMap();
const noHints=freeze({count:0,partial:false});
function start(mode,n,help,puzzle){
  magicConstant(n);
  if(!levels.includes(help))throw Error('INVALID_LEVEL');
  const givens=freeze(puzzle?[...puzzle.givens]:Array(n*n).fill(0));
  const identity=fresh();
  if(puzzle)witnesses.set(identity,puzzle.solution);
  return freeze({identity,hints:noHints,large:false,keypad:false,timer:freeze({enabled:false,paused:false,elapsed:0}),mode,n,help,puzzleId:puzzle?.puzzleId,tier:puzzle?.rating.label,
    givens,board:givens,base:givens,history:freeze([]),cursor:0,epoch:0,revision:0,
    cell:null,draft:'',folded:0});
}
function revive(saved,pack,newIdentity=false){
  const {uid,pin,packId,...data}=saved;
  const identity=newIdentity?fresh():freeze({id:uid});
  if(saved.mode==='Play')witnesses.set(identity,pack.records.find(p=>p.puzzleId===saved.puzzleId).solution);
  return freeze({...data,hints:data.hints??freeze({count:0,partial:true}),identity,cell:null,draft:''});
}
export function sessions(pack){
  const games=new Map(),sequences=new Map(),previous=new Map();
  return {
    get:mode=>games.get(mode),
    answer(s){
      if(!s||games.get('Play')!==s||s.draft||s.givens[s.cell]||validateCompletion(s).valid)return null;
      const w=witnesses.get(s.identity);
      const puzzle=pack?.records.find(x=>x.puzzleId===s.puzzleId);
      if(!puzzle||puzzle.solution!==w||!puzzle.givens.every((x,i)=>x===s.givens[i])||
         !validWitness(s.n,w,s.givens)||!validateCompletion({n:s.n,board:w,givens:s.givens}).valid)return null;
      return w[s.cell]??null;
    },
    canRecover:mode=>previous.has(mode),
    atEnd(s){
      const q=sequences.get(s.n+'-'+s.tier);
      return s.mode==='Play'&&!!q&&q.cursor===q.count;
    },
    export(mode){
      return deep({current:snapshot(games.get(mode)),previous:previous.get(mode)??null,
        sequences:mode==='Play'?Object.fromEntries(sequences):{}});
    },
    restore(mode,data){
      validate(data,mode,pack);
      games.set(mode,revive(data.current,pack));
      if(data.previous)previous.set(mode,data.previous);else previous.delete(mode);
      if(mode==='Play'){
        sequences.clear();
        for(const [key,value] of Object.entries(data.sequences))sequences.set(key,value);
      }
    },
    setPack(value){if(!pack)pack=value},
    begin(mode,n,help,restart=false,tier){
      if(!levels.includes(help)||!['Play','Construct'].includes(mode))return 'INVALID_INPUT';
      let puzzle;
      if(mode==='Play'){
        const key=n+'-'+tier;
        const prior=sequences.get(key);
        if(restart&&(!prior||prior.cursor!==prior.count))return 'INVALID_INPUT';
        const sequence=(!prior||restart)?{seed:crypto.getRandomValues(new Uint32Array(1))[0]||1,cursor:0}:prior;
        let pick=selectPuzzle(pack,{n,tier,...sequence});
        // A fresh shuffle should not open on the board just completed.
        const last=games.get(mode)?.puzzleId;
        for(let i=0;restart&&i<64&&pick.puzzle?.puzzleId===last&&pick.count>1;i++){
          sequence.seed=(sequence.seed%0xffffffff)+1;
          pick=selectPuzzle(pack,{n,tier,...sequence});
        }
        if(pick.status!=='SELECTED')return pick.status;
        puzzle=pick.puzzle;
        sequences.set(key,{seed:sequence.seed,cursor:pick.nextCursor,count:pick.count});
      }
      const old=games.get(mode),base=start(mode,n,help,puzzle);
      previous.delete(mode);
      games.set(mode,old?freeze({...base,large:old.large,keypad:old.keypad,timer:freeze({...old.timer,elapsed:0})}):base);
      return 'OK';
    },
    dispatch(s,type,value){
      if(!s||games.get(s.mode)!==s)return 'STALE';
      if(type==='recover'){
        if(!previous.has(s.mode)||value!==true)return 'CONFIRM';
        const restored=revive(previous.get(s.mode),pack,true);
        games.set(s.mode,freeze({...restored,epoch:s.epoch+1,revision:s.revision+1}));
        previous.delete(s.mode);return 'OK';
      }
      if(type==='assisted'){
        const move=consume(s,value);
        if(!move)return 'STALE';
        const next=reduce({...s,cell:move.cell,draft:String(move.value)},'enter');
        if(typeof next==='string')return next;
        games.set(s.mode,next);return 'OK';
      }
      const next=reduce(s,type,value);
      if(typeof next==='string')return next;
      if(type==='reset')previous.set(s.mode,snapshot(s));
      games.set(s.mode,next);return 'OK';
    }
  };
}
export const meaningful=s=>!!(s.history.length||s.folded||s.draft);
function replace(board,i,v){const b=board.slice();b[i]=v;return freeze(b)}
export function reduce(s,type,value){
  const {cell,board,givens,history,cursor,draft}=s;
  const update=patch=>freeze({...s,...patch});
  const edit=patch=>update({revision:s.revision+1,draft:'',...patch});
  if(type==='hintShown')return update({hints:freeze({...s.hints,count:s.hints.count+1})});
  if(type==='elapsed'){
    if(!Number.isSafeInteger(value)||value<s.timer.elapsed||value>MAX_TIME)return 'INVALID_INPUT';
    return update({timer:freeze({...s.timer,elapsed:value})});
  }
  if(type==='enabled'||type==='paused')return update({timer:freeze({...s.timer,[type]:!s.timer[type]})});
  if(type==='large'||type==='keypad')return typeof value==='boolean'?update({[type]:value}):'INVALID_INPUT';
  if(type==='select'){
    if(!Number.isInteger(value)||value<0||value>=board.length)return 'INDEX_OUT_OF_RANGE';
    return update({cell:givens[value]?null:value,draft:''});
  }
  if(type==='help')return levels.includes(value)?update({help:value}):'INVALID_INPUT';
  if(type==='reset'){
    if(meaningful(s)&&value!==true)return 'CONFIRM';
    return edit({hints:noHints,timer:freeze({...s.timer,elapsed:0}),board:givens,base:givens,history:freeze([]),cursor:0,folded:0,epoch:s.epoch+1,cell:null});
  }
  if(type==='undo'||type==='redo'){
    const undo=type==='undo',m=history[cursor-(undo?1:0)];
    if(!m)return 'NO_CHANGE';
    return edit({cell:null,board:replace(board,m.cell,undo?m.before:m.after),cursor:cursor+(undo?-1:1)});
  }
  if(type==='cancel')return update({draft:''});
  if(cell===null)return 'SELECT_FIRST';
  if(givens[cell])return 'FIXED_CLUE';
  if(type==='back')return update({draft:draft.slice(0,-1)});
  if(type==='digit'){
    if(!Number.isInteger(value)||value<0||value>9||draft.length>=2||(!draft&&!value))return 'INVALID_VALUE';
    return update({draft:draft+value});
  }
  if(type==='stock'&&!getInventory(s).availableValues.includes(value))return 'UNAVAILABLE';
  if(!['stock','enter','clear'].includes(type))return 'INVALID_INPUT';
  if(type==='enter'&&!draft)return 'EMPTY';
  const after=type==='clear'?0:type==='stock'?value:Number(draft);
  const status=checkPlacement(s,cell,after);
  if(status!=='LEGAL')return status;
  let {base,folded}=s;
  const kept=history.slice(0,cursor);
  kept.push(freeze({cell,before:board[cell],after}));
  if(kept.length>512){
    const first=kept.shift();base=replace(base,first.cell,first.after);folded++;
  }
  return edit({cell:null,board:replace(board,cell,after),base,folded,history:freeze(kept),cursor:kept.length});
}
export function completion(s,witness=witnesses.get(s.identity)){
  const result=validateCompletion(s);
  return {...result,incident:!!(result.valid&&s.mode==='Play'&&witness&&witness.some((v,i)=>s.board[i]!==v))};
}
export function view(s){
  const {lines,target}=inspectBoard(s),result=completion(s);
  const rails=lines.map(l=>s.help==='Full'?{sum:l.currentSum,correct:l.isCorrect===true}:
    s.help==='Partial'&&l.isCorrect?{correct:true}:null);
  return {stock:getInventory(s),target,rails,status:result.status,incident:result.incident,
    errors:s.help==='Full'&&result.status==='COMPLETE_INVALID'?result.reasons:[]};
}
