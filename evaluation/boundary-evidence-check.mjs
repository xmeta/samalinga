// Fault-injection checks for boundary diagnostics. Never alter the real parsers.
import assert from "node:assert/strict";
import {boundaryPilot} from "./reference-boundaries.mjs";
import {parseReference,ReferenceRejection} from "./reference-parser.mjs";
import {generate} from "../generator/index.mjs";

export function boundaryEvidenceChecks(){
  const tests=[];
  const run=(name,options,ids,stage,verify)=>{
    const result=boundaryPilot(options);
    // Exercise the same JSON serialization path used by issue9-check.
    const report=JSON.parse(JSON.stringify(result));
    assert.equal(report.total,57);
    const failures=report.rows.filter(r=>!r.passed);
    assert.equal(report.passed,57-ids.length);
    assert.deepEqual(failures.map(r=>r.id),ids);
    assert.equal(report.rows.at(-1).id,"invalid-type-number");
    for(const r of failures){
      assert.equal(r.stage,stage);
      assert.equal(typeof r.input,"string");
      verify(r);
    }
    tests.push({name,failed_rows_retained:failures.length,total_rows:report.rows.length});
  };
  // Canonical form of raw padded input is different from all original raw inputs.
  // Two ordinary cases share this canonical form; both must fail and collection continues.
  run("ordinary canonical rejection",{referenceParse(s){
    if(s==="go sana ra mi.")throw new ReferenceRejection("injected_canonical");
    return parseReference(s);
  }},["raw-16383","raw-16384"],"canonical_reparse",r=>{
    assert.equal(r.canonical,"go sana ra mi.");
    assert.equal(r.diagnostic.code,"injected_canonical");
  });
  run("long predicate canonical rejection",{referenceParse(s){
    if(typeof s==="string"&&s.startsWith("go sana jo sana")&&s.length>15000)
      throw new ReferenceRejection("injected_long");
    return parseReference(s);
  }},["long-jo"],"canonical_reparse",r=>{
    assert.equal(r.canonical,"go sana"+" jo sana".repeat(2000)+" ra mi.");
    assert.equal(r.diagnostic.code,"injected_long");
  });
  run("generation exception",{generateCanonical(ast){
    if(ast.formula.kind==="atom"&&ast.formula.predicate.kind==="root"&&ast.formula.predicate.id==="sana")throw Error("injected generation");
    return generate(ast);
  }},["raw-16383","raw-16384"],"canonical_generation",r=>{assert.equal(r.canonical,null);assert.equal(r.diagnostic.message,"injected generation");});
  return {total:tests.length,passed:tests.length,tests};
}
