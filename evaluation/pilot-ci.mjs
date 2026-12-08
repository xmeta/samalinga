// Public development fixtures only; never an independent or comparative evaluation.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {parseSentence} from "../parser/index.mjs";
import {generate} from "../generator/index.mjs";

const paths = ["lexicon/roots.json","lexicon/particles.json","lexicon/semantic-frames.json",
  "corpus/examples.json","parser/index.mjs","generator/index.mjs","specification/grammar.ebnf",
  "evaluation/pilot-ci.mjs","lexicon/validate.mjs"];
const bytes = Object.fromEntries(paths.map(p => [p,readFileSync(new URL("../"+p,import.meta.url))]));
const read = p => JSON.parse(bytes[p].toString("utf8"));
const roots = read("lexicon/roots.json"), particles = read("lexicon/particles.json");
const rootIds = Object.keys(roots).sort(), particleIds = Object.keys(particles).sort();
const words = [...rootIds,...particleIds].sort();
const examples = read("corpus/examples.json");
function distance(a,b) {
  let d = Array.from({length:b.length+1},(_,i)=>i);
  for (let i=0;i<a.length;i++) {
    const next=[i+1];
    for(let j=0;j<b.length;j++) next.push(Math.min(d[j+1]+1,next[j]+1,d[j]+Number(a[i]!==b[j])));
    d=next;
  }
  return d[b.length];
}
// Dynamic programming: count exact segmentations, retain one multiword witness.
// No exponential enumeration of potentially huge dictionaries.
function segment(word, vocabulary) {
  const n=word.length, count=Array(n+1).fill(0n), witness=Array(n+1).fill(null);
  count[n]=1n; witness[n]=[];
  for(let i=n-1;i>=0;i--) for(const token of vocabulary) {
    if(!token.length) throw Error("Empty vocabulary token");
    if(word.startsWith(token,i) && count[i+token.length]>0n) {
      count[i]+=count[i+token.length];
      const candidate=[token,...witness[i+token.length]];
      if(witness[i]===null || candidate.length>witness[i].length) witness[i]=candidate;
    }
  }
  return {count:count[0].toString(),alternative:witness[0]?.length>1?witness[0]:null};
}
assert.equal(distance("","ab"),2);
assert.equal(distance("cat","cut"),1);
assert.equal(distance("kitten","sitting"),3);
assert.deepEqual(segment("mira",["mi","ra","mira"]),{count:"2",alternative:["mi","ra"]});
assert.deepEqual(segment("mira",["mira"]),{count:"1",alternative:null});
assert.deepEqual(segment("mira",["mi"]),{count:"0",alternative:null});
assert.throws(()=>segment("mira",[""]));
assert.equal(new Set(words).size,words.length);
assert.ok(rootIds.length>0 && particleIds.length>0 && examples.length>0);
assert.ok(words.every(w=>/^[a-z]+$/.test(w)));
const sources=Object.fromEntries(paths.map(p=>[p,createHash("sha256").update(bytes[p]).digest("hex")]));
const cases=examples.map(x=>x.text);
const generated=[];
for(const root of rootIds) {
  for(const pronoun of particleIds.filter(w=>particles[w].category==="pronoun")) {
    const frame=roots[root].arguments;
    if(frame[0]?.type!=="entity") continue;
    const args=frame.slice(1).map(a=>{
      if(a.type==="entity")return "ta";
      if(a.type==="proposition")return "ke mi sana ki";
      throw Error("Unsupported frame type: "+a.type);
    });
    generated.push([pronoun,root,...args].join(" ")+".");
  }
}
assert.ok(generated.length>0);
function evaluate(input) {
  let normalized=null, initial_accepted=false;
  try {
    const ast=parseSentence(input);
    initial_accepted=true;
    normalized=generate(ast);
    return {initial_accepted,input_length:input.length,output_length:normalized.length,
      roundtrip:JSON.stringify(ast)===JSON.stringify(parseSentence(normalized))};
  } catch(e) {
    return {initial_accepted,input_length:input.length,output_length:normalized?.length??null,roundtrip:false,error:String(e.message)};
  }
}
function summarize(inputs) {
  const rows=inputs.map(evaluate), failed=rows.flatMap((r,i)=>r.roundtrip?[]:[{input:inputs[i],...r}]);
  return {total:rows.length,passed:rows.length-failed.length,failed,
    input_utf16:rows.reduce((a,r)=>a+r.input_length,0),
    output_utf16:rows.some(r=>r.output_length===null)?null:rows.reduce((a,r)=>a+r.output_length,0)};
}
const lexical=[];
for(const word of rootIds) {
  const result=segment(word,words);
  if(result.alternative)lexical.push({word,...result});
}
function pairs(vocab) {
  let total=0,distance_one=0;
  for(let i=0;i<vocab.length;i++)for(let j=i+1;j<vocab.length;j++){
    total++; if(distance(vocab[i],vocab[j])===1)distance_one++;
  }
  return {total,distance_one};
}
const public_examples=summarize(cases), generated_atoms=summarize(generated);
const boundary_probes={
  input_limit:evaluate('mi mira la "'+"A".repeat(16370)+'".'),
  nesting_limit:evaluate("no ke ".repeat(127)+"mi pa no ama tu"+" ki".repeat(127)+".")
};
const report={
  schema:"samalinga-public-development-pilot-v1",
  scope:"public_development_only",
  comparative_superiority:"not_evaluated",
  independent_holdout:"not_accessed",
  human_evaluation:"not_evaluated",
  checked_out_commit:process.env.GITHUB_SHA??null,
  node_version:process.version,
  source_sha256:sources,
  dictionary:{roots:rootIds.length,particles:particleIds.length,
    alternative_root_segmentations:lexical,all_word_pairs:pairs(words),root_pairs:pairs(rootIds)},
  public_examples,generated_atoms,boundary_probes,
  boundary_gate:"reject_noncanonical_admission",
  limitations:["ASCII edit distance is not auditory confusability",
    "Roundtrip is not independent semantic accuracy",
    "No other language or human participants were evaluated",
    "Boundary probes are reported separately, not counted as passing checks"]
};
console.log(JSON.stringify(report,null,2));
if(public_examples.failed.length || generated_atoms.failed.length ||
   boundary_probes.input_limit.initial_accepted || !/^Canonical output size limit exceeded/.test(boundary_probes.input_limit.error??"") ||
   boundary_probes.nesting_limit.initial_accepted || !/^AST formula depth limit exceeded/.test(boundary_probes.nesting_limit.error??"")) process.exitCode=1;
