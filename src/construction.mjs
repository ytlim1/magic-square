import {validateCompletion} from './core.mjs';

const version = '1.0.0';
const rngId = 'xorshift32-fy-v1';
const registry = new Map([
  [3, ['G01']], [4, ['G02', 'G06']], [5, ['G01', 'G05']],
  [6, ['G03', 'G04', 'G06']], [7, ['G01', 'G05']], [8, ['G02', 'G06']]
]);

export class ConstructionError extends Error {
  constructor(code) {
    super(code);
    this.name = 'ConstructionError';
    this.code = code;
  }
}

function requireInput(condition, code) {
  if (!condition) throw new ConstructionError(code);
}

export function getSupportedMethods(n) {
  requireInput(registry.has(n), 'UNSUPPORTED_ORDER');
  return [...registry.get(n)];
}

function plainOptions(options) {
  requireInput(options !== null && typeof options === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(options)), 'INVALID_OPTIONS');
  const keys = Reflect.ownKeys(options);
  for (const key of keys) {
    requireInput(typeof key === 'string' &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(options, key), 'value'), 'INVALID_OPTIONS');
  }
  return keys;
}

function copyNumbers(values, size, code) {
  requireInput(Array.isArray(values) && values.length === size, code);
  return Array.from({length: size}, (_, i) => {
    const v = Object.getOwnPropertyDescriptor(values, i)?.value;
    requireInput(Number.isInteger(v), code);
    return v;
  });
}

function permutation(values, n) {
  const a = copyNumbers(values, n, 'INVALID_PERMUTATION');
  requireInput(a.every(v => v >= 0 && v < n) && new Set(a).size === n, 'INVALID_PERMUTATION');
  return Object.freeze(a);
}

function verify(n, board, code) {
  const givens = Array(n*n).fill(0);
  requireInput(validateCompletion({n, board, givens}).valid, code);
}

function siamese(n) {
  const board = Array(n*n).fill(0);
  let r = 0, c = (n-1)/2;
  for (let v = 1; v <= n*n; v++) {
    board[r*n+c] = v;
    const up = (r+n-1)%n, right = (c+1)%n;
    if (board[up*n+right]) r = (r+1)%n;
    else { r = up; c = right; }
  }
  return board;
}

function grid(n, valueAt) {
  return Array.from({length:n*n}, (_, i) => valueAt(Math.floor(i/n), i%n));
}

function xPattern(n) {
  const board = Array.from({length:n*n}, (_, i) => i+1);
  for (let i = 0; i < board.length; i++) {
    const r = Math.floor(i/n)%4, c = i%4;
    if (r === c || r+c === 3) board[i] = n*n+1-board[i];
  }
  return board;
}

function strachey() {
  const seed = siamese(3);
  const offsets = [[0,18],[27,9]];
  const board = grid(6, (r,c) =>
    seed[3*(r%3)+c%3] + offsets[Math.floor(r/3)][Math.floor(c/3)]);
  // Cross the first column except in the centre row, where the second crosses.
  for (let r = 0; r < 3; r++) {
    const i = 6*r + (r === 1 ? 1 : 0);
    [board[i], board[i+18]] = [board[i+18], board[i]];
  }
  return board;
}

function lux() {
  const order = siamese(3);
  const layout = ['LLL','LUL','ULU'];
  const tiles = {L:[4,1,2,3], U:[1,4,2,3]};
  return grid(6, (r,c) => {
    const y = Math.floor(r/2), x = Math.floor(c/2);
    return 4*(order[3*y+x]-1) + tiles[layout[y][x]][2*(r%2)+c%2];
  });
}

function seededDigits(n, seed) {
  requireInput(Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff, 'INVALID_SEED');
  let state = seed;
  function shuffle() {
    const a = Array.from({length:n}, (_, i) => i);
    for (let i = n-1; i > 0; i--) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const j = (state >>> 0) % (i+1);
      [a[i],a[j]] = [a[j],a[i]];
    }
    return Object.freeze(a);
  }
  return {P:shuffle(), Q:shuffle()};
}

export function constructSquare(n, methodId, options = {}) {
  requireInput(getSupportedMethods(n).includes(methodId), 'UNSUPPORTED_METHOD');
  const keys = plainOptions(options);
  const exactly = (...names) => keys.length === names.length && names.every(k => keys.includes(k));
  let board, parameters = {}, digits, rng = null;
  if (methodId === 'G05') {
    if (exactly('seed')) {
      parameters = {seed:options.seed};
      digits = seededDigits(n, parameters.seed);
      rng = rngId;
    } else {
      requireInput(exactly('P','Q'), 'INVALID_OPTIONS');
      digits = {P:permutation(options.P,n), Q:permutation(options.Q,n)};
      parameters = digits;
    }
    board = grid(n, (r,c) => n*digits.P[(r+2*c)%n] + digits.Q[(2*r+c)%n] + 1);
  } else if (methodId === 'G06') {
    requireInput(exactly('source','pi'), 'INVALID_OPTIONS');
    const source = copyNumbers(options.source, n*n, 'INVALID_SOURCE');
    verify(n, source, 'INVALID_SOURCE');
    const pi = permutation(options.pi,n);
    requireInput(pi.every((v,i) => pi[n-1-i] === n-1-v), 'NOT_MIRRORED');
    parameters = {source:Object.freeze(source), pi};
    board = grid(n, (r,c) => source[pi[r]*n+pi[c]]);
  } else {
    requireInput(exactly(), 'INVALID_OPTIONS');
    const build = {G01:siamese, G02:xPattern, G03:strachey, G04:lux};
    board = build[methodId](n);
  }

  verify(n, board, 'INVALID_RESULT');
  const provenance = {rng, validator:'Stage-4A', deterministic:true};
  if (digits) provenance.digits = Object.freeze(digits);
  if (methodId === 'G03' || methodId === 'G04') provenance.seedSquare = 'G01@1.0.0/3';
  return Object.freeze({n, methodId, version, board:Object.freeze(board),
    parameters:Object.freeze(parameters), provenance:Object.freeze(provenance)});
}
