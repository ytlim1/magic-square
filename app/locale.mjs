import {t as base} from './english.mjs';
import {words as w,text as explanations,questions as quiz} from './lesson-text.mjs';
import hans from './zh-Hans.mjs';
import hant from './zh-Hant.mjs';
const en={t:base,words:w,text:explanations,questions:quiz,...{
  "labels": {
    "PENDING": "Checking one logical step…",
    "CANCELLED": "Hint cancelled.",
    "TIMEOUT": "Hint deadline reached. No conclusion.",
    "UNAVAILABLE": "This action is unavailable.",
    "WORKER_ERROR": "Hint worker failed. No conclusion.",
    "STALLED": "No verified step found. This does not mean the square is impossible.",
    "COMPLETE_VALID": "This board is already complete and valid.",
    "INVALID_INPUT": "Invalid board or hint request.",
    "ADAPTER_ERROR": "The hint adapter could not finish.",
    "BUDGET_EXHAUSTED": "Work limit reached. No conclusion.",
    "PROOF_TOO_LARGE": "The proof exceeds the safe size limit.",
    "VERIFICATION_FAILED": "Proof verification failed. No advice available.",
    "ASSIGN": "Required placement",
    "ELIMINATE": "Candidate exclusion",
    "ENTRY_CONFLICT": "Entry conflicts with original clues",
    "CONTRADICTION": "Contradiction",
    "CONSENT": "Reveal one answer?",
    "ANSWER": "Verified puzzle answer",
    "DUPLICATE": "Answer already in use",
    "CORRECT": "Your entry already matches the verified answer.",
    "PREVIEW": "Square preview"
  },
  "geometry": {
    "identity": "Original",
    "rotate90": "Rotate 90° clockwise",
    "rotate180": "Rotate 180°",
    "rotate270": "Rotate 270° clockwise",
    "leftRight": "Reflect left to right",
    "topBottom": "Reflect top to bottom",
    "mainDiagonal": "Reflect across ↘",
    "antiDiagonal": "Reflect across ↙",
    "complement": "Complement"
  },
  "x": {
    "temp": "provisional",
    "max": "max",
    "lines": "lines",
    "language": "Language",
    "info": "Game updates",
    "instructions": "On iPhone, open in Safari and tap Share → Add to Home Screen. On Chrome, use Install if offered. Open the installed game online to enable offline play.",
    "enable": "Enable offline play",
    "check": "Check for updates",
    "install": "Install update",
    "upToDate": "Up to date ✓",
    "pending": "Checking game files…",
    "idle": "Connect to enable offline play.",
    "reload": "Files installed. Close and reopen the game to enable offline play.",
    "ready": "Available offline ✓",
    "available": "A new version is available.",
    "savingProgress": "Saving progress…",
    "saveProblem": "Progress may be unsaved. Keep the game open and check the save status on Home.",
    "update": "Update ready. Close and reopen the game to finish updating.",
    "failed": "Couldn’t verify game files. Reconnect and try again.",
    "checkFailed": "Couldn’t check for updates. Reconnect and try again.",
    "repair": "Repair offline files",
    "storage": "Language set for this tab only.",
    "installed": "Standalone window",
    "browser": "Browser tab",
    "revision": "Technical revision",
    "blocked": "Reload the current save before using board tools.",
    "preview": "View transformations",
    "active": "Hint · current entries",
    "givens": "Hint · original clues",
    "reveal": "Reveal cell",
    "reason": "Reasoning",
    "stop": "Cancel hint",
    "assumed": "Assumed entries",
    "premises": "Premises and unused numbers",
    "original": "Original clues",
    "unused": "Unused",
    "show": "Show conclusion",
    "apply": "Apply placement",
    "finish": "Finish typing the number or press Escape first.",
    "consent": "Show the trusted puzzle answer for {0}? This is a reveal, not a logical hint. ",
    "old": "Your current entry is {0}. ",
    "unchanged": "Showing it will not change your board.",
    "answer": "Show answer",
    "replace": "Replace {0} with {1} at {2}",
    "enter": "Enter {0} at {1}",
    "duplicate": "{0} needs {1}, already used at {2}. Correct that entry first. No cells changed.",
    "read": "Read-only view · your original stays unchanged.",
    "transform": "Transformation",
    "same": "unchanged",
    "different": "transformed",
    "equals": "equals",
    "close": "Close",
    "suffix": "complement",
    "coord": "R{0} C{1}",
    "main": "main diagonal ↘",
    "other": "other diagonal ↙",
    "row": "row {0}",
    "col": "column {0}",
    "remaining": "{0} needs {1} across {2} open cells",
    "single": "Only {0} is open in {1}. Subtract the filled values from the magic sum.",
    "last": "There is one unused number and just one gap at {0}.",
    "centre": "In a 3 × 3 square the four lines through the centre count it four times. Each other cell is counted once. Subtract the total of all nine numbers from four magic sums and divide by three.",
    "bound": "{0}. The possible totals lie between {1} and {2}.",
    "missing": "The only gap in {0} needs {1}, which is unavailable.",
    "middle": "The 3 × 3 centre R2 C2 must be 5. ",
    "contains": "It contains {0}.",
    "five": "5 is already at {0}.",
    "partner": "{0}. Trying {1} at {2} requires a distinct unused partner of {3}, which is unavailable.",
    "outside": "{0}. Trying {1} at {2} leaves {3} for the others, outside {4} to {5}.",
    "one": "The exclusions leave one candidate for {0}.",
    "none": "The exclusions cover every unused candidate for {0}.",
    "conflict": "The stated premises cannot all hold.",
    "exclude": "Exclude {0} from {1}.",
    "must": "{0} must be {1}.",
    "correct": " This conflicts with {0} at {1}. Correct the entry yourself.",
    "already": " Already entered. No move needed.",
    "current": "Current board",
    "conditional": "Conditional on your entries",
    "free": "No player assumptions",
    "assuming": "Assuming your entries are correct, this follows. "
  }
}};
export const bundles={en,'zh-Hans':hans,'zh-Hant':hant};
const key='magic-square.pwa.locale.v1';
export let language='en';
const supported=value=>typeof value==='string'&&Object.hasOwn(bundles,value);
try{const value=localStorage.getItem(key);if(supported(value))language=value}catch{}
export function choose(value){
 language=supported(value)?value:'en';
 try{localStorage.setItem(key,language);return true}catch{return false}
}
function group(name){
 return new Proxy(en[name],{get(_,k){return bundles[language][name][k]}});
}
export const t=group('t'),words=group('words'),text=group('text'),questions=group('questions'),labels=group('labels'),geometry=group('geometry'),x=group('x');
export const fmt=(s,...args)=>s.replace(/\{(\d+)\}/g,(_,i)=>String(args[i]));
export const msg=(k,...args)=>fmt(x[k],...args);
