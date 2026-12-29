const validOrder = n => Number.isInteger(n) && n >= 3 && n <= 8;
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const invalid = reason => ({status: 'INVALID_DATA', reasons: [reason]});

export function magicConstant(n) {
  if (!validOrder(n)) throw new RangeError('UNSUPPORTED_ORDER');
  return n * (n * n + 1) / 2;
}

// Read each own cell once into a private ordinary array. Holes are not zeros.
export function decodeBoard(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !own(input, 'n')) return invalid('INVALID_BOARD');
  const n = input.n;
  if (!validOrder(n)) return invalid('UNSUPPORTED_ORDER');
  const size = n * n;
  const snapshot = {n};
  for (const key of ['board', 'givens']) {
    const data = own(input, key) && input[key];
    if (!Array.isArray(data) || data.length !== size) return invalid('INVALID_DIMENSIONS');
    const copy = [];
    const seen = new Set();
    for (let i = 0; i < size; i++) {
      if (!own(data, i)) return invalid('SPARSE_ARRAY');
      const value = data[i];
      if (!Number.isInteger(value) || value < 0 || value > size) return invalid('INVALID_VALUE');
      if (value && seen.has(value)) return invalid('DUPLICATE_VALUE');
      if (key === 'givens' && value && value !== snapshot.board[i]) {
        return invalid('INCONSISTENT_GIVEN');
      }
      if (value) seen.add(value);
      copy.push(value);
    }
    snapshot[key] = Object.freeze(copy);
  }
  return {status: 'OK', snapshot: Object.freeze(snapshot)};
}

export function checkPlacement(input, cell, value) {
  const {snapshot} = decodeBoard(input);
  if (!snapshot) return 'INVALID_BOARD';
  const {board, givens} = snapshot;
  if (!Number.isInteger(cell) || cell < 0 || cell >= board.length) return 'INDEX_OUT_OF_RANGE';
  if (!Number.isInteger(value) || value < 0 || value > board.length) return 'INVALID_VALUE';
  if (board[cell] === value) return 'NO_CHANGE';
  if (givens[cell]) return 'FIXED_CLUE';
  if (value && board.includes(value)) return 'DUPLICATE_VALUE';
  return 'LEGAL';
}

function inventory(board) {
  const positionByValue = Array(board.length + 1).fill(null);
  board.forEach((value, i) => { if (value) positionByValue[value] = i; });
  const availableValues = [], usedValues = [];
  for (let v = 1; v <= board.length; v++) {
    if (positionByValue[v] === null) availableValues.push(v);
    else usedValues.push(v);
  }
  return {availableValues, usedValues, positionByValue,
    filledCount: usedValues.length, emptyCount: availableValues.length};
}

export function getInventory(input) {
  const result = decodeBoard(input);
  return result.snapshot ? inventory(result.snapshot.board) : result;
}

export function getLines(n) {
  if (!validOrder(n)) throw new RangeError('UNSUPPORTED_ORDER');
  const lines = [];
  function add(lineId, start, step) {
    const indices = Array.from({length: n}, (_, i) => start + step * i);
    lines.push({lineId, indices});
  }
  for (let i = 0; i < n; i++) add('r:' + i, i * n, 1);
  for (let i = 0; i < n; i++) add('c:' + i, i, n);
  add('d:0', 0, n + 1);
  add('d:1', n - 1, n - 1);
  return lines;
}

export function inspectBoard(input) {
  const result = decodeBoard(input);
  if (!result.snapshot) return result;
  const {board, n} = result.snapshot;
  const stock = inventory(board);
  const pool = stock.availableValues;
  const target = magicConstant(n);
  const lines = getLines(n).map(({lineId, indices}) => {
    let currentSum = 0, emptyCount = 0;
    for (const i of indices) {
      currentSum += board[i];
      if (!board[i]) emptyCount++;
    }
    // Extremes ignore other lines. Only exclusion proves a contradiction.
    let minimumPossibleTotal = currentSum, maximumPossibleTotal = currentSum;
    for (let j = 0; j < emptyCount; j++) {
      minimumPossibleTotal += pool[j];
      maximumPossibleTotal += pool[pool.length - 1 - j];
    }
    const isComplete = emptyCount === 0;
    return {lineId, indices, currentSum, emptyCount, remainingSum: target - currentSum,
      isComplete, isCorrect: isComplete ? currentSum === target : null,
      minimumPossibleTotal, maximumPossibleTotal,
      hasProvenContradiction: target < minimumPossibleTotal || target > maximumPossibleTotal};
  });
  const status = stock.emptyCount ? 'INCOMPLETE' :
    lines.every(line => line.isCorrect) ? 'COMPLETE_VALID' : 'COMPLETE_INVALID';
  return {status, target, ...stock, lines,
    hasProvenContradiction: lines.some(line => line.hasProvenContradiction)};
}

export function validateCompletion(input) {
  const result = inspectBoard(input);
  const {status} = result;
  const reasons = result.reasons ?? (status === 'INCOMPLETE' ? ['EMPTY_CELLS'] :
    result.lines.filter(line => !line.isCorrect).map(line => 'WRONG_SUM:' + line.lineId));
  return {status, valid: status === 'COMPLETE_VALID', reasons};
}
