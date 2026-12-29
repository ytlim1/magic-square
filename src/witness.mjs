// Independent of the seven approved modules, generator and proof checker.
function dense(a,size) {
  if(!Array.isArray(a) || a.length!==size) return false;
  for(let i=0;i<size;i++) {
    if(!Number.isInteger(Object.getOwnPropertyDescriptor(a,i)?.value)) return false;
  }
  return true;
}
export function validWitness(n,board,givens) {
  if(!Number.isInteger(n) || n<3 || n>8) return false;
  const size=n*n;
  if(!dense(board,size) || !dense(givens,size)) return false;
  const totals=Array(2*n+2).fill(0), seen=Array(size+1).fill(false);
  for(let i=0;i<size;i++) {
    const v=board[i], row=Math.floor(i/n), col=i%n;
    if(v<1 || v>size || seen[v] || (givens[i]!==0 && givens[i]!==v)) return false;
    seen[v]=true;
    totals[row]+=v;
    totals[n+col]+=v;
    if(row===col) totals[2*n]+=v;
    if(row+col===n-1) totals[2*n+1]+=v;
  }
  return totals.every(v=>v===[0,0,0,15,34,65,111,175,260][n]);
}

// Independently peel a row/column leaf and recover the forced digit.
// Exhaustion proves acyclicity. A nonempty residual without a leaf contains a cycle.
export function leafCertificate(n,givens,source) {
  if(!validWitness(n,source,givens)) return null;
  const board=givens.slice(), proof=[];
  while(board.includes(0)) {
    let found=false;
    for(let vertex=0;vertex<2*n;vertex++) {
      const cells=[];
      let needed=n*(n*n+1)/2;
      for(let j=0;j<n;j++) {
        const i=vertex<n ? vertex*n+j : j*n+vertex-n;
        if(board[i]===0) cells.push(i);
        else needed-=board[i];
      }
      if(cells.length!==1) continue;
      const cell=cells[0];
      if(source[cell]!==needed) return null;
      board[cell]=needed;
      proof.push({vertex,cell,value:needed});
      found=true;
      break;
    }
    if(!found) return null;
  }
  return proof;
}
