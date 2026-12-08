import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {parseCandidate,ReferenceRejection} from "./candidate-parser.mjs";
import {parseSentence} from "../parser/index.mjs";
import {parseReference} from "./reference-parser.mjs";
import {generate} from "../generator/index.mjs";
import {analyzeCandidate,evaluateCandidate} from "./candidate-surface.mjs";
import {candidateDev96Pilot} from "./candidate-dev96.mjs";
import {dev96Pilot} from "./dev96-structural-pilot.mjs";
import {compileGrammar,analyze} from "./grammar-ll1.mjs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const json=p=>JSON.parse(read(p));
const rows=[];
function check(name,fn){try{fn();rows.push({name,passed:true});}catch(e){rows.push({name,passed:false,error:String(e?.message??e)});}}
const newWords=["po","ni","do","pu","ca"], roots=json("lexicon/roots.json"), particles=json("lexicon/particles.json");
const grammar=analyze(compileGrammar(read("specification/semantic-surface-candidate.ebnf")));
check("candidate grammar LL1",()=>assert.deepEqual([grammar.conflicts,grammar.cycles,grammar.unproductive],[[],[],[]]));
check("candidate particles distinct from current inventory",()=>{
  assert.equal(new Set(newWords).size,5);
  for(const w of newWords){assert.match(w,/^[pbtdkgmnfszhclryw]?[aeiou]n?$/);assert.ok(!Object.hasOwn(roots,w)&&!Object.hasOwn(particles,w));}
});
// Prior public examples are a separate compatibility oracle, not new semantic gold.
for(const [i,row] of json("corpus/examples.json").entries()){
  const s=typeof row==="string"?row:row.text;
  check("legacy positive "+i,()=>{const a=parseSentence(s);assert.deepEqual(parseCandidate(s),a);assert.deepEqual(parseCandidate(generate(a)),a);});
}
for(const [i,row] of json("corpus/negative.json").entries()){
  const s=typeof row==="string"?row:row.text;
  check("legacy negative "+i,()=>assert.throws(()=>parseCandidate(s),ReferenceRejection));
}
const modal={"po":"possible","ni":"necessary","do":"obligatory","pu":"permitted"};
for(const [w,op] of Object.entries(modal)){
  const s=w+" ke mi sana ki.";
  check("modal syntax "+w,()=>{
    const a=analyzeCandidate(s);
    assert.deepEqual(a.ast.formula,{kind:"unary",op:w,formula:parseSentence("mi sana.").formula});
    assert.equal(a.canonical,w+" ke go sana ra mi ki.");
    assert.equal(a.meaning.formula.op,op);
    assert.deepEqual(parseCandidate(a.canonical),a.ast);
    assert.throws(()=>parseSentence(s));assert.throws(()=>parseReference(s));
  });
}
const cause="ca ke mi biba lo pani ki ke mi sana ki.";
check("event cause structural direction",()=>{
  const a=analyzeCandidate(cause);
  assert.equal(a.meaning.formula.op,"cause_event");
  assert.equal(a.meaning.formula.left.predicate.id,"drink");
  assert.equal(a.meaning.formula.right.predicate.id,"healthy");
  assert.deepEqual(parseCandidate(a.canonical),a.ast);
  assert.throws(()=>parseSentence(cause));
});
check("ma still placeholder",()=>assert.equal(analyzeCandidate("mi ma sana tu.").meaning.formula.predicate.kind,"causation_placeholder"));
check("quoted candidate words untouched",()=>assert.equal(analyzeCandidate('mi mira la "po ni do pu ca".').ast.formula.args[1].value,"po ni do pu ca"));
check("modal inside proposition",()=>{
  const a=analyzeCandidate("mi sabi ke po ke tu sana ki ki.");
  assert.equal(a.meaning.formula.arguments[1].value.formula.op,"possible");
  assert.deepEqual(parseCandidate(a.canonical),a.ast);
});
check("modal inside quantifier preserves bound variable",()=>{
  const a=analyzeCandidate("an za ke po ke za sana ki ki.");
  assert.deepEqual(a.meaning.formula.formula.formula.arguments[0].value,{kind:"bound",index:0});
  assert.deepEqual(parseCandidate(a.canonical),a.ast);
});
check("report marker retained structurally",()=>assert.equal(analyzeCandidate("he "+cause).meaning.epistemic_claim,"report_claim"));
for(const s of ["po mi sana.","po ke mi sana.","po ke mi sana ki ki.","mi po sana.","ca ke mi sana ki.","ca ke mi sana ki ke tu sana.","ca ke za sana ki ke mi sana ki.","ni ke mi ama ke tu sana ki ki.","po ke mi sana ki ca ke mi sana ki ke tu sana ki."]){
  check("candidate invalid "+s,()=>assert.throws(()=>parseCandidate(s),ReferenceRejection));
}
for(const n of [127,128]){
  const s="po ke ".repeat(n)+"mi sana"+" ki".repeat(n)+".";
  check("candidate depth "+n,()=>{if(n===127){const a=analyzeCandidate(s);assert.deepEqual(parseCandidate(a.canonical),a.ast);}else assert.throws(()=>parseCandidate(s),ReferenceRejection);});
}
check("candidate canonical size bound",()=>{
  const s='po ke mi mira la "'+"A".repeat(16350)+'" ki.';
  const a=analyzeCandidate(s);assert.ok(a.canonical.length<=16384);
  assert.throws(()=>parseCandidate(s.replace("A".repeat(16350),"A".repeat(16360))),ReferenceRejection);
});
const modalModel={worlds:[{id:"w",facts:{}},{id:"a",facts:{healthy:true}},{id:"b",facts:{healthy:false}},{id:"c",facts:{healthy:null}}],alethic:{w:["a","b","c"]},deontic:{w:["b"]}};
const modalContext={kind:"modal",model:modalModel,world:"w",bindings:[{surface:"mi sana.",id:"healthy"}]};
const ev=s=>evaluateCandidate(s,modalContext).value;
for(const [s,expected] of [["po ke mi sana ki.",true],["ni ke mi sana ki.",false],["do ke mi sana ki.",false],["pu ke mi sana ki.",false],["no ke po ke mi sana ki ki.",false],["ni ke go sana ra mi ki.",false]]){
  check("grounded modal "+s,()=>assert.equal(ev(s),expected));
}
check("missing valuation is unknown",()=>assert.equal(evaluateCandidate("po ke mi sana ki.",{...modalContext,model:{...modalModel,alethic:{w:["c"]}}}).value,null));
check("missing accessibility is unknown",()=>assert.equal(evaluateCandidate("ni ke mi sana ki.",{...modalContext,model:{...modalModel,alethic:{}}}).value,null));
check("empty accessibility is known",()=>assert.equal(evaluateCandidate("ni ke mi sana ki.",{...modalContext,model:{...modalModel,alethic:{w:[]}}}).value,true));
check("missing grounding rejected",()=>assert.throws(()=>ev("po ke tu sana ki."),/missing explicit grounding/));
check("duplicate canonical grounding rejected",()=>assert.throws(()=>evaluateCandidate("po ke mi sana ki.",{...modalContext,bindings:[...modalContext.bindings,{surface:"go sana ra mi.",id:"other"}]}),/duplicate grounding/));
check("unknown model world rejected",()=>assert.throws(()=>evaluateCandidate("po ke mi sana ki.",{...modalContext,world:"missing"})));
for(const s of ["ka po ke mi sana ki.","he po ke mi sana ki.","pa ke mi sana ki.","an za ke za sana ki.","mi ma sana tu.","mi ama ho.","mi sabi ke tu sana ki."]){
  check("not truth-evaluable "+s,()=>assert.throws(()=>ev(s)));
}
const eq=(id,expression)=>({id,expression});
const direct={exogenous:{u:true},equations:[eq("x",["atom","u"]),eq("y",["atom","x"])]};
const common={exogenous:{u:true},equations:[eq("x",["atom","u"]),eq("y",["atom","u"])]};
const over={exogenous:{u:true},equations:[eq("x",["atom","u"]),eq("z",["atom","u"]),eq("y",["or",["atom","x"],["atom","z"]])]};
const causalContext={kind:"causal",model:direct,bindings:[{surface:"mi biba lo pani.",id:"x"},{surface:"mi sana.",id:"y"}]};
check("event causal direct",()=>assert.equal(evaluateCandidate(cause,causalContext).witness.status,"supported_in_model"));
check("event causal confounded",()=>assert.equal(evaluateCandidate(cause,{...causalContext,model:common}).witness.status,"not_established"));
check("event causal overdetermined",()=>assert.equal(evaluateCandidate(cause,{...causalContext,model:over}).witness.status,"not_established"));
check("event causal reversed",()=>assert.equal(evaluateCandidate("ca ke mi sana ki ke mi biba lo pani ki.",causalContext).witness.status,"not_established"));
check("marked cause not inferred",()=>assert.throws(()=>evaluateCandidate("he "+cause,causalContext),/marked sentence/));
check("implication not cause",()=>assert.throws(()=>evaluateCandidate(cause.replace(/^ca/,"si"),causalContext),/top-level event-cause/));
check("missing event grounding",()=>assert.throws(()=>evaluateCandidate(cause,{...causalContext,bindings:causalContext.bindings.slice(1)}),/missing explicit grounding/));
check("same event IDs not a witness",()=>assert.throws(()=>evaluateCandidate(cause,{...causalContext,bindings:causalContext.bindings.map(x=>({...x,id:"x"}))})));
let baseline=null,pilot=null,added=[];
check("fixed dev96 baseline and candidate coverage",()=>{
  baseline=dev96Pilot();pilot=candidateDev96Pilot();
  assert.equal(baseline.all.structural_match,82);assert.equal(baseline.all.total,96);assert.equal(pilot.all.total,96);
  assert.equal(pilot.all.structural_match,89);assert.equal(pilot.all.failed,0);
  assert.equal(baseline.manifest_sha256,pilot.manifest_sha256);
  for(let i=0;i<96;i++){
    const a=baseline.rows[i],b=pilot.rows[i];
    assert.equal(a.id,b.id);assert.deepEqual(a.target,b.target);
    if(a.status==="structural_match"){
      assert.equal(b.status,"structural_match");assert.deepEqual(parseCandidate(b.surface),parseSentence(a.surface));
      assert.deepEqual(b.actual_structure,a.actual_structure);
    }else if(b.status==="structural_match"){added.push(b.id);assert.throws(()=>parseSentence(b.surface));}
    else assert.equal(b.reason,a.reason);
  }
  assert.deepEqual(added,["dev-tense_modality-12","dev-tense_modality-13","dev-tense_modality-14","dev-tense_modality-15","dev-tense_modality-16","dev-causality_evidence-09","dev-causality_evidence-14"]);
});
const paths=["specification/semantic-surface-candidate.ebnf","specification/semantic-surface-candidate.md","specification/semantic-surface-v2.ebnf","evaluation/candidate-v2-generator.mjs","evaluation/candidate-parser.mjs","evaluation/candidate-meaning.mjs","evaluation/candidate-dev96.mjs","evaluation/candidate-surface.mjs","evaluation/candidate-surface-check.mjs",".github/workflows/candidate-surface.yml","evaluation/modal-causal-kernel.mjs","evaluation/reference-parser.mjs","evaluation/meaning-ir.mjs","evaluation/dev96-structural-pilot.mjs","evaluation/grammar-ll1.mjs","parser/index.mjs","generator/index.mjs","lexicon/roots.json","lexicon/particles.json","lexicon/validate.mjs","specification/grammar.ebnf","evaluation/issue8.mjs","evaluation/dev96.json","evaluation/issue8-manifest.json","corpus/examples.json","corpus/negative.json"];
const report={schema:"samalinga-candidate-surface-v1",scope:"public_development_candidate_not_adopted",checked_out_commit:process.env.GITHUB_SHA??null,node_version:process.version,
  source_sha256:Object.fromEntries(paths.map(p=>[p,createHash("sha256").update(readFileSync(new URL("../"+p,import.meta.url))).digest("hex")])),
  total:rows.length,passed:rows.filter(r=>r.passed).length,failures:rows.filter(r=>!r.passed),rows,
  grammar:{rules:grammar.rules,productions:grammar.productions,conflicts:grammar.conflicts,cycles:grammar.cycles,unproductive:grammar.unproductive},
  baseline:baseline?.all??null,candidate:pilot,added_structural_matches:added,language_surface_adoption:"not_adopted",independent_holdout:"not_accessed",comparative_superiority:"not_evaluated"};
console.log(JSON.stringify(report,null,2));if(report.passed!==report.total)process.exitCode=1;
