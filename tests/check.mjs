import {readFileSync} from "node:fs";
import {parseSentence} from "../parser/index.mjs";
import {generate} from "../generator/index.mjs";
import {truth} from "../logic/truth.mjs";
import {strictJson,validateLexicon,validateGrammar} from "../lexicon/validate.mjs";
import {runIssue7Checks} from "./issue7.mjs";
const read=p=>strictJson(readFileSync(new URL(p,import.meta.url),"utf8"));
const roots=read("../lexicon/roots.json"), particles=read("../lexicon/particles.json");
const examples=read("../corpus/examples.json").map(e=>[e.text,e.gloss_ja]), negatives=read("../corpus/negative.json");
function runChecks(parse,generate,truth,roots,particles,examples,negatives){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);let checks=0;
 function check(ok,label){if(!ok)throw Error("Test failed: "+label);checks++;}
 for(const [s] of examples){const a=parse(s,roots,particles);check(same(a,parse(generate(a),roots,particles)),s);}
 for(const s of negatives){let rejected=false;try{parse(s,roots,particles);}catch{rejected=true;}check(rejected,"reject "+s);}
 for(const s of ["mi dona ri tu re lo kitabu.","go dona ra mi re lo kitabu ri tu."])check(same(parse(s,roots,particles),parse("mi dona lo kitabu tu.",roots,particles)),"equivalent "+s);
 const vectors={e:[true,false,false,false],o:[true,true,true,false],eo:[false,true,true,false],si:[true,false,true,true],bi:[true,false,false,true]};
 for(const [op,values] of Object.entries(vectors))for(const [i,[a,b]] of [[true,true],[true,false],[false,true],[false,false]].entries())check(truth(op,a,b)===values[i],op+i);
 for(const [id,r] of Object.entries(roots))check(/^(?:[pbtdkgmnfszhclryw]?[aeiou]n?){2,}$/.test(id)&&!Object.hasOwn(particles,id)&&r.arity===r.arguments.length,"root "+id);
 return checks;
}
const count=runChecks(parseSentence,generate,truth,roots,particles,examples,negatives);
if(JSON.stringify(read("../lexicon/semantic-frames.json"))!==JSON.stringify(Object.fromEntries(Object.entries(roots).map(([id,r])=>[id,{arity:r.arity,arguments:r.arguments}]))))throw Error("Semantic frames out of sync");
console.log(count+1+" checks passed");
validateLexicon(roots,particles);
const grammar=readFileSync(new URL("../specification/grammar.ebnf",import.meta.url),"utf8");
validateGrammar(grammar,particles);
runIssue7Checks(roots,particles,grammar);
