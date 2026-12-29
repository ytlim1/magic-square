import {decodeBoard, validateCompletion} from './core.mjs';

// Forward maps: a value at (r,c) moves to the returned destination.
const destinations = {
  identity: (r,c) => [r,c],
  rotate90: (r,c,m) => [c,m-r],
  rotate180: (r,c,m) => [m-r,m-c],
  rotate270: (r,c,m) => [m-c,r],
  leftRight: (r,c,m) => [r,m-c],
  topBottom: (r,c,m) => [m-r,c],
  mainDiagonal: (r,c) => [c,r],
  antiDiagonal: (r,c,m) => [m-c,m-r]
};
const geometric = Object.keys(destinations);
const registry = new Map();
for (const id of geometric) registry.set(id, {id, complement:false});
for (const id of geometric) {
  const name = id === 'identity' ? 'complement' : id + '+complement';
  registry.set(name, {id, complement:true});
}

export class TransformError extends Error {
  constructor(code) {
    super(code);
    this.name = 'TransformError';
    this.code = code;
  }
}

export function getSupportedTransforms() {
  return [...registry.keys()];
}

function read(n, input, domain) {
  if (!Number.isInteger(n) || n < 3 || n > 8) throw new TransformError('UNSUPPORTED_ORDER');
  const code = 'INVALID_' + domain.toUpperCase();
  if (!Array.isArray(input) || input.length !== n*n) throw new TransformError(code);
  const board = Array.from({length:n*n}, (_,i) => {
    // Reject holes, inherited entries and getters without evaluating them.
    const v = Object.getOwnPropertyDescriptor(input,i)?.value;
    if (!Number.isInteger(v) || (domain === 'mask' && v !== 0 && v !== 1)) {
      throw new TransformError(code);
    }
    return v === 0 ? 0 : v;
  });
  if (domain === 'mask') return board;
  const state = {n,board,givens:Array(n*n).fill(0)};
  const valid = domain === 'solution' ? validateCompletion(state).valid :
    decodeBoard(state).status === 'OK';
  if (!valid) throw new TransformError(code);
  return board;
}

function image(n, board, {id, complement}) {
  const result = Array(n*n);
  const move = destinations[id];
  for (let i=0; i<board.length; i++) {
    const [r,c] = move(Math.floor(i/n),i%n,n-1);
    const x = board[i];
    result[r*n+c] = complement && x !== 0 ? n*n+1-x : x;
  }
  return result;
}

export function transformSquare(n, board, transformId) {
  const source = read(n,board,'solution');
  const operation = registry.get(transformId);
  if (!operation) throw new TransformError('UNSUPPORTED_TRANSFORM');
  const result = image(n,source,operation);
  if (!validateCompletion({n,board:result,givens:Array(n*n).fill(0)}).valid) {
    throw new TransformError('INVALID_RESULT');
  }
  return result;
}

function canonical(n, input, domain) {
  const board = read(n,input,domain);
  let best;
  for (const operation of registry.values()) {
    if (domain === 'mask' && operation.complement) continue;
    // Fixed-width decimal gives numeric row-major ordering under ASCII comparison.
    const payload = image(n,board,operation).map(v => String(v).padStart(2,'0')).join(',');
    if (best === undefined || payload < best) best = payload;
  }
  return 'ms:v1:' + domain + ':' + n + ':' + best;
}

export function canonicalSolution(n, board) { return canonical(n,board,'solution'); }
export function canonicalPuzzle(n, givens) { return canonical(n,givens,'puzzle'); }
export function canonicalMask(n, mask) { return canonical(n,mask,'mask'); }
