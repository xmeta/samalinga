// Candidate finite-model semantic kernel, not the accepted language grammar.
// Only explicit public synthetic models: no inference of real-world causes.
const LIMIT=64, MAX_NODES=4096;
const own=(o,k)=>Object.hasOwn(o,k);
const plain=o=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const id=s=>typeof s==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(s);
const require=(p,m)=>{if(!p)throw Error(m);};
function fields(x,keys){
  require(plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k)),"invalid record fields");
}
const bool=x=>typeof x==="boolean";
const unary=new Set(["not","possible","necessary","obligatory","permitted"]);
const binary=new Set(["and","or","xor","implies","iff"]);
function formulaCheck(f,allowed,atoms,depth=1,budget={n:0}){
  require(depth<=LIMIT&&++budget.n<=MAX_NODES,"formula resource limit");
  require(Array.isArray(f)&&typeof f[0]==="string","invalid formula");
  const op=f[0];
  if(op==="atom"){
    require(f.length===2&&id(f[1])&&(!atoms||atoms.has(f[1])),"invalid atom");
  }else if(op==="constant"){
    require(f.length===2&&bool(f[1]),"invalid constant");
  }else if(unary.has(op)&&allowed.has(op)){
    require(f.length===2,"invalid unary arity");formulaCheck(f[1],allowed,atoms,depth+1,budget);
  }else if(binary.has(op)&&allowed.has(op)){
    require(f.length===3,"invalid binary arity");
    formulaCheck(f[1],allowed,atoms,depth+1,budget);formulaCheck(f[2],allowed,atoms,depth+1,budget);
  }else throw Error("unsupported operator "+op);
}
const booleanOps=new Set(["not",...binary]), modalOps=new Set([...unary,...binary]);
const not=a=>a===null?null:!a;
const and=(a,b)=>a===false||b===false?false:a===null||b===null?null:true;
const or=(a,b)=>a===true||b===true?true:a===null||b===null?null:false;
function connective(op,a,b){
  switch(op){
    case "and":return and(a,b);
    case "or":return or(a,b);
    case "implies":return or(not(a),b);
    case "xor":return a===null||b===null?null:a!==b;
    case "iff":return a===null||b===null?null:a===b;
    default:throw Error("invalid connective");
  }
}
function values(raw,allowUnknown){
  require(plain(raw)&&Object.keys(raw).length<=LIMIT,"invalid valuation");
  const out=new Map();
  for(const [k,v] of Object.entries(raw)){
    require(id(k)&&(bool(v)||allowUnknown&&v===null),"invalid valuation entry");out.set(k,v);
  }
  return out;
}
function modalContext(raw){
  fields(raw,["worlds","alethic","deontic"]);
  require(Array.isArray(raw.worlds)&&raw.worlds.length>0&&raw.worlds.length<=LIMIT,"invalid worlds");
  const worlds=new Map();
  for(const w of raw.worlds){
    fields(w,["id","facts"]);
    require(id(w.id)&&!worlds.has(w.id),"invalid/duplicate world");
    worlds.set(w.id,values(w.facts,true));
  }
  function relation(raw,serial){
    require(plain(raw)&&Object.keys(raw).length<=LIMIT,"invalid relation");
    const out=new Map();
    for(const [w,targets] of Object.entries(raw)){
      require(worlds.has(w)&&Array.isArray(targets)&&targets.length<=LIMIT,"invalid accessibility");
      require(!serial||targets.length>0,"empty deontic alternatives");
      require([...targets].every(v=>typeof v==="string"&&worlds.has(v))&&new Set(targets).size===targets.length,"invalid accessibility target");
      out.set(w,[...targets]);
    }
    return out;
  }
  return {worlds,alethic:relation(raw.alethic,false),deontic:relation(raw.deontic,true)};
}
// Returns true, false, or null (undetermined from the supplied partial model).
// Missing accessibility is not an empty set. Known empty alethic relation is classical.
export function evaluateModal(raw,f,world){
  const ctx=modalContext(raw);require(ctx.worlds.has(world),"unknown evaluation world");
  formulaCheck(f,modalOps,null);
  const memo=new Map();let steps=0;
  function evalAt(n,w){
    let row=memo.get(n);
    if(!row){row=new Map();memo.set(n,row);}
    if(row.has(w))return row.get(w);
    require(++steps<=MAX_NODES*LIMIT,"evaluation budget");
    const [op,a,b]=n;let result;
    if(op==="atom")result=ctx.worlds.get(w).get(a)??null;
    else if(op==="constant")result=a;
    else if(op==="not")result=not(evalAt(a,w));
    else if(binary.has(op))result=connective(op,evalAt(a,w),evalAt(b,w));
    else {
      const rel=op==="possible"||op==="necessary"?ctx.alethic:ctx.deontic;
      const successors=rel.get(w);
      if(successors===undefined)result=null;
      else {
        const existential=op==="possible"||op==="permitted";
        result=existential?false:true;
        for(const v of successors)result=existential?or(result,evalAt(a,v)):and(result,evalAt(a,v));
      }
    }
    row.set(w,result);return result;
  }
  return evalAt(f,world);
}

function causalContext(raw){
  fields(raw,["exogenous","equations"]);
  const exogenous=values(raw.exogenous,false), known=new Set(exogenous.keys()),equations=[];
  require(Array.isArray(raw.equations)&&raw.equations.length>0&&raw.equations.length<=LIMIT&&known.size+raw.equations.length<=LIMIT,"invalid equation count");
  for(const e of raw.equations){
    fields(e,["id","expression"]);
    require(id(e.id)&&!known.has(e.id),"invalid/duplicate variable");
    // Supplied ordering is part of the contract; no cycles or forward references.
    formulaCheck(e.expression,booleanOps,known);
    equations.push([e.id,e.expression]);known.add(e.id);
  }
  return {exogenous,equations,endogenous:new Set(equations.map(e=>e[0]))};
}
function solve(ctx,interventions){
  const forced=values(interventions,false);
  for(const k of forced.keys())require(ctx.endogenous.has(k),"intervention must target endogenous variable");
  const state=new Map(ctx.exogenous);
  function calc(n){
    const [op,a,b]=n;
    if(op==="atom")return state.get(a);
    if(op==="constant")return a;
    if(op==="not")return not(calc(a));
    return connective(op,calc(a),calc(b));
  }
  for(const [k,expr] of ctx.equations)state.set(k,forced.has(k)?forced.get(k):calc(expr));
  return Object.fromEntries(state);
}
export function solveCausal(raw,interventions={}){
  return solve(causalContext(raw),interventions);
}
// Positive-event local but-for witness only. Not a complete theory of actual causation.
// "not_established" does not assert absence of causation (e.g. overdetermination).
export function butForWitness(raw,cause,effect){
  const ctx=causalContext(raw);
  require(ctx.endogenous.has(cause)&&ctx.endogenous.has(effect)&&cause!==effect,"distinct endogenous cause/effect required");
  const actual=solve(ctx,{}), counterfactual=solve(ctx,{[cause]:false});
  const occurred=actual[cause]&&actual[effect];
  const supported=occurred&&counterfactual[effect]===false;
  return {status:supported?"supported_in_model":"not_established",
    reason:supported?"positive_event_but_for":!occurred?"events_not_both_actual":"effect_survives_intervention",
    cause,effect,actual,counterfactual,intervention:{[cause]:false}};
}
