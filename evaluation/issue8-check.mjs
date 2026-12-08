import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {STRATA,DIFFICULTIES,LANGUAGES,loadPublic,validateTasks,validateManifest,validateRun,syntheticRun,analyzeRun} from "./issue8.mjs";

const ctx=loadPublic(), read=p=>readFileSync(new URL("../"+p,import.meta.url));
const dataset=JSON.parse(read("evaluation/dev96.json").toString("utf8"));
let checks=0;
function test(name,fn){try{fn();checks++;}catch(error){throw Error(name,{cause:error});}}
function bad(name,value,mutate,validate){test(name,()=>{const copy=structuredClone(value);mutate(copy);assert.throws(()=>validate(copy));});}
test("96 unique public tasks",()=>{assert.equal(ctx.tasks.length,96);assert.equal(new Set(ctx.tasks.map(t=>t.id)).size,96);});
for(const s of STRATA)for(const d of DIFFICULTIES)test("stratum "+s+"/"+d,()=>assert.equal(ctx.tasks.filter(t=>t.stratum===s&&t.difficulty===d).length,8));
test("holdout not created and real rights not claimed",()=>{assert.equal(ctx.manifest.holdout.status,"not_created");assert.equal(ctx.manifest.holdout.sha256,null);assert.equal(ctx.manifest.registration_status,"draft_not_registered");assert.ok(ctx.manifest.languages.every(l=>l.rights_status==="unverified"&&l.materials.length===0));});
bad("duplicate task",dataset,d=>d.tasks[1]=d.tasks[0],validateTasks);
bad("duplicate meaning",dataset,d=>d.tasks[1].meaning=d.tasks[0].meaning,validateTasks);
bad("unbalanced difficulty",dataset,d=>d.tasks[0].difficulty="advanced",validateTasks);
bad("unknown stratum",dataset,d=>d.tasks[0].stratum="other",validateTasks);
bad("nonpublic scope",dataset,d=>d.scope="holdout",validateTasks);
bad("empty scenario",dataset,d=>d.tasks[0].scenario_ja=" ",validateTasks);
bad("unbound variable",dataset,d=>d.tasks[0].meaning=["relation","healthy",["var","z"]],validateTasks);
bad("unknown relation",dataset,d=>d.tasks[0].meaning=["relation","bogus",["ref","speaker"]],validateTasks);
bad("wrong arity",dataset,d=>d.tasks[0].meaning=["relation","give",["ref","speaker"]],validateTasks);
bad("unknown context referent",dataset,d=>d.tasks[0].meaning=["relation","healthy",["ref","invented"]],validateTasks);
bad("proposition argument type",dataset,d=>d.tasks[0].meaning=["relation","know",["ref","speaker"],["ref","third"]],validateTasks);
bad("entity argument type",dataset,d=>d.tasks[0].meaning=["relation","healthy",["proposition",["relation","healthy",["ref","speaker"]]]],validateTasks);
bad("bad probability",dataset,d=>d.tasks[0].meaning=["probability",1.1,["relation","healthy",["ref","speaker"]]],validateTasks);
bad("bad evidence",dataset,d=>d.tasks[0].meaning=["evidence","fake",["relation","healthy",["ref","speaker"]]],validateTasks);
bad("bad causation predicate",dataset,d=>d.tasks[0].meaning=["cause_entity",["ref","speaker"],["ref","addressee"],"give"],validateTasks);
const M=m=>validateManifest(m,read);
bad("manifest hash mismatch",ctx.manifest,m=>m.files_sha256["evaluation/dev96.json"]="0".repeat(64),M);
bad("manifest missing pin",ctx.manifest,m=>delete m.files_sha256["evaluation/dev96.json"],M);
bad("manifest extra path",ctx.manifest,m=>m.files_sha256["../private.json"]="0".repeat(64),M);
bad("manifest fake freeze",ctx.manifest,m=>m.registration_status="registered",M);
bad("manifest fake holdout hash",ctx.manifest,m=>m.holdout.sha256="a".repeat(64),M);
bad("manifest fake custodian",ctx.manifest,m=>m.holdout.custodian_ref="invented",M);
bad("manifest claimed rights",ctx.manifest,m=>m.languages[0].rights_status="approved",M);
bad("manifest duplicate language",ctx.manifest,m=>m.languages[1]=m.languages[0],M);
bad("manifest language role",ctx.manifest,m=>m.languages[1].role="target",M);

const complete=syntheticRun(ctx), missing=syntheticRun(ctx,"missing"), empty=syntheticRun(ctx,"empty_common");
const R=r=>validateRun(r,ctx);
// Review 6232973889: property-key coercion must not bypass the typed AST contract.
// Use both public validation entrypoints; require the intended rejection reason.
const malformedIds=[
  ["relation array id",["relation",["healthy"],["ref","speaker"]],/relation id must be string/],
  ["know array id bypass",["relation",["know"],["ref","speaker"],["ref","third"]],/relation id must be string/],
  ["causation array id",["cause_entity",["ref","speaker"],["ref","addressee"],["healthy"]],/invalid causation predicate/],
  ["relation object id",["relation",{},["ref","speaker"]],/relation id must be string/],
  ["relation numeric id",["relation",1,["ref","speaker"]],/relation id must be string/],
  ["relation null id",["relation",null,["ref","speaker"]],/relation id must be string/],
  ["causation numeric id",["cause_entity",["ref","speaker"],["ref","addressee"],1],/invalid causation predicate/],
  ["causation null id",["cause_entity",["ref","speaker"],["ref","addressee"],null],/invalid causation predicate/],
  ["string know wrong argument",["relation","know",["ref","speaker"],["ref","third"]],/expected proposition/]
];
function withAnswer(meaning){
  const r=structuredClone(complete),x=r.records.find(x=>x.status==="answered");
  x.answer=structuredClone(meaning);return r;
}
for(const [name,meaning,reason] of malformedIds){
  test("task rejects "+name,()=>{const d=structuredClone(dataset);d.tasks[0].meaning=meaning;assert.throws(()=>validateTasks(d),reason);});
  test("run rejects "+name,()=>assert.throws(()=>R(withAnswer(meaning)),reason));
}
const validIdControls=[
  ["dev-daily-05",["relation","healthy",["ref","speaker"]]],
  ["dev-arguments_reference-15",["relation","know",["ref","speaker"],["proposition",["relation","healthy",["ref","addressee"]]]]],
  ["dev-causality_evidence-07",["cause_entity",["ref","speaker"],["ref","addressee"],"healthy"]]
];
for(const [id,meaning] of validIdControls){
  test("task accepts string id "+id,()=>{const d=structuredClone(dataset),t=d.tasks.find(t=>t.id===id);assert.deepEqual(t.meaning,meaning);assert.equal(validateTasks(d).length,96);});
  test("run accepts string id "+id,()=>assert.equal(R(withAnswer(meaning)).size,576));
}
test("576 cells",()=>assert.equal(R(complete).size,576));
bad("run external scope",complete,r=>r.scope="real",R);
bad("run wrong hash",complete,r=>r.manifest_sha256="0".repeat(64),R);
bad("missing cell",complete,r=>r.records.pop(),R);
bad("duplicate cell",complete,r=>r.records[1]=r.records[0],R);
bad("unknown task",complete,r=>r.records[0].task_id="dev-daily-99",R);
bad("unknown language",complete,r=>r.records[0].language="other",R);
bad("wrong answer version",complete,r=>r.records[1].answer_version="real",R);
bad("wrong translator identity",complete,r=>r.records[0].translator_refs=["person-a","person-b"],R);
bad("unknown field",complete,r=>r.records[0].participant_id="real",R);
bad("support/status mismatch",complete,r=>r.records[0].support="supported",R);
bad("unknown support answered",complete,r=>{const x=r.records.find(x=>x.status==="answered");x.support="unknown";},R);
bad("unobserved elapsed",complete,r=>r.records[0].elapsed_ms=1,R);
bad("non-null unsupported answer",complete,r=>r.records[0].answer=ctx.tasks[0].meaning,R);
bad("negative duration",complete,r=>r.records[1].elapsed_ms=-1,R);
bad("null answered meaning",complete,r=>r.records.find(x=>x.status==="answered").answer=null,R);
const reports={complete:analyzeRun(complete,ctx),missing:analyzeRun(missing,ctx),empty_common:analyzeRun(empty,ctx)};
const {all,common}=reports.complete.results;
test("all denominator and common independent scope",()=>{assert.equal(all.n,96);assert.ok(common.n>0&&common.n<96);for(const l of LANGUAGES){assert.equal(all.languages[l].n,96);assert.equal(common.languages[l].support.supported,common.n);}});
test("all status counts and bounds",()=>{for(const l of LANGUAGES){const x=all.languages[l];assert.equal(Object.values(x.statuses).reduce((a,b)=>a+b,0),96);assert.equal(x.operational_correct_lower,x.correct/96);assert.equal(x.operational_correct_lower,x.operational_correct_upper);assert.ok(x.statuses.unsupported>0&&x.statuses.invalid>0);assert.equal(x.observed_accuracy,x.correct/(x.statuses.answered+x.statuses.invalid));}});
test("bootstrap deterministic",()=>assert.deepEqual(analyzeRun(complete,ctx),reports.complete));
test("complete bootstrap",()=>{for(const s of [all,common])for(const p of s.paired_primary){assert.equal(p.complete_pairs,s.n);assert.equal(p.replicates,10000);assert.ok(p.simultaneous_ci.every(v=>Number.isFinite(v)&&v>=-1&&v<=1));assert.equal(Object.values(p.group_sizes).reduce((a,b)=>a+b,0),s.n);assert.ok(Math.abs(p.estimate-(s.languages.samalinga.correct-s.languages[p.other].correct)/s.n)<1e-12);}});
test("missing distinguished and bounds",()=>{const a=reports.missing.results.all;assert.equal(a.languages.samalinga.statuses.missing,1);assert.equal(a.languages.lidepla.support.unknown,1);assert.ok(Math.abs(a.languages.samalinga.operational_correct_upper-a.languages.samalinga.operational_correct_lower-1/96)<1e-12);});
// Use a tolerance for nonexact floating point subtraction.
test("missing bootstrap blocked",()=>{for(const scope of ["all","common"])for(const p of reports.missing.results[scope].paired_primary){assert.equal(p.simultaneous_ci,null);assert.equal(p.reason,"missing_pairs");}});
test("empty common and zero observed",()=>{const a=reports.empty_common.results;assert.equal(a.common.n,0);for(const l of LANGUAGES){assert.equal(a.all.languages[l].observed_accuracy,null);assert.equal(a.all.languages[l].operational_correct_lower,0);assert.equal(a.all.languages[l].expressibility_lower,0);assert.equal(a.common.languages[l].operational_correct_lower,null);assert.equal(a.common.languages[l].elapsed_median_ms,null);}for(const p of a.common.paired_primary){assert.equal(p.simultaneous_ci,null);assert.equal(p.reason,"empty_scope");}});
test("all correct vs all incorrect oracle",()=>{const r=structuredClone(complete);for(const x of r.records){x.support="supported";x.status="answered";const t=ctx.tasks.find(t=>t.id===x.task_id);x.answer=structuredClone(x.language==="samalinga"?t.meaning:["not",t.meaning]);x.elapsed_ms=0;}const a=analyzeRun(r,ctx).results.all;assert.equal(a.languages.samalinga.correct,96);assert.equal(a.languages.samalinga.elapsed_median_ms,0);for(const p of a.paired_primary){assert.equal(p.estimate,1);assert.deepEqual(p.simultaneous_ci,[1,1]);}});
test("report scope never actual superiority",()=>{for(const r of Object.values(reports)){assert.equal(r.scope,"synthetic_only");assert.equal(r.comparative_superiority,"not_evaluated");}});
console.log(JSON.stringify({schema:"samalinga-issue8-check-v1",scope:"public_development_only",checks,dev_count:ctx.tasks.length,planned_holdout_count:144,holdout_status:ctx.manifest.holdout.status,registration_status:ctx.manifest.registration_status,manifest_sha256:ctx.manifest_sha256,language_count:LANGUAGES.length,synthetic_cells_per_run:576,synthetic_runs:reports,comparative_superiority:"not_evaluated"},null,2));
