// Sardinas–Patterson residual reachability, with concrete distinct word sequences.
// For a residual r, concat(long) = concat(short) + r. Future transitions depend only on r.
export function uniqueDecodability(words) {
  if(!Array.isArray(words)||!words.length||words.some(w=>typeof w!=="string"||!w.length)||new Set(words).size!==words.length)throw Error("Expected distinct nonempty codewords");
  const code=[...words].sort(),queue=[],seen=new Set();
  const add=(r,short,long)=>{if(!seen.has(r)){seen.add(r);queue.push({r,short,long});}};
  for(const a of code)for(const b of code)if(a!==b&&b.startsWith(a))add(b.slice(a.length),[a],[b]);
  for(let i=0;i<queue.length;i++){
    const {r,short,long}=queue[i];
    for(const w of code){
      if(r===w){
        const left=[...short,w],right=long;
        if(left.join("")!==right.join("")||JSON.stringify(left)===JSON.stringify(right))throw Error("Invalid witness");
        return {uniquely_decodable:false,residuals_seen:seen.size,witness:{left,right,concatenation:left.join("")}};
      }
      if(r.startsWith(w))add(r.slice(w.length),[...short,w],long);
      else if(w.startsWith(r))add(w.slice(r.length),long,[...short,w]);
    }
  }
  return {uniquely_decodable:true,residuals_seen:seen.size,witness:null};
}
