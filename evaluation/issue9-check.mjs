// Public development differential tests for Issue #9. No external or holdout data.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {isDeepStrictEqual as equal} from "node:util";
import {parseSentence as parse} from "../parser/index.mjs";
import {generate} from "../generator/index.mjs";
import {compileGrammar,analyze,recognize} from "./grammar-ll1.mjs";
import {parseReference,ReferenceRejection} from "./reference-parser.mjs";
import {boundaryPilot} from "./reference-boundaries.mjs";
import {boundaryEvidenceChecks} from "./boundary-evidence-check.mjs";
import {dev96Pilot} from "./dev96-structural-pilot.mjs";

const COUNT=10000, SEED=0x53414d39;
const paths=[
  "specification/grammar.ebnf","lexicon/roots.json","lexicon/particles.json",
  "lexicon/validate.mjs","parser/index.mjs","generator/index.mjs",
  "evaluation/grammar-ll1.mjs","evaluation/issue9-check.mjs","evaluation/issue9.md",
  ".github/workflows/issue9.yml","evaluation/reference-parser.mjs",
  "evaluation/reference-boundaries.mjs","evaluation/boundary-evidence-check.mjs","evaluation/dev96-structural-pilot.mjs",
  "evaluation/meaning-ir.mjs","evaluation/issue8.mjs","evaluation/dev96.json",
  "evaluation/issue8-manifest.json","specification/semantics.md","specification/phonology.md"
];
const bytes=Object.fromEntries(paths.map(p=>[p,readFileSync(new URL("../"+p,import.meta.url))]));
const roots=JSON.parse(bytes["lexicon/roots.json"].toString("utf8"));
const particles=JSON.parse(bytes["lexicon/particles.json"].toString("utf8"));
const grammar=analyze(compileGrammar(bytes["specification/grammar.ebnf"].toString("utf8")));
assert.deepEqual([grammar.conflicts,grammar.cycles,grammar.unproductive],[[],[],[]]);

// Manually specified oracle frames from the current draft specification.
// Do not infer expected argument types from runtime parser output. Drift fails closed.
const frames={
  ama:"ee",suki:"ee",pani:"e",manu:"e",kitabu:"e",cai:"e",mira:"ee",soma:"ee",
  sabi:"ep",dona:"eee",yau:"ep",biba:"ee",safari:"eeee",sana:"e",hao:"e",
  luma:"e",munda:"e",linga:"e",biyo:"e",sama:"ee"
};
const rootIds=Object.keys(frames), unaryIds=rootIds.filter(id=>frames[id]==="e");
const pronouns=["mi","tu","ta","nu","li"], variables=["za","ze","zi","zo","zu"];
const tenses=["pa","na","fu"], unaryOps=["no",...tenses], binaryOps=["e","o","eo","si","bi"];
const slots=["ra","re","ri","ro","ru"], moods=["ka","pe"], evidence=["se","he","du","te","ha","ne"];
assert.deepEqual(Object.keys(roots).sort(),[...rootIds].sort());
for(const id of rootIds){
  assert.equal(roots[id].arity,frames[id].length);
  assert.deepEqual(roots[id].arguments.map(a=>a.type),[...frames[id]].map(t=>t==="e"?"entity":"proposition"));
}
for(const [category,ids] of Object.entries({pronoun:pronouns,variable:variables,tense:tenses,binary:binaryOps,position:slots,mood:moods,evidence,quantifier:["an","en"]})){
  assert.deepEqual(Object.keys(particles).filter(id=>particles[id].category===category).sort(),[...ids].sort());
}

// Independent abstract lexical scanner: JSON name syntax, ASCII words, whitespace,
// and period. Name semantics, binding, argument typing and resource admission are
// intentionally NOT enforced here. The LL(1) recognizer is derived from actual EBNF.
function abstractTokens(s){
  const out=[];let i=0;
  const ws=c=>c!==undefined&&/\s/u.test(c), letter=c=>c!==undefined&&c>="a"&&c<="z";
  while(i<s.length){
    if(ws(s[i])){i++;continue;}
    if(s[i]==='"'){
      let j=i+1,closed=false;
      while(j<s.length){
        if(s[j]==="\\"){j+=2;continue;}
        if(s[j]==='"'){closed=true;j++;break;}
        j++;
      }
      if(!closed)return null;
      try{if(typeof JSON.parse(s.slice(i,j))!=="string")return null;}catch{return null;}
      out.push("@name");i=j;
    }else if(s[i]==="."){out.push(".");i++;}
    else if(letter(s[i])){
      const start=i++;
      while(letter(s[i]))i++;
      const word=s.slice(start,i);
      out.push(Object.hasOwn(frames,word)?"@root":word);
    }else return null;
    if(i<s.length&&!ws(s[i])&&s[i]!==".")return null;
  }
  return out;
}
function syntax(s){
  const tokens=abstractTokens(s);
  return {lexical:tokens!==null,syntax:tokens!==null&&recognize(tokens,grammar)};
}

// Build expected AST, surface text and canonical text together from typed
// construction rules. Neither parse() nor generate() is used by this oracle.
let state=SEED>>>0;
function next(){state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;}
const pick=xs=>xs[next()%xs.length];
const triple=(ast,surface,canonical=surface)=>({ast,surface,canonical});
const root=id=>triple({kind:"root",id},id);
const pronoun=id=>triple({kind:"pronoun",id},id);
const variable=id=>triple({kind:"variable",id},id);
const hole=()=>triple({kind:"unspecified"},"ho");
const name=(value,quoted=JSON.stringify(value))=>triple({kind:"name",value},"la "+quoted,"la "+JSON.stringify(value));
function joined(ids){
  let ast=root(ids[0]).ast;
  for(const id of ids.slice(1))ast={kind:"andPredicate",left:ast,right:root(id).ast};
  return triple(ast,ids.join(" jo "));
}
const caused=p=>triple({kind:"causePredicate",predicate:p.ast},"ma "+p.surface,"ma "+p.canonical);
const ref=p=>triple({kind:"reference",predicate:p.ast},"lo "+p.surface,"lo "+p.canonical);
const group=s=>"ke "+s+" ki";
const prop=f=>triple({kind:"proposition",formula:f.ast},group(f.surface),group(f.canonical));
const unary=(op,f)=>triple({kind:"unary",op,formula:f.ast},op+" "+group(f.surface),op+" "+group(f.canonical));
const binary=(op,a,b)=>triple({kind:"binary",op,left:a.ast,right:b.ast},op+" "+group(a.surface)+" "+group(b.surface),op+" "+group(a.canonical)+" "+group(b.canonical));
const quant=(op,v,f)=>triple({kind:"quantifier",op,variable:v,formula:f.ast},op+" "+v+" "+group(f.surface),op+" "+v+" "+group(f.canonical));
function atom(p,args,style="positional",implicit=[]){
  const ast={kind:"atom",predicate:p.ast,args:args.map(a=>a.ast)};
  const tagged=(a,i,side)=>slots[i]+" "+a[side];
  const canonical="go "+p.canonical+" "+args.map((a,i)=>tagged(a,i,"canonical")).join(" ");
  let surface;
  if(style==="tagged"){
    // All but the anchor may be omitted only if their expected value is unspecified.
    const kept=args.map((a,i)=>({a,i})).filter(({a,i})=>i===0||a.ast.kind!=="unspecified");
    surface="go "+p.surface+" "+kept.reverse().map(({a,i})=>tagged(a,i,"surface")).join(" ");
  }else if(style==="mixed"){
    const trailing=args.map((a,i)=>({a,i})).filter(({a,i})=>i>0&&a.ast.kind!=="unspecified");
    surface=[args[0].surface,p.surface,...trailing.reverse().map(({a,i})=>tagged(a,i,"surface"))].join(" ");
  }else surface=[args[0].surface,...implicit,p.surface,...args.slice(1).map(a=>a.surface)].join(" ");
  let result=triple(ast,surface,canonical);
  for(const op of [...implicit].reverse()){
    result={ast:{kind:"unary",op,formula:result.ast},surface,canonical:op+" "+group(result.canonical)};
  }
  return result;
}
function entity(env){
  const options=["pronoun","hole","ref","name","name",...(env.length?["variable","variable"]:[])];
  switch(pick(options)){
    case "pronoun":return pronoun(pick(pronouns));
    case "hole":return hole();
    case "variable":return variable(pick(env));
    case "ref":return ref(next()%3===0?joined([pick(unaryIds),pick(unaryIds)]):root(pick(unaryIds)));
    case "name":{
      const value=pick(["A B","A\"B","A\\B","名😀","é","e\u0301","😀","Café","東港"]);
      return value==="😀"&&next()%2===0?name(value,'"\\uD83D\\uDE00"'):name(value);
    }
  }
}
function makeRoot(id,first,env,depth,style,implicit=[]){
  const args=[first];
  for(const t of frames[id].slice(1)){
    args.push(t==="e"?entity(env):next()%4===0?hole():prop(randomFormula(env,Math.max(0,depth-1))));
  }
  return atom(root(id),args,style,implicit);
}
function randomFormula(env,depth){
  const k=depth>0?next()%6:0;
  if(k===1)return unary(pick(unaryOps),randomFormula(env,depth-1));
  if(k===2)return binary(pick(binaryOps),randomFormula(env,depth-1),randomFormula(env,depth-1));
  if(k===3){const v=pick(variables);return quant(pick(["an","en"]),v,randomFormula([...env,v],depth-1));}
  if(k===4)return atom(caused(joined([pick(unaryIds),pick(unaryIds)])),[entity(env),entity(env)],pick(["positional","tagged","mixed"]));
  if(k===5)return atom(joined([pick(unaryIds),pick(unaryIds)]),[entity(env)]);
  const id=pick(depth>0?rootIds:rootIds.filter(id=>!frames[id].includes("p")));
  return makeRoot(id,entity(env),env,depth,pick(["positional","tagged","mixed"]));
}
function sentence(f,mark=null,dot=true){
  const prefix=mark?mark+" ":"";
  return triple({kind:"sentence",mood:moods.includes(mark)?mark:null,evidence:evidence.includes(mark)?mark:null,formula:f.ast},
    prefix+f.surface+(dot?".":""),prefix+f.canonical+".");
}
const families=["positional","reordered_tags","mixed_omitted_slots","implicit_tense_negation","explicit_unary","binary","nested_quantifier","proposition_argument","causative","predicate_conjunction"];
function generated(i){
  const family=families[i%families.length], id=rootIds[Math.floor(i/families.length)%rootIds.length];
  const anchor=name("g"+String(i).padStart(5,"0"));
  const core=(style="positional",env=[],implicit=[])=>makeRoot(id,anchor,env,3,style,implicit);
  let f;
  switch(family){
    case "positional":f=core();break;
    case "reordered_tags":f=core("tagged");break;
    case "mixed_omitted_slots":f=core("mixed");break;
    case "implicit_tense_negation":f=core("positional",[],[pick(tenses),"no"]);break;
    case "explicit_unary":f=unary(pick(unaryOps),unary(pick(unaryOps),core("tagged")));break;
    case "binary":f=binary(pick(binaryOps),core(pick(["positional","tagged","mixed"])),randomFormula([],3));break;
    case "nested_quantifier":{
      const a=pick(variables),b=next()%4===0?a:pick(variables.filter(v=>v!==a));
      const bound=atom(root("ama"),[variable(a),variable(b)],"tagged");
      f=quant(pick(["an","en"]),a,quant(pick(["an","en"]),b,binary(pick(binaryOps),core("mixed",[a,b]),bound)));break;
    }
    case "proposition_argument":f=atom(root(pick(["sabi","yau"])),[entity([]),prop(core("tagged"))],pick(["positional","tagged","mixed"]));break;
    case "causative":f=atom(caused(joined([pick(unaryIds),pick(unaryIds)])),[anchor,entity([])],pick(["positional","tagged","mixed"]));break;
    case "predicate_conjunction":f=atom(joined(Array.from({length:2+next()%3},()=>pick(unaryIds))),[anchor]);break;
  }
  const mark=pick([null,...moods,...evidence]);
  // Deliberately vary legal whitespace, but do not rewrite the contents of names.
  const result=sentence(f,mark,i%2===0);
  if(i%4===1)result.surface="\t"+result.surface+" \n";
  return {...result,family};
}

// Each invalid mutation has a known valid source; exactly one targeted edit
// creates a counterexample to a specific lexical, grammatical or admission rule.
// Abstract syntax may accept semantic/name-invalid inputs; that is expected.
const mutationFamilies=[
  "unknown_root","invalid_character","missing_boundary","missing_group_close",
  "extra_period","go_missing_tag","duplicate_sentence_marker","missing_quoted_name",
  "unbound_variable","duplicate_slot","slot_out_of_range","entity_in_proposition_slot",
  "proposition_in_entity_slot","nonunary_join","nested_causative","invalid_decoded_name"
];
const referenceReasons={
  unknown_root:"syntax",invalid_character:"lexical",missing_boundary:"boundary",
  missing_group_close:"syntax",extra_period:"syntax",go_missing_tag:"syntax",
  duplicate_sentence_marker:"syntax",missing_quoted_name:"syntax",
  unbound_variable:"free_variable",duplicate_slot:"duplicate_slot",slot_out_of_range:"arity",
  entity_in_proposition_slot:"argument_type",proposition_in_entity_slot:"argument_type",
  nonunary_join:"join_type",nested_causative:"cause_type",invalid_decoded_name:"name"
};
function mutation(i){
  const family=mutationFamilies[i%mutationFamilies.length], j=Math.floor(i/mutationFamilies.length);
  const a='la "m'+String(i).padStart(5,"0")+'"';
  const u=unaryIds[j%unaryIds.length], u2=unaryIds[Math.floor(j/3)%unaryIds.length];
  const entities=rootIds.filter(id=>frames[id]==="ee");
  const e=entities[Math.floor(j/7)%entities.length], p=["sabi","yau"][j%2];
  const t=pronouns[Math.floor(j/11)%pronouns.length], v=variables[Math.floor(j/13)%variables.length];
  const op=unaryOps[Math.floor(j/17)%unaryOps.length], bop=binaryOps[Math.floor(j/19)%binaryOps.length];
  const q=["an","en"][Math.floor(j/23)%2], bound=variables.filter(x=>x!==v)[Math.floor(j/29)%4];
  const sibling=t+" "+u2, proposition="ke "+sibling+" ki";
  // The same targeted fault is exercised in five kinds of surrounding formulas.
  // Quantifier contexts deliberately do not bind the mutated free variable.
  const context=s=>{
    switch(j%5){
      case 0:return s;
      case 1:return op+" "+group(s);
      case 2:return bop+" "+group(s)+" "+group(sibling);
      case 3:return q+" "+bound+" "+group(bop+" "+group(s)+" "+group(bound+" "+u2));
      case 4:return t+" "+p+" "+group(s);
    }
  };
  let base,mutant,reason,lexical=true,abstract=false;
  let mark=([null,...moods,...evidence])[Math.floor(j/31)%9], extraPeriod=false, secondMark=null;
  let alreadyContextual=false;
  switch(family){
    case "unknown_root":base=a+" "+u;mutant=a+" zzzq";reason="Unknown or missing root";break;
    case "invalid_character":base=a+" "+u;mutant=a+" #"+u;reason="Invalid character";lexical=false;break;
    case "missing_boundary":base=a+" "+u;mutant=a+u;reason="Missing token boundary";lexical=false;break;
    case "missing_group_close":{
      const inner=context(a+" "+u);base=op+" "+group(inner);mutant=op+" ke "+inner;reason="Expected ki";alreadyContextual=true;break;
    }
    case "extra_period":base=a+" "+u;mutant=base;extraPeriod=true;reason="Unexpected trailing token";break;
    case "go_missing_tag":base=bop+" "+group(a+" "+u)+" "+group("go "+u2+" ra "+t);mutant=bop+" "+group(a+" "+u)+" "+group("go "+u2);reason="go requires tagged argument";break;
    case "duplicate_sentence_marker":base=a+" "+u;mutant=base;mark=moods[j%2];secondMark=evidence[j%evidence.length];reason="Expected term";break;
    case "missing_quoted_name":base=a+" "+e+' la "A"';mutant=a+" "+e+" la";reason="Expected quoted name";break;
    case "unbound_variable":base=a+" "+e+" "+t;mutant=a+" "+e+" "+v;reason="Unbound variable "+v;abstract=true;break;
    case "duplicate_slot":base="go "+e+" ra "+a+" re "+t;mutant="go "+e+" ra "+a+" ra "+t;reason="Duplicate argument";abstract=true;break;
    case "slot_out_of_range":base="go "+u+" ra "+a;mutant=base+" "+slots[1+j%4]+" "+t;reason="Argument out of range";abstract=true;break;
    case "entity_in_proposition_slot":base=a+" "+p+" "+proposition;mutant=a+" "+p+" "+t;reason="Argument type mismatch";abstract=true;break;
    case "proposition_in_entity_slot":base=a+" "+e+" "+t;mutant=a+" "+e+" "+proposition;reason="Argument type mismatch";abstract=true;break;
    case "nonunary_join":base=a+" "+u+" jo "+u2;mutant=a+" "+u+" jo "+e;reason="jo requires unary entity predicates";abstract=true;break;
    case "nested_causative":base=a+" ma "+u+" "+t;mutant=a+" ma ma "+u+" "+t;reason="ma requires unary entity predicate";abstract=true;break;
    case "invalid_decoded_name":{
      const invalid=['"A\\u007fB"','"A\\u0085B"','"\\ud800"','"   "'][j%4];
      base=a+" "+e+' la "Valid"';mutant=a+" "+e+" la "+invalid;reason="Invalid name";abstract=true;break;
    }
  }
  if(!alreadyContextual){base=context(base);mutant=context(mutant);}
  const prefix=mark?mark+" ":"";
  base=prefix+base+".";
  mutant=prefix+(secondMark?secondMark+" ":"")+mutant+"."+(extraPeriod?".":"");
  return {family,base,mutant,reason,lexical,abstract};
}
const sha=b=>createHash("sha256").update(b).digest("hex");
const generatedHash=createHash("sha256"), mutationHash=createHash("sha256");
const generatedSeen=new Set(), mutationSeen=new Set(), baseSeen=new Set(), shapes=new Set(), mutationShapes=new Set();
const generatedStats=Object.fromEntries(families.map(f=>[f,{total:0,passed:0}]));
const mutationStats=Object.fromEntries(mutationFamilies.map(f=>[f,{total:0,passed:0}]));
const failures=[];
const rootCoverage=new Map(rootIds.map(id=>[id,0]));
const syntaxCounts={generated_surfaces_accepted:0,generated_canonical_accepted:0,mutation_bases_accepted:0,
  mutants_lexical_rejected:0,mutants_syntax_rejected_after_lexical:0,mutants_abstract_syntax_accepted:0};
let generatedPass=0,mutantPass=0;
const typedCounts={generated_surfaces_matched:0,generated_canonical_matched:0,mutation_bases_matched:0,mutants_rejected:0};
function check(condition,message){if(!condition)throw Error(message);}
function collectRoots(n){
  if(n&&typeof n==="object"){
    if(n.kind==="root")rootCoverage.set(n.id,(rootCoverage.get(n.id)??0)+1);
    for(const v of Object.values(n))collectRoots(v);
  }
}
function record(h,x){h.update(JSON.stringify(x)+"\n");}
for(let i=0;i<COUNT;i++){
  const x=generated(i);generatedStats[x.family].total++;
  record(generatedHash,{i,...x});
  shapes.add(JSON.stringify(x.ast,(k,v)=>k==="value"?"<NAME>":v));
  collectRoots(x.ast);
  let observed=null,canonical=null,reparsed=null,observedSyntax=null,canonicalSyntax=null,referenceAst=null,referenceCanonical=null;
  try{
    check(!generatedSeen.has(x.surface),"duplicate generated surface");generatedSeen.add(x.surface);
    observedSyntax=syntax(x.surface);check(observedSyntax.lexical&&observedSyntax.syntax,"independent syntax rejected generated surface");syntaxCounts.generated_surfaces_accepted++;
    canonicalSyntax=syntax(x.canonical);check(canonicalSyntax.lexical&&canonicalSyntax.syntax,"independent syntax rejected expected canonical");syntaxCounts.generated_canonical_accepted++;
    observed=parse(x.surface);check(equal(observed,x.ast),"runtime AST differs from constructed oracle");
    referenceAst=parseReference(x.surface);check(equal(referenceAst,x.ast),"reference AST differs from constructed oracle");typedCounts.generated_surfaces_matched++;
    canonical=generate(observed);check(canonical===x.canonical,"generator differs from constructed canonical");
    reparsed=parse(canonical);check(equal(reparsed,x.ast),"canonical reparse differs from oracle");
    referenceCanonical=parseReference(canonical);check(equal(referenceCanonical,x.ast),"reference canonical AST differs from constructed oracle");typedCounts.generated_canonical_matched++;
    generatedPass++;generatedStats[x.family].passed++;
  }catch(e){failures.push({kind:"generated",index:i,family:x.family,input:x.surface,expected_ast:x.ast,expected_canonical:x.canonical,
    observed_ast:observed,observed_canonical:canonical,observed_reparse:reparsed,observed_syntax:observedSyntax,canonical_syntax:canonicalSyntax,
    reference_ast:referenceAst,reference_canonical_ast:referenceCanonical,error:String(e.message)});}
}
for(let i=0;i<COUNT;i++){
  const x=mutation(i);mutationStats[x.family].total++;record(mutationHash,{i,...x});
  mutationShapes.add(x.mutant.replace(/"m[0-9]{5}"/g,'"<NAME>"'));
  let observedSyntax=null,acceptedAst=null,runtimeError=null,referenceBase=null,referenceAccepted=null,referenceDiagnostic=null;
  try{
    check(x.base!==x.mutant,"mutation did not change input");
    check(!baseSeen.has(x.base),"duplicate mutation base");baseSeen.add(x.base);
    check(!mutationSeen.has(x.mutant),"duplicate mutant");mutationSeen.add(x.mutant);
    const b=syntax(x.base);check(b.lexical&&b.syntax,"independent syntax rejected mutation base");syntaxCounts.mutation_bases_accepted++;
    const baseAst=parse(x.base);
    referenceBase=parseReference(x.base);check(equal(referenceBase,baseAst),"reference mutation base AST differs");typedCounts.mutation_bases_matched++;
    check(equal(parse(generate(baseAst)),baseAst),"mutation base roundtrip failed");
    const m=observedSyntax=syntax(x.mutant);
    check(m.lexical===x.lexical&&m.syntax===x.abstract,"independent syntax classification differs from expected");
    if(!m.lexical)syntaxCounts.mutants_lexical_rejected++;
    else if(!m.syntax)syntaxCounts.mutants_syntax_rejected_after_lexical++;
    else syntaxCounts.mutants_abstract_syntax_accepted++;
    let error=null;
    try{acceptedAst=parse(x.mutant);}catch(e){error=e;runtimeError={name:e.name,message:e.message};}
    const locationPrefix=x.reason+(x.lexical?" at token ":" at ");
    check(error?.constructor===Error&&error.message.startsWith(locationPrefix)&&/^[0-9]+$/.test(error.message.slice(locationPrefix.length)),
      error?"unexpected rejection: "+error.name+": "+error.message:"runtime accepted invalid mutant");
    let referenceError=null;
    try{referenceAccepted=parseReference(x.mutant);}catch(e){referenceError=e;referenceDiagnostic={name:e.name,message:e.message,code:e.code??null};}
    check(referenceError instanceof ReferenceRejection&&referenceError.code===referenceReasons[x.family],
      referenceError?"reference unexpected rejection: "+referenceError.message:"reference accepted invalid mutant");
    typedCounts.mutants_rejected++;
    mutantPass++;mutationStats[x.family].passed++;
  }catch(e){failures.push({kind:"mutant",index:i,...x,observed_syntax:observedSyntax,accepted_ast:acceptedAst,runtime_error:runtimeError,
    reference_base_ast:referenceBase,reference_accepted_ast:referenceAccepted,reference_error:referenceDiagnostic,error:String(e.message)});}
}
const coverageOk=rootIds.every(id=>rootCoverage.get(id)>0)&&Object.values(generatedStats).every(x=>x.total===1000)&&Object.values(mutationStats).every(x=>x.total===625);
if(!coverageOk)failures.push({kind:"coverage",error:"family or root coverage mismatch"});
const boundaries=boundaryPilot(),dev96=dev96Pilot();
for(const row of boundaries.rows.filter(r=>!r.passed))failures.push({kind:"reference_boundary",...row});
let boundaryEvidence=null;
try{boundaryEvidence=boundaryEvidenceChecks();}
catch(e){failures.push({kind:"boundary_evidence_selfcheck",error:String(e?.message??e)});}
for(const row of dev96.rows.filter(r=>["error","mismatch"].includes(r.status)))failures.push({kind:"dev96_projection",...row});
// Frozen development projection scope, separately enumerated from the renderer.
// A new mapping or changed dataset requires an explicit reviewed scope update.
const expectedOutside={
  "dev-arguments_reference-09":"unmapped:ship",
  "dev-quantification_scope-16":"formula:exactly",
  "dev-tense_modality-12":"formula:possible","dev-tense_modality-13":"formula:necessary",
  "dev-tense_modality-14":"formula:obligatory","dev-tense_modality-15":"formula:permitted",
  "dev-tense_modality-16":"formula:possible",
  "dev-causality_evidence-07":"formula:cause_entity","dev-causality_evidence-08":"formula:cause_entity",
  "dev-causality_evidence-09":"formula:cause_event","dev-causality_evidence-11":"formula:cause_entity",
  "dev-causality_evidence-14":"formula:cause_event","dev-causality_evidence-15":"formula:evidence",
  "dev-causality_evidence-16":"formula:probability"
};
const actualOutside=Object.fromEntries(dev96.rows.filter(r=>r.status==="outside_current_projection").map(r=>[r.id,r.reason]));
if(dev96.all.total!==96||!equal(actualOutside,expectedOutside)||dev96.all.structural_match!==82)
  failures.push({kind:"dev96_scope",expected_outside:expectedOutside,observed_outside:actualOutside});
const report={
  schema:"samalinga-issue9-public-differential-v2",scope:"public_synthetic_development_only",
  checked_out_commit:process.env.GITHUB_SHA??null,node_version:process.version,seed:SEED,
  source_sha256:Object.fromEntries(paths.map(p=>[p,sha(bytes[p])])),
  grammar:{rules:grammar.rules,productions:grammar.productions,conflicts:grammar.conflicts,nonconsuming_cycles:grammar.cycles,unproductive:grammar.unproductive},
  generated:{total:COUNT,passed:generatedPass,unique_surfaces:generatedSeen.size,distinct_ast_shapes_ignoring_name_values:shapes.size,
    oracle:"constructed expected AST and canonical text, independent of parser/generator",cases_sha256:generatedHash.digest("hex"),families:generatedStats,root_occurrences:Object.fromEntries(rootCoverage)},
  mutated:{total:COUNT,passed:mutantPass,unique_mutants:mutationSeen.size,unique_valid_bases:baseSeen.size,distinct_mutants_ignoring_anchor_names:mutationShapes.size,
    oracle:"predetermined invalid edit, lexical/syntax classification and runtime rejection reason",cases_sha256:mutationHash.digest("hex"),families:mutationStats},
  independent_abstract_syntax:syntaxCounts,independent_typed_parser:typedCounts,reference_boundaries:boundaries,
  boundary_evidence_checks:boundaryEvidence,
  dev96_structural_pilot:dev96,failures,
  comparative_superiority:"not_evaluated",independent_holdout:"not_accessed",
  limitations:[
    "Finite public synthetic implementation tests, not a proof of all legal inputs.",
    "EBNF recognizer covers abstract syntax; independent table-driven typed parser compares AST and resource admission. Neither is a truth evaluator.",
    "Constructed ASTs are development oracles, not independently adjudicated multilingual semantic gold.",
    "dev96 mapping is a developer-authored structural pilot: 96 tasks remain in the denominator, and outside-projection is not linguistic impossibility.",
    "Unique generated inputs include distinct synthetic names; structural diversity is separately reported.",
    "Negative mutations test specified failures, not naturally occurring error prevalence.",
    "Mutations vary roots, arguments and surrounding formulas; distinct name-masked mutants are counted separately.",
    "No human, audio, third-party corpus, model, or language comparison was performed."
  ]
};
console.log(JSON.stringify(report,null,2));
if(failures.length||generatedPass!==COUNT||mutantPass!==COUNT)process.exitCode=1;
