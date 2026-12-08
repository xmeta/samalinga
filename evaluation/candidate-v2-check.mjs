import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {parseCandidate,parseCandidateV2,ReferenceRejection} from "./candidate-parser.mjs";
import {parseSentence} from "../parser/index.mjs";
import {generate} from "../generator/index.mjs";
import {generateCandidateV2} from "./candidate-v2-generator.mjs";
import {analyzeCandidateV2,evaluateCandidateV2,exactMembership} from "./candidate-v2-surface.mjs";
import {candidateDev96Pilot} from "./candidate-dev96.mjs";
import {compileGrammar,analyze} from "./grammar-ll1.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8"),json=p=>JSON.parse(read(p));
const rows=[];
function check(name,fn){try{fn();rows.push({name,passed:true});}catch(e){rows.push({name,passed:false,error:String(e?.message??e)});}}
const grammar=analyze(compileGrammar(read("specification/semantic-surface-v2.ebnf")));
check("LL1",()=>assert.deepEqual([grammar.conflicts,grammar.cycles,grammar.unproductive],[[],[],[]]));
check("provisional token inventory",()=>{
  const roots=json("lexicon/roots.json"),particles=json("lexicon/particles.json");
  for(const w of ["ce","ko"]){assert.match(w,/^[pbtdkgmnfszhclryw][aeiou]$/);assert.ok(!Object.hasOwn(roots,w)&&!Object.hasOwn(particles,w)&&!["po","ni","do","pu","ca"].includes(w));}
});
const exact='ko "2" za ke za manu ki.',entity="ce mi tu sana.";
check("exact canonical and scope",()=>{
  const a=analyzeCandidateV2(exact);
  assert.deepEqual(a.ast.formula,{kind:"exactly",count:2,variable:"za",formula:{kind:"atom",predicate:{kind:"root",id:"manu"},args:[{kind:"variable",id:"za"}]}});
  assert.equal(a.canonical,'ko "2" za ke go manu ra za ki.');
  assert.equal(a.meaning.schema,"meaning-structure-candidate-v2");
  assert.deepEqual(a.meaning.formula.formula.arguments[0].value,{kind:"bound",index:0});
  assert.deepEqual(parseCandidateV2(a.canonical),a.ast);
  assert.throws(()=>parseCandidate(exact),ReferenceRejection);assert.throws(()=>parseSentence(exact));
});
check("entity direction",()=>{
  const a=analyzeCandidateV2(entity),m=a.meaning.formula;
  assert.deepEqual(m,{kind:"entity_cause",causer:{kind:"context_index",id:"speaker"},affected:{kind:"context_index",id:"addressee"},predicate:{kind:"concept",id:"healthy"}});
  assert.equal(a.canonical,entity);assert.deepEqual(parseCandidateV2(a.canonical),a.ast);
  assert.throws(()=>parseCandidate(entity),ReferenceRejection);assert.throws(()=>parseSentence(entity));
});
check("legacy ma placeholder",()=>assert.equal(analyzeCandidateV2("mi ma sana tu.").meaning.formula.predicate.kind,"causation_placeholder"));
check("marked entity cause",()=>assert.equal(analyzeCandidateV2("he "+entity).meaning.epistemic_claim,"report_claim"));
check("nested scope/shadowing",()=>{
  const a=analyzeCandidateV2('an za ke ko "2" za ke ce za tu sana ki ki.');
  assert.equal(a.meaning.formula.formula.formula.causer.index,0);
  const b=analyzeCandidateV2('an za ke ko "2" ze ke ce za ze sana ki ki.');
  assert.equal(b.meaning.formula.formula.formula.causer.index,1);assert.equal(b.meaning.formula.formula.formula.affected.index,0);
});
check("escaped count canonicalized",()=>assert.equal(analyzeCandidateV2('ko "\\u0032" za ke za manu ki.').canonical,'ko "2" za ke go manu ra za ki.'));
for(const count of ["0","1","64"]){check("legal count "+count,()=>assert.equal(parseCandidateV2(exact.replace('"2"',JSON.stringify(count))).formula.count,Number(count)));}
for(const count of ["","00","01","65","-1","1.0","1e0"," 2","2 ","２","NaN","1\n"]){
  check("invalid count "+JSON.stringify(count),()=>assert.throws(()=>parseCandidateV2(exact.replace('"2"',JSON.stringify(count))),ReferenceRejection));
}
for(const s of ['ko 2 za ke za manu ki.','ko "2" mi ke mi manu ki.','ko "2" za ke ze manu ki.','ko "2" za ke za manu.','ce mi ho sana.','ce ke mi sana ki tu sana.','ce mi tu ama.','ce mi tu ma sana.','ce za tu sana.','ce mi tu sana jo manu.','ce mi tu.','ce mi tu sana ki.']){
  check("invalid syntax/type "+s,()=>assert.throws(()=>parseCandidateV2(s),ReferenceRejection));
}
for(const n of [127,128]){
  check("exact depth "+n,()=>{const s='ko "2" za ke '.repeat(n)+"za manu"+" ki".repeat(n)+".";
    if(n===127)assert.deepEqual(parseCandidateV2(generateCandidateV2(parseCandidateV2(s))),parseCandidateV2(s));else assert.throws(()=>parseCandidateV2(s),ReferenceRejection);});
}
check("entity canonical length boundary",()=>{
  const base='ce la "" tu sana.',n=16384-base.length;
  const s=base.replace('""','"'+"A".repeat(n)+'"');
  assert.equal(generateCandidateV2(parseCandidateV2(s)).length,16384);
  assert.throws(()=>parseCandidateV2(s+" "),ReferenceRejection);
  assert.throws(()=>parseCandidateV2(s.replace('" tu','A" tu')),ReferenceRejection);
});
check("exact canonical expansion boundary",()=>{
  const surface=n=>'ko "2" za ke za mira la "'+"A".repeat(n)+'" ki.';
  const overhead=generateCandidateV2(parseCandidateV2(surface(1))).length-1,n=16384-overhead;
  assert.equal(generateCandidateV2(parseCandidateV2(surface(n))).length,16384);
  assert.throws(()=>parseCandidateV2(surface(n+1)),e=>e instanceof ReferenceRejection&&e.code==="canonical_size");
});
// Independent oracle enumerates every completion for four-member partial domains.
const domain=["a","b","c","d"],vals=[true,false,null];
for(let i=0;i<81;i++){
  let x=i;const v=domain.map(()=>{const z=vals[x%3];x=Math.floor(x/3);return z;});
  const completions=[];
  for(let bits=0;bits<16;bits++){
    const a=domain.map((_,k)=>!!(bits&(1<<k)));
    if(v.every((z,k)=>z===null||z===a[k]))completions.push(a.filter(Boolean).length);
  }
  for(let n=0;n<=4;n++)check("completion oracle "+i+"/"+n,()=>{
    const matches=completions.map(k=>k===n),expected=matches.every(Boolean)?true:matches.every(x=>!x)?false:null;
    const facts=Object.fromEntries(domain.map((k,j)=>[k,v[j]]));
    const model={domain_complete:true,domain,facts},result=evaluateCandidateV2(exact.replace('"2"',JSON.stringify(String(n))),{kind:"cardinality",predicate:"manu",model});
    assert.equal(result.value,expected);assert.equal(result.lower,Math.min(...completions));assert.equal(result.upper,Math.max(...completions));
  });
}
check("empty complete domain",()=>{assert.equal(exactMembership(0,{domain_complete:true,domain:[],facts:{}}).value,true);assert.equal(exactMembership(1,{domain_complete:true,domain:[],facts:{}}).value,false);});
check("missing fact is unknown",()=>assert.deepEqual(exactMembership(2,{domain_complete:true,domain:["a","b"],facts:{a:true}}),{value:null,lower:1,upper:2,domain_size:2,unknown:1}));
check("64-member boundary",()=>{const d=Array.from({length:64},(_,i)=>"x"+i);assert.equal(exactMembership(64,{domain_complete:true,domain:d,facts:Object.fromEntries(d.map(x=>[x,true]))}).value,true);});
const model={domain_complete:true,domain:["a","b"],facts:{a:true,b:false}},ctx={kind:"cardinality",predicate:"manu",model};
for(const m of [{...model,domain_complete:false},{...model,domain:["a","a"]},{...model,domain:new Array(1)},{...model,domain:[{}]},{...model,domain:Array.from({length:65},(_,i)=>"x"+i)},{...model,facts:{c:true}},{...model,facts:{a:1}},{...model,facts:[]},{...model,extra:true}]){
  check("invalid domain "+JSON.stringify(m),()=>assert.throws(()=>exactMembership(2,m)));
}
for(const n of [65,-1,1.5,"2",null])check("invalid API count "+JSON.stringify(n),()=>assert.throws(()=>exactMembership(n,model)));
check("predicate mismatch",()=>assert.throws(()=>evaluateCandidateV2(exact,{...ctx,predicate:"sana"}),/predicate grounding mismatch/));
for(const s of ["ka "+exact,'ko "2" za ke mi manu ki.','ko "2" za ke za ama tu ki.','ko "2" za ke no ke za manu ki ki.'])check("unsupported cardinality "+s,()=>assert.throws(()=>evaluateCandidateV2(s,ctx)));
const eq=(id,expression)=>({id,expression}),direct={exogenous:{u:true},equations:[eq("x",["atom","u"]),eq("y",["atom","x"])]},common={exogenous:{u:true},equations:[eq("x",["atom","u"]),eq("y",["atom","u"])]},over={exogenous:{u:true},equations:[eq("x",["atom","u"]),eq("z",["atom","u"]),eq("y",["or",["atom","x"],["atom","z"]])]};
const causal={kind:"entity_causal",model:direct,binding:{surface:entity,action_event:"x",outcome_event:"y"}};
check("entity direct conditional witness",()=>{const r=evaluateCandidateV2(entity,causal);assert.equal(r.grounding_assumption,"supplied_not_inferred");assert.equal(r.witness.status,"supported_in_model");assert.equal(r.witness.counterfactual.y,false);});
for(const [name,m] of [["common",common],["overdetermined",over]])check("entity "+name,()=>assert.equal(evaluateCandidateV2(entity,{...causal,model:m}).witness.status,"not_established"));
for(const s of ["ce tu mi sana.","ce mi tu manu.","he "+entity,"mi ma sana tu."])check("wrong claim "+s,()=>assert.throws(()=>evaluateCandidateV2(s,causal)));
for(const binding of [{...causal.binding,surface:"he "+entity},{...causal.binding,action_event:"y"},{...causal.binding,action_event:"u"},{...causal.binding,action_event:"absent"},{...causal.binding,action_event:["x"]},{...causal.binding,extra:true}]){
  check("invalid binding "+JSON.stringify(binding),()=>assert.throws(()=>evaluateCandidateV2(entity,{...causal,binding})));
}
check("v2 legacy modal evaluation",()=>assert.equal(evaluateCandidateV2("po ke mi sana ki.",{kind:"modal",model:{worlds:[{id:"w",facts:{p:true}}],alethic:{w:["w"]},deontic:{}},world:"w",bindings:[{surface:"mi sana.",id:"p"}]}).value,true));
let v1=null,v2=null,added=[];
check("versioned fixed dev96",()=>{
  v1=candidateDev96Pilot();v2=candidateDev96Pilot(2);
  assert.equal(v1.all.total,96);assert.equal(v2.all.total,96);assert.equal(v1.all.structural_match,89);assert.equal(v2.all.structural_match,93);assert.equal(v2.all.failed,0);
  for(let i=0;i<96;i++){
    const a=v1.rows[i],b=v2.rows[i];assert.equal(a.id,b.id);assert.deepEqual(a.target,b.target);
    if(a.status==="structural_match"){assert.equal(b.status,"structural_match");assert.equal(a.surface,b.surface);assert.equal(a.canonical,b.canonical);assert.deepEqual(a.actual_structure,b.actual_structure);assert.deepEqual(parseCandidate(a.surface),parseCandidateV2(b.surface));}
    else if(b.status==="structural_match"){added.push(b.id);assert.throws(()=>parseCandidate(b.surface),ReferenceRejection);}
    else assert.equal(a.reason,b.reason);
  }
  assert.deepEqual(added,["dev-quantification_scope-16","dev-causality_evidence-07","dev-causality_evidence-08","dev-causality_evidence-11"]);
});
const paths=["evaluation/candidate-v2-check.mjs","evaluation/candidate-v2-surface.mjs","evaluation/candidate-v2-generator.mjs","specification/semantic-surface-v2.ebnf","specification/semantic-surface-v2.md",".github/workflows/candidate-v2.yml","evaluation/candidate-parser.mjs","evaluation/candidate-meaning.mjs","evaluation/candidate-dev96.mjs","evaluation/candidate-surface.mjs","evaluation/modal-causal-kernel.mjs","evaluation/grammar-ll1.mjs","specification/semantic-surface-candidate.ebnf","evaluation/issue8.mjs","evaluation/dev96.json","evaluation/issue8-manifest.json","evaluation/issue8-schema.json","evaluation/issue8-check.mjs","evaluation/protocol.md",".github/workflows/evaluation.yml","lexicon/validate.mjs","lexicon/roots.json","lexicon/particles.json","generator/index.mjs","parser/index.mjs"];
// Include all seven actual Issue8 pins as transitive inputs.
const manifest=json("evaluation/issue8-manifest.json");
for(const path of Object.keys(manifest.files_sha256))if(!paths.includes(path))paths.push(path);
const report={schema:"samalinga-candidate-surface-v2",scope:"public_development_candidate_not_adopted",checked_out_commit:process.env.GITHUB_SHA??null,node_version:process.version,
 source_sha256:Object.fromEntries(paths.map(p=>[p,createHash("sha256").update(readFileSync(new URL("../"+p,import.meta.url))).digest("hex")])),
 total:rows.length,passed:rows.filter(r=>r.passed).length,failures:rows.filter(r=>!r.passed),rows,
 grammar:{rules:grammar.rules,productions:grammar.productions,conflicts:grammar.conflicts,cycles:grammar.cycles,unproductive:grammar.unproductive},
 v1:v1?.all??null,v2,added_structural_matches:added,language_surface_adoption:"not_adopted",independent_holdout:"not_accessed",comparative_superiority:"not_evaluated"};
console.log(JSON.stringify(report,null,2));if(report.passed!==report.total)process.exitCode=1;
