import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {compileGrammar,analyze,recognize} from "./grammar-ll1.mjs";
import {uniqueDecodability} from "./decodability.mjs";
import {toMeaning} from "./meaning-ir.mjs";
import {parseSentence} from "../parser/index.mjs";
const paths=["specification/grammar.ebnf","lexicon/roots.json","lexicon/particles.json","lexicon/validate.mjs","corpus/examples.json","corpus/negative.json","parser/index.mjs","generator/index.mjs","evaluation/grammar-ll1.mjs","evaluation/decodability.mjs","evaluation/meaning-ir.mjs","evaluation/research-check.mjs"];
const bytes=Object.fromEntries(paths.map(p=>[p,readFileSync(new URL("../"+p,import.meta.url))]));
const json=p=>JSON.parse(bytes[p].toString("utf8"));
const roots=json("lexicon/roots.json"),particles=json("lexicon/particles.json");
const g=analyze(compileGrammar(bytes["specification/grammar.ebnf"].toString("utf8")));
let checks=0;const check=(actual,expected)=>{assert.deepEqual(actual,expected);checks++;};
check(g.conflicts,[]);check(g.cycles,[]);check(g.unproductive,[]);
check(analyze(compileGrammar('sentence = "a" | "a", "b";')).conflicts.length,1);
check(analyze(compileGrammar('sentence = sentence;')).cycles.length,1);
assert.throws(()=>compileGrammar('sentence = missing;'));checks++;
// Syntax tokenization independently from runtime: JSON quoted token, root class, word, period.
// Full Unicode/resource and semantic admission deliberately remain parser responsibilities.
function abstractTokens(s){
  const tokens=[];let i=0;
  while(i<s.length){
    if(/\s/u.test(s[i])){i++;continue;}
    let tok;
    if(s[i]==='"'){
      let j=i+1;for(;j<s.length;j++){if(s[j]==="\\"){j++;continue;}if(s[j]==='"')break;}
      if(j>=s.length)return null;
      tok=s.slice(i,j+1);try{if(typeof JSON.parse(tok)!=="string")return null;}catch{return null;}
    }else if(s[i]===".")tok=".";
    else {tok=/^[a-z]+/.exec(s.slice(i))?.[0];if(!tok)return null;}
    i+=tok.length;if(i<s.length&&!/\s/u.test(s[i])&&s[i]!==".")return null;
    tokens.push(tok.startsWith('"')?"@name":Object.hasOwn(roots,tok)?"@root":tok);
  }
  return tokens;
}
const syntax=s=>{const t=abstractTokens(s);return t!==null&&recognize(t,g);};
const positives=json("corpus/examples.json"),negatives=json("corpus/negative.json");
for(const {text} of positives)check(syntax(text),true);
for(const s of ["","mi unknown tu.","go dona.","e ke mi sana ki.","mi sabi ke tu sana.","ka se mi sana.","mi ama tu.."])check(syntax(s),false);
const syntaxRejected=negatives.filter(s=>!syntax(s)).length;
// A syntax recognizer must not be confused with typed semantic admission.
check(syntax("mi sana tu."),true);assert.throws(()=>parseSentence("mi sana tu."));checks++;
check(uniqueDecodability(["a","b"]).uniquely_decodable,true);
check(uniqueDecodability(["a","ab"]).uniquely_decodable,true);
check(uniqueDecodability(["a","ab","ba"]).uniquely_decodable,false); // ab+a = a+ba, no single-word decomposition
check(uniqueDecodability(["a","aa"]).uniquely_decodable,false);
assert.throws(()=>uniqueDecodability(["a","a"]));checks++;
assert.throws(()=>uniqueDecodability([""]));checks++;
const all=uniqueDecodability([...Object.keys(roots),...Object.keys(particles)]);
const rootOnly=uniqueDecodability(Object.keys(roots));
const particleOnly=uniqueDecodability(Object.keys(particles));
const M=s=>toMeaning(parseSentence(s),roots);
const context=id=>({kind:"context_index",id}),concept=id=>({kind:"concept",id});
const relation=(id,args)=>({kind:"relation",predicate:concept(id),arguments:args.map(([role,value])=>({role,value}))});
const expectedGive={schema:"meaning-structure-v0",mood:null,epistemic_claim:null,
 formula:relation("give",[["giver",context("speaker")],["gift",{kind:"unresolved_description",predicate:concept("book")}],["recipient",context("addressee")]])};
check(M("mi dona lo kitabu tu."),expectedGive);
check(M("go dona ri tu re lo kitabu ra mi."),expectedGive);
check(M("en za ke za sana ki.").formula,{kind:"quantifier",op:"exists",formula:relation("healthy",[["healthy_entity",{kind:"bound",index:0}]])});
check(M("en za ke an ze ke za ama ze ki ki."),M("en zi ke an zo ke zi ama zo ki ki."));
check(M("en za ke an ze ke za ama ze ki ki.").formula.formula.formula.arguments.map(a=>a.value.index),[1,0]);
check(M("en za ke an za ke za sana ki ki.").formula.formula.formula.arguments[0].value.index,0);
check(M("mi dona ri tu.").formula.arguments[1].value,{kind:"unspecified"});
check(M("se mi sana.").epistemic_claim,"observation_claim");
check(M("ka mi sana.").mood,"polar_question");
check(M("mi pa no ama tu.").formula.op,"past");
check(M("no ke pa ke mi ama tu ki ki.").formula.op,"not");
check(M("mi sabi ke tu sana ki.").formula.arguments[1].value.kind,"proposition");
check(M("mi sana jo manu.").formula.predicate.operands,[concept("healthy"),concept("human")]);
check(M("mi ma sana tu.").formula.predicate.kind,"causation_placeholder");
const coverage=positives.map(({text})=>{try{M(text);return true;}catch{return false;}});
check(coverage.every(Boolean),true);
const report={schema:"samalinga-research-development-v1",scope:"public_development_only",comparative_superiority:"not_evaluated",
 checked_out_commit:process.env.GITHUB_SHA??null,node_version:process.version,
 source_sha256:Object.fromEntries(paths.map(p=>[p,createHash("sha256").update(bytes[p]).digest("hex")])),
 checks,grammar:{rules:g.rules,productions:g.productions,conflicts:g.conflicts,nonconsuming_cycles:g.cycles,unproductive:g.unproductive,
 positive_syntax_passed:positives.length,negative_syntax_rejected:syntaxRejected,negative_total:negatives.length,
 scope:"abstract lexical tokens, not verified parser implementation or typed language proof"},
 decodability:{all,root_only:rootOnly,particle_only:particleOnly,scope:"unconstrained unaccented ASCII codewords, not legal sentences or recorded speech"},
 meaning:{projection_coverage:coverage.filter(Boolean).length,total:coverage.length,scope:"provisional structural projection, not independent multilingual semantic accuracy"},
 limitations:["No external corpus, independent holdout, model or participant data","Finite implementation tests are not a machine-checked proof","Concept mapping and semantic annotations require independent review"]};
console.log(JSON.stringify(report,null,2));
