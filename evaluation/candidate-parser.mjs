// Candidate parser fork of reference-parser.mjs at main b075815.
// Kept separate to preserve fixed Issue 9 experiments. Same parsing algorithm;
// this fork is not independent evidence of the new grammar's typed correctness.
import {readFileSync} from "node:fs";
import {compileGrammar,analyze} from "./grammar-ll1.mjs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const roots=JSON.parse(read("lexicon/roots.json"));
const grammar=analyze(compileGrammar(read("specification/semantic-surface-candidate.ebnf")));
if(grammar.conflicts.length||grammar.cycles.length||grammar.unproductive.length)
  throw Error("Reference grammar is not predictive");
const LIMIT=16384, DEPTH=128;
const slots=["ra","re","ri","ro","ru"];
const own=(o,k)=>Object.hasOwn(o,k);
export class ReferenceRejection extends Error {
  constructor(code){super(code);this.name="ReferenceRejection";this.code=code;}
}
const reject=code=>{throw new ReferenceRejection(code);};
const ws=c=>c!==undefined&&/\s/u.test(c);
const letter=c=>c!==undefined&&c>="a"&&c<="z";

// Scanner retains decoded names and concrete token text; no runtime scanner.
function scan(s){
  if(typeof s!=="string"||s.length>LIMIT)reject("input");
  const result=[];
  for(let i=0;i<s.length;){
    if(ws(s[i])){i++;continue;}
    let start=i,value,symbol;
    if(s[i]==='"'){
      let closed=false;
      for(i++;i<s.length;i++){
        if(s[i]==="\\"){i++;continue;}
        if(s[i]==='"'){i++;closed=true;break;}
      }
      if(!closed)reject("lexical");
      try{value=JSON.parse(s.slice(start,i));}catch{reject("lexical");}
      symbol="T:@name";
    }else if(letter(s[i])){
      while(letter(s[i]))i++;
      value=s.slice(start,i);symbol=own(roots,value)?"T:@root":"T:"+value;
    }else if(s[i]==="."){i++;value=".";symbol="T:.";}
    else reject("lexical");
    if(i<s.length&&!ws(s[i])&&s[i]!==".")reject("boundary");
    result.push({symbol,value});
  }
  result.push({symbol:"T:@eof",value:null});
  return result;
}

// Predictive table expands a concrete syntax tree with an explicit stack.
// No recursive-descent decisions or semantic operations during recognition.
function concrete(tokens,grammar){
  const tree={symbol:"N:sentence",children:[]}, eof={symbol:"T:@eof"};
  const stack=[eof,tree];let i=0,steps=0;
  while(stack.length){
    if(++steps>1000000)throw Error("Unexpected reference recognizer budget");
    const n=stack.pop(), look=tokens[i];
    if(n.symbol.startsWith("T:")){
      if(n.symbol!==look?.symbol)reject("syntax");
      n.value=look.value;i++;continue;
    }
    const rule=grammar.table.get(n.symbol)?.get(look?.symbol);
    if(!rule)reject("syntax");
    n.children=rule.seq.map(symbol=>({symbol,children:[]}));
    for(let j=n.children.length-1;j>=0;j--)stack.push(n.children[j]);
  }
  if(i!==tokens.length)reject("syntax");
  return tree;
}
// Flatten only EBNF-generated optional/repetition nodes, not named grammar rules.
// Iteration is important for arbitrarily long jo chains.
function parts(n){
  const result=[],pending=[...n.children].reverse();
  while(pending.length){
    const x=pending.pop();
    if(x.symbol.startsWith("N:$"))for(let j=x.children.length-1;j>=0;j--)pending.push(x.children[j]);
    else result.push(x);
  }
  return result;
}
const rule=n=>n.symbol.slice(2);
function word(n){
  while(n.symbol.startsWith("N:")){
    if(n.children.length!==1)throw Error("Reference CST expected singleton "+n.symbol);
    n=n.children[0];
  }
  return n.value;
}
function predicate(n){
  const tokens=parts(n);
  const ids=tokens.filter(x=>x.symbol==="T:@root").map(x=>x.value);
  if(!ids.length)throw Error("Reference CST missing root");
  let ast={kind:"root",id:ids[0]},types=roots[ids[0]].arguments.map(a=>a.type);
  const unary=t=>t.length===1&&t[0]==="entity";
  for(const id of ids.slice(1)){
    if(!unary(types)||!unary(roots[id].arguments.map(a=>a.type)))reject("join_type");
    ast={kind:"andPredicate",left:ast,right:{kind:"root",id}};
    types=["entity"];
  }
  for(const x of tokens.filter(x=>x.symbol==="T:ma")){
    if(!unary(types))reject("cause_type");
    ast={kind:"causePredicate",predicate:ast};types=["entity","entity"];
  }
  return {ast,types};
}
const unspecified=()=>({kind:"unspecified"});
const unary=(op,formula)=>({kind:"unary",op,formula});
function semantic(tree){
  function group(n,env,depth){return formula(parts(n).find(x=>rule(x)==="formula"),env,depth);}
  function term(n,env,depth){
    const p=parts(n), h=p[0];
    switch(rule(h)){
      case "pronoun":return {kind:"pronoun",id:word(h)};
      case "variable":{
        const id=word(h);if(env.lastIndexOf(id)<0)reject("free_variable");
        return {kind:"variable",id};
      }
      case "ho":return unspecified();
      case "la":{
        const value=p[1].value;
        if(!value.trim()||/[\p{Cc}\p{Cs}]/u.test(value))reject("name");
        return {kind:"name",value};
      }
      case "lo":{
        const p1=predicate(p[1]);if(p1.types.length!==1||p1.types[0]!=="entity")reject("reference_type");
        return {kind:"reference",predicate:p1.ast};
      }
      case "group":return {kind:"proposition",formula:group(h,env,depth+1)};
      default:throw Error("Reference CST term "+rule(h));
    }
  }
  function atomic(n,env,depth){
    const p=parts(n), idx=p.findIndex(x=>rule(x)==="predicate"), pr=predicate(p[idx]);
    const tagged=p.slice(idx+1).filter(x=>rule(x)==="tagged");
    const positional=[...p.slice(0,idx).filter(x=>rule(x)==="term"),...p.slice(idx+1).filter(x=>rule(x)==="term")];
    const entries=positional.map((x,i)=>[i,x]);
    for(const tag of tagged){const [position,t]=parts(tag);entries.push([slots.indexOf(word(position)),t]);}
    const used=new Map();
    for(const [index,t] of entries){
      if(index<0||index>=pr.types.length)reject("arity");
      if(used.has(index))reject("duplicate_slot");
      const v=term(t,env,depth),actual=v.kind==="proposition"?"proposition":"entity";
      if(v.kind!=="unspecified"&&actual!==pr.types[index])reject("argument_type");
      used.set(index,v);
    }
    let f={kind:"atom",predicate:pr.ast,args:pr.types.map((_,i)=>used.get(i)??unspecified())};
    if(p.slice(0,idx).some(x=>x.symbol==="T:no"))f=unary("no",f);
    const tense=p.slice(0,idx).find(x=>rule(x)==="tense");
    if(tense)f=unary(word(tense),f);
    return f;
  }
  function formula(n,env,depth){
    if(depth>DEPTH)reject("surface_depth");
    const p=parts(n),h=p[0];
    switch(rule(h)){
      case "exact":{
        const [,count,v,body]=parts(h);
        if(!/^(0|[1-9][0-9]?)$/.test(count.value)||Number(count.value)>64)reject("cardinality");
        const variable=word(v);
        return {kind:"exactly",count:Number(count.value),variable,formula:group(body,[...env,variable],depth+1)};
      }
      case "entitycause":{
        const [,a,b,r]=parts(h),causer=term(a,env,depth),affected=term(b,env,depth);
        if([causer,affected].some(t=>["proposition","unspecified"].includes(t.kind)))reject("entity_cause_type");
        const id=r.value,types=roots[id].arguments.map(a=>a.type);
        if(types.length!==1||types[0]!=="entity")reject("entity_cause_predicate");
        return {kind:"entityCause",causer,affected,predicate:{kind:"root",id}};
      }
      case "atomic":return atomic(h,env,depth);
      case "unary":return unary(word(h),group(p[1],env,depth+1));
      case "binary":return {kind:"binary",op:word(h),left:group(p[1],env,depth+1),right:group(p[2],env,depth+1)};
      case "quantifier":{
        const variable=word(p[1]);
        return {kind:"quantifier",op:word(h),variable,formula:group(p[2],[...env,variable],depth+1)};
      }
      default:throw Error("Reference CST formula "+rule(h));
    }
  }
  const p=parts(tree),m=p.find(x=>rule(x)==="mood"),e=p.find(x=>rule(x)==="evidence");
  return {kind:"sentence",mood:m?word(m):null,evidence:e?word(e):null,formula:formula(p.find(x=>rule(x)==="formula"),[],1)};
}
// Separate resource admission by numeric canonical length, not generator output.
// Lengths include separators, JSON quoting, explicit omitted slots and final period.
function canonicalLength(ast){
  function pred(p){
    let sum=0;const stack=[p];
    while(stack.length){
      const x=stack.pop();
      if(x.kind==="root")sum+=x.id.length;
      else if(x.kind==="causePredicate"){sum+=3;stack.push(x.predicate);}
      else if(x.kind==="andPredicate"){sum+=4;stack.push(x.left,x.right);}
      else throw Error("Unexpected predicate");
    }
    return sum;
  }
  function term(t,depth){
    switch(t.kind){
      case "pronoun":case "variable":return t.id.length;
      case "unspecified":return 2;
      case "reference":return 3+pred(t.predicate);
      case "name":return 3+JSON.stringify(t.value).length;
      case "proposition":return 6+formula(t.formula,depth+1);
      default:throw Error("Unexpected term");
    }
  }
  function formula(f,depth){
    if(depth>DEPTH)reject("formula_depth");
    switch(f.kind){
      case "atom":return 3+pred(f.predicate)+f.args.reduce((s,a,i)=>s+2+slots[i].length+term(a,depth),0);
      case "unary":return f.op.length+7+formula(f.formula,depth+1);
      case "binary":return f.op.length+14+formula(f.left,depth+1)+formula(f.right,depth+1);
      case "quantifier":return f.op.length+f.variable.length+8+formula(f.formula,depth+1);
      case "exactly":return 11+JSON.stringify(String(f.count)).length+f.variable.length+formula(f.formula,depth+1);
      case "entityCause":return 5+term(f.causer,depth)+term(f.affected,depth)+pred(f.predicate);
      default:throw Error("Unexpected formula");
    }
  }
  return 1+(ast.mood||ast.evidence?(ast.mood||ast.evidence).length+1:0)+formula(ast.formula,1);
}
export function parseCandidate(input){
  const ast=semantic(concrete(scan(input),grammar));
  if(canonicalLength(ast)>LIMIT)reject("canonical_size");
  return ast;
}

// Separate opt-in grammar; v1 continues using its original table.
const grammarV2=analyze(compileGrammar(read("specification/semantic-surface-v2.ebnf")));
if(grammarV2.conflicts.length||grammarV2.cycles.length||grammarV2.unproductive.length)
  throw Error("Candidate v2 grammar is not predictive");
export function parseCandidateV2(input){
  const ast=semantic(concrete(scan(input),grammarV2));
  if(canonicalLength(ast)>LIMIT)reject("canonical_size");
  return ast;
}
