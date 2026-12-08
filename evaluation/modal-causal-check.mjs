import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {evaluateModal,butForWitness,solveCausal} from "./modal-causal-kernel.mjs";
const rows=[];
function check(name,fn){try{fn();rows.push({name,passed:true});}catch(e){rows.push({name,passed:false,error:String(e?.message??e)});}}
const atom=id=>["atom",id], modal=(op,x)=>[op,x], p=atom("p");
const model=(facts,alethic={w:["a","b","c"]},deontic={w:["a"]})=>({worlds:[{id:"w",facts:{}},...["a","b","c"].map((id,i)=>({id,facts:{p:facts[i]}}))],alethic,deontic});
const evaluate=(m,f,w="w")=>evaluateModal(m,f,w);
for(const a of [true,false,null])for(const b of [true,false,null])for(const c of [true,false,null]){
  const v=[a,b,c],m=model(v),suffix=JSON.stringify(v);
  // Separate finite-world oracle: witness/counterexample precedence.
  const exists=v.includes(true)?true:v.includes(null)?null:false;
  const all=v.includes(false)?false:v.includes(null)?null:true;
  check("possible "+suffix,()=>assert.equal(evaluate(m,modal("possible",p)),exists));
  check("necessary "+suffix,()=>assert.equal(evaluate(m,modal("necessary",p)),all));
  check("alethic dual "+suffix,()=>assert.equal(evaluate(m,modal("possible",p)),evaluate(m,["not",modal("necessary",["not",p])])));
  check("obligation "+suffix,()=>assert.equal(evaluate(m,modal("obligatory",p)),a));
  check("permission dual "+suffix,()=>assert.equal(evaluate(m,modal("permitted",p)),evaluate(m,["not",modal("obligatory",["not",p])])));
  const ideal=model(v,{w:["a"]},{w:["a","b","c"]});
  check("multi-world obligation "+suffix,()=>assert.equal(evaluate(ideal,["obligatory",p]),all));
  check("multi-world permission "+suffix,()=>assert.equal(evaluate(ideal,["permitted",p]),exists));
}
check("alethic and deontic differ",()=>{const m=model([false,true,true]);assert.equal(evaluate(m,["possible",p]),true);assert.equal(evaluate(m,["permitted",p]),false);});
check("known empty alethic",()=>{const m=model([true,true,true],{w:[]});assert.equal(evaluate(m,["possible",p]),false);assert.equal(evaluate(m,["necessary",p]),true);});
check("missing accessibility is unknown",()=>{const m=model([true,true,true],{},{});for(const op of ["possible","necessary","permitted","obligatory"])assert.equal(evaluate(m,[op,p]),null);});
check("unknown atom is not false",()=>assert.equal(evaluate(model([true,true,true]),["not",p]),null));
check("nested accessibility uses new world",()=>{const m=model([false,true,false],{w:["a"],a:["b"]});assert.equal(evaluate(m,["necessary",["possible",p]]),true);});
check("explicit false dominates unknown conjunction",()=>assert.equal(evaluate(model([true,true,true]),["and",["constant",false],p]),false));
check("malformed branch rejected even if result would be determined",()=>assert.throws(()=>evaluate(model([true,true,true]),["and",["constant",false],["bogus"]])));
check("empty ideal worlds invalid",()=>assert.throws(()=>evaluate(model([true,true,true],{}, {w:[]}),["obligatory",p])));
check("unknown world invalid",()=>assert.throws(()=>evaluate(model([true,true,true]),p,"missing")));
check("duplicate successor invalid",()=>assert.throws(()=>evaluate(model([true,true,true],{w:["a","a"]}),p)));
check("unknown successor invalid",()=>assert.throws(()=>evaluate(model([true,true,true],{w:["missing"]}),p)));
check("sparse successor invalid",()=>assert.throws(()=>evaluate(model([true,true,true],{w:new Array(1)}),p),/invalid accessibility target/));
check("nonboolean fact invalid",()=>assert.throws(()=>evaluate(model([1,true,true]),p)));
check("extra record fields invalid",()=>assert.throws(()=>evaluate({...model([true,true,true]),extra:true},p)));
check("array atom id invalid",()=>assert.throws(()=>evaluate(model([true,true,true]),["atom",["p"]])));
check("arity invalid",()=>assert.throws(()=>evaluate(model([true,true,true]),["possible",p,p])));
check("deep expression rejected",()=>{let x=p;for(let i=0;i<64;i++)x=["not",x];assert.throws(()=>evaluate(model([true,true,true]),x),/resource/);});
const eq=(id,expression)=>({id,expression});
const direct={exogenous:{u:true},equations:[eq("x",atom("u")),eq("y",atom("x"))]};
const confounded={exogenous:{u:true},equations:[eq("x",atom("u")),eq("y",atom("u"))]};
const overdetermined={exogenous:{u:true,v:true},equations:[eq("x",atom("u")),eq("z",atom("v")),eq("y",["or",atom("x"),atom("z")])]};
check("direct but-for",()=>{const r=butForWitness(direct,"x","y");assert.equal(r.status,"supported_in_model");assert.deepEqual(r.actual,{u:true,x:true,y:true});assert.deepEqual(r.counterfactual,{u:true,x:false,y:false});});
check("same observations different intervention",()=>{assert.deepEqual(solveCausal(direct),solveCausal(confounded));const r=butForWitness(confounded,"x","y");assert.equal(r.status,"not_established");assert.equal(r.counterfactual.y,true);});
check("overdetermination is not a negative cause claim",()=>{const r=butForWitness(overdetermined,"x","y");assert.equal(r.status,"not_established");assert.equal(r.reason,"effect_survives_intervention");});
check("reverse direction not established",()=>assert.equal(butForWitness(direct,"y","x").status,"not_established"));
check("actual event absent",()=>assert.equal(butForWitness({...direct,exogenous:{u:false}},"x","y").reason,"events_not_both_actual"));
check("intervention leaves exogenous untouched",()=>assert.deepEqual(solveCausal(direct,{x:false}),{u:true,x:false,y:false}));
check("multiple interventions",()=>assert.deepEqual(solveCausal(overdetermined,{x:false,z:false}),{u:true,v:true,x:false,z:false,y:false}));
check("no input mutation",()=>{const m=structuredClone(direct),before=JSON.stringify(m);butForWitness(m,"x","y");assert.equal(JSON.stringify(m),before);});
check("exogenous intervention rejected",()=>assert.throws(()=>solveCausal(direct,{u:false})));
check("unknown intervention rejected",()=>assert.throws(()=>solveCausal(direct,{absent:false})));
check("nonboolean intervention rejected",()=>assert.throws(()=>solveCausal(direct,{x:0})));
check("self cause rejected",()=>assert.throws(()=>butForWitness(direct,"x","x")));
check("forward reference rejected",()=>assert.throws(()=>solveCausal({exogenous:{},equations:[eq("x",atom("y")),eq("y",["constant",true])]})));
check("cycle rejected",()=>assert.throws(()=>solveCausal({exogenous:{},equations:[eq("x",atom("x") )]})));
check("duplicate variable rejected",()=>assert.throws(()=>solveCausal({exogenous:{x:true},equations:[eq("x",["constant",false])]})));
check("modal causal equation rejected",()=>assert.throws(()=>solveCausal({exogenous:{u:true},equations:[eq("x",["possible",atom("u")])]})));
check("unknown exogenous rejected",()=>assert.throws(()=>solveCausal({...direct,exogenous:{u:null}})));
check("prototype-like identifier safe",()=>assert.deepEqual(solveCausal({exogenous:{constructor:true},equations:[eq("x",atom("constructor"))]}),{constructor:true,x:true}));
const paths=["evaluation/modal-causal-kernel.mjs","evaluation/modal-causal-check.mjs","specification/semantic-extension-candidate.md",".github/workflows/modal-causal.yml"];
const examples={};
for(const [name,m] of Object.entries({direct,confounded,overdetermined})){
  try{examples[name]=butForWitness(m,"x","y");}
  catch(e){rows.push({name:"example "+name,passed:false,error:String(e?.message??e)});}
}
const report={schema:"samalinga-modal-causal-candidate-v1",scope:"public_synthetic_candidate_only",
  checked_out_commit:process.env.GITHUB_SHA??null,node_version:process.version,
  source_sha256:Object.fromEntries(paths.map(p=>[p,createHash("sha256").update(readFileSync(new URL("../"+p,import.meta.url))).digest("hex")])),
  total:rows.length,passed:rows.filter(r=>r.passed).length,failures:rows.filter(r=>!r.passed),rows,
  examples,
  language_surface_adoption:"not_adopted",dev96_coverage:"unchanged_not_reclassified",independent_holdout:"not_accessed"};
console.log(JSON.stringify(report,null,2));
if(report.passed!==report.total)process.exitCode=1;
