// Original, dependency-free EBNF subset reader and predictive grammar analyzer.
// The grammar uses comma sequencing, | alternatives, [] optional, {} repetition.
// root/name are abstract lexical terminals; syntax only, not semantic/resource admission.
export function compileGrammar(source) {
  const clean=source.replace(/\(\*[\s\S]*?\*\)/g,"");
  const re=/\s*(?:"([^"]*)"|([a-z][a-z0-9_]*)|([=;,|[\]{}]))/gy;
  let pos=0,tokens=[];
  while(pos<clean.length){
    if(!clean.slice(pos).trim())break;
    re.lastIndex=pos;const m=re.exec(clean);
    if(!m)throw Error("Unsupported EBNF at "+pos);
    tokens.push(m[1]!==undefined?{t:"terminal",v:m[1]}:m[2]?{t:"id",v:m[2]}:{t:m[3],v:m[3]});
    pos=re.lastIndex;
  }
  let p=0,n=0;const rules=new Map(),peek=()=>tokens[p]?.t;
  const take=t=>{if(peek()!==t)throw Error("Expected "+t+" at "+p);return tokens[p++].v;};
  const N=v=>"N:"+v,T=v=>"T:"+v;
  function unit(){
    if(peek()==="terminal")return T(take("terminal"));
    if(peek()==="id"){const id=take("id");return ["root","name"].includes(id)?T("@"+id):N(id);}
    const kind=peek();if(kind!=="["&&kind!=="{")throw Error("Expected EBNF unit at "+p);
    take(kind);const a=alternatives();take(kind==="["?"]":"}");
    const id=N("$"+(++n));rules.set(id,[...a.map(s=>kind==="{"?[...s,id]:s),[]]);return id;
  }
  function sequence(){const seq=[unit()];while(peek()===","){take(",");seq.push(unit());}return seq;}
  function alternatives(){const a=[sequence()];while(peek()==="|"){take("|");a.push(sequence());}return a;}
  while(p<tokens.length){const id=N(take("id"));if(rules.has(id))throw Error("Duplicate rule "+id);take("=");rules.set(id,alternatives());take(";");}
  if(!rules.has(N("sentence")))throw Error("Missing sentence");
  for(const a of rules.values())for(const s of a)for(const x of s)if(x.startsWith("N:")&&!rules.has(x))throw Error("Undefined "+x);
  return rules;
}
export function analyze(rules) {
  const eps="@epsilon",eof="T:@eof";
  const first=new Map([...rules.keys()].map(k=>[k,new Set()]));
  const follow=new Map([...rules.keys()].map(k=>[k,new Set()]));
  follow.get("N:sentence").add(eof);
  const add=(s,v)=>{if(s.has(v))return false;s.add(v);return true;};
  function firstSeq(seq){
    const out=new Set();
    for(const x of seq){
      const f=x.startsWith("T:")?new Set([x]):first.get(x);
      for(const v of f)if(v!==eps)out.add(v);
      if(!f.has(eps))return out;
    }
    out.add(eps);return out;
  }
  let changed=true;
  while(changed){changed=false;for(const [k,alts] of rules)for(const seq of alts)for(const v of firstSeq(seq))if(add(first.get(k),v))changed=true;}
  changed=true;
  while(changed){changed=false;for(const [k,alts] of rules)for(const seq of alts)for(let i=0;i<seq.length;i++){
    const x=seq[i];if(!rules.has(x))continue;
    const f=firstSeq(seq.slice(i+1));
    for(const v of f)if(v!==eps&&add(follow.get(x),v))changed=true;
    if(f.has(eps))for(const v of follow.get(k))if(add(follow.get(x),v))changed=true;
  }}
  const table=new Map(), conflicts=[];
  for(const [k,alts] of rules){
    const row=new Map();table.set(k,row);
    alts.forEach((seq,i)=>{
      const predict=firstSeq(seq);
      if(predict.delete(eps))for(const v of follow.get(k))predict.add(v);
      for(const v of predict){
        if(row.has(v))conflicts.push({rule:k,lookahead:v,alternatives:[row.get(v).index,i]});
        else row.set(v,{index:i,seq});
      }
    });
  }
  // Check productive nonterminals and cycles reachable without consuming a token.
  const productive=new Set();
  changed=true;
  while(changed){changed=false;for(const [k,alts] of rules)if(alts.some(s=>s.every(x=>x.startsWith("T:")||productive.has(x))))if(add(productive,k))changed=true;}
  const edges=new Map([...rules.keys()].map(k=>[k,new Set()]));
  for(const [k,alts] of rules)for(const seq of alts)for(const x of seq){
    if(!rules.has(x))break;edges.get(k).add(x);if(!first.get(x).has(eps))break;
  }
  const visiting=new Set(),done=new Set(),cycles=[];
  function visit(k){if(visiting.has(k)){cycles.push(k);return;}if(done.has(k))return;visiting.add(k);for(const v of edges.get(k))visit(v);visiting.delete(k);done.add(k);}
  for(const k of rules.keys())visit(k);
  const unproductive=[...rules.keys()].filter(k=>!productive.has(k));
  return {table,conflicts,cycles,unproductive,rules:rules.size,productions:[...rules.values()].reduce((a,v)=>a+v.length,0)};
}
export function recognize(tokens,analysis) {
  if(analysis.conflicts.length||analysis.cycles.length||analysis.unproductive.length)throw Error("Grammar not predictive");
  const input=[...tokens.map(t=>"T:"+t),"T:@eof"],stack=["T:@eof","N:sentence"];let i=0,steps=0;
  while(stack.length){
    if(++steps>1000000)throw Error("Recognizer budget exceeded");
    const x=stack.pop(),v=input[i];
    if(x.startsWith("T:")){if(x!==v)return false;i++;continue;}
    const entry=analysis.table.get(x)?.get(v);if(!entry)return false;
    for(let j=entry.seq.length-1;j>=0;j--)stack.push(entry.seq[j]);
  }
  return i===input.length;
}
