// Candidate v2: finite, explicitly grounded cardinality and entity-event bridge.
// No inference of domain completeness, reference, action attribution or causation.
import {readFileSync} from "node:fs";
import {parseCandidateV2} from "./candidate-parser.mjs";
import {generateCandidateV2} from "./candidate-v2-generator.mjs";
import {toCandidateMeaning} from "./candidate-meaning.mjs";
import {evaluateCandidate} from "./candidate-surface.mjs";
import {butForWitness} from "./modal-causal-kernel.mjs";
const roots=JSON.parse(readFileSync(new URL("../lexicon/roots.json",import.meta.url),"utf8"));
const own=(o,k)=>Object.hasOwn(o,k);
const id=x=>typeof x==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(x);
const record=o=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const require=(p,m)=>{if(!p)throw Error(m);};
function fields(x,keys){require(record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k)),"invalid context fields");}
const unmarked=a=>{require(!a.mood&&!a.evidence,"marked sentence is not a truth assertion");return a.formula;};
const unaryRoot=r=>typeof r==="string"&&own(roots,r)&&roots[r].arguments.length===1&&roots[r].arguments[0].type==="entity";
export function analyzeCandidateV2(input){
  const ast=parseCandidateV2(input);
  return {ast,canonical:generateCandidateV2(ast),meaning:toCandidateMeaning(ast,roots,2)};
}
// Complete finite domain is an explicit model assumption, not a discovered fact.
// Unknown predicate memberships are independent Boolean possibilities in this
// restricted unary-membership fragment. All completions have counts [lower,upper].
export function exactMembership(count,model){
  require(Number.isInteger(count)&&count>=0&&count<=64,"invalid cardinality");
  fields(model,["domain_complete","domain","facts"]);
  require(model.domain_complete===true,"complete domain required");
  const d=model.domain;
  require(Array.isArray(d)&&d.length<=64&&[...d].every(id)&&new Set(d).size===d.length,"invalid domain");
  require(record(model.facts),"invalid facts");
  const members=new Set(d);
  for(const [k,v] of Object.entries(model.facts))
    require(members.has(k)&&(v===true||v===false||v===null),"invalid membership");
  let lower=0,unknown=0;
  for(const k of d){
    const v=own(model.facts,k)?model.facts[k]:null;
    if(v===true)lower++;
    else if(v===null)unknown++;
  }
  const upper=lower+unknown;
  return {value:count<lower||count>upper?false:lower===upper?true:null,lower,upper,domain_size:d.length,unknown};
}
export function evaluateCandidateV2(input,context){
  const a=parseCandidateV2(input),f=unmarked(a);
  require(record(context),"invalid evaluation context");
  if(context.kind==="cardinality"){
    fields(context,["kind","predicate","model"]);
    require(f.kind==="exactly","cardinality requires a top-level exact quantifier");
    const body=f.formula;
    require(body.kind==="atom"&&body.predicate.kind==="root"&&unaryRoot(body.predicate.id)&&
      body.args.length===1&&body.args[0].kind==="variable"&&body.args[0].id===f.variable,"unsupported cardinality formula");
    require(context.predicate===body.predicate.id,"predicate grounding mismatch");
    return {kind:"cardinality",predicate:context.predicate,count:f.count,...exactMembership(f.count,context.model)};
  }
  if(context.kind==="entity_causal"){
    fields(context,["kind","model","binding"]);
    require(f.kind==="entityCause","entity causal evaluation requires a top-level entity-cause claim");
    // These terms are only symbolic labels; their referents and attribution are
    // explicitly supplied by the binding, never inferred from the sentence.
    require([f.causer,f.affected].every(t=>["pronoun","name"].includes(t.kind)),"unsupported entity grounding");
    fields(context.binding,["surface","action_event","outcome_event"]);
    const mapped=parseCandidateV2(context.binding.surface);
    unmarked(mapped);
    require(generateCandidateV2(mapped)===generateCandidateV2(a),"entity claim grounding mismatch");
    const {action_event,outcome_event}=context.binding;
    require(id(action_event)&&id(outcome_event)&&action_event!==outcome_event,"invalid distinct event IDs");
    return {kind:"entity_causal",grounding_assumption:"supplied_not_inferred",
      binding:{surface:generateCandidateV2(a),action_event,outcome_event},
      witness:butForWitness(context.model,action_event,outcome_event)};
  }
  // The previous modal/event-cause evaluator retains its original admitted subset.
  return evaluateCandidate(input,context);
}
