// Candidate surface to executable finite models. No inferred context or truth.
import {readFileSync} from "node:fs";
import {parseCandidate} from "./candidate-parser.mjs";
import {toCandidateMeaning} from "./candidate-meaning.mjs";
import {generate} from "../generator/index.mjs";
import {evaluateModal,butForWitness} from "./modal-causal-kernel.mjs";

const roots=JSON.parse(readFileSync(new URL("../lexicon/roots.json",import.meta.url),"utf8"));
const unary={no:"not",po:"possible",ni:"necessary",do:"obligatory",pu:"permitted"};
const binary={e:"and",o:"or",eo:"xor",si:"implies",bi:"iff"};
const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const require=(ok,msg)=>{if(!ok)throw Error(msg);};
function fields(o,keys){require(record(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k)),"invalid context fields");}
const sentence=f=>({kind:"sentence",mood:null,evidence:null,formula:f});
const canonical=f=>generate(sentence(f));
function unmarked(ast){require(!ast.mood&&!ast.evidence,"marked sentence is not a truth assertion");return ast.formula;}
// An explicit atomic grounding only; no interpretation of arbitrary predicates,
// quantifiers, propositions, time, descriptions, jo or ma is inferred.
function groundable(f){
  return f.kind==="atom"&&f.predicate.kind==="root"&&
    f.args.every(a=>["pronoun","name","reference"].includes(a.kind)&&
      (a.kind!=="reference"||a.predicate.kind==="root"));
}
function bindingsMap(bindings){
  require(Array.isArray(bindings)&&bindings.length<=64,"invalid grounding bindings");
  const m=new Map();
  for(const row of bindings){
    fields(row,["surface","id"]);
    require(typeof row.id==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(row.id),"invalid grounded ID");
    const f=unmarked(parseCandidate(row.surface));
    require(groundable(f),"grounding requires an explicit supported atomic proposition");
    const key=canonical(f);
    require(!m.has(key),"duplicate grounding");
    m.set(key,row.id);
  }
  return m;
}
function grounded(f,m){
  require(groundable(f),"unsupported grounded atom");
  const key=canonical(f);
  require(m.has(key),"missing explicit grounding");
  return m.get(key);
}
function modalFormula(f,m){
  if(f.kind==="atom")return ["atom",grounded(f,m)];
  if(f.kind==="unary"&&own(unary,f.op))return [unary[f.op],modalFormula(f.formula,m)];
  if(f.kind==="binary"&&own(binary,f.op))return [binary[f.op],modalFormula(f.left,m),modalFormula(f.right,m)];
  throw Error("unsupported modal formula");
}
export function analyzeCandidate(input){
  const ast=parseCandidate(input);
  return {ast,canonical:generate(ast),meaning:toCandidateMeaning(ast,roots)};
}
export function evaluateCandidate(input,context){
  const f=unmarked(parseCandidate(input));
  require(record(context),"invalid evaluation context");
  if(context.kind==="modal"){
    fields(context,["kind","model","world","bindings"]);
    const formula=modalFormula(f,bindingsMap(context.bindings));
    return {kind:"modal",formula,value:evaluateModal(context.model,formula,context.world)};
  }
  if(context.kind==="causal"){
    fields(context,["kind","model","bindings"]);
    require(f.kind==="binary"&&f.op==="ca","causal evaluation requires a top-level event-cause formula");
    const m=bindingsMap(context.bindings),cause=grounded(f.left,m),effect=grounded(f.right,m);
    return {kind:"causal",witness:butForWitness(context.model,cause,effect)};
  }
  throw Error("unsupported evaluation context");
}
