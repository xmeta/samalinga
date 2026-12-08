import {readFileSync} from "node:fs";
import {generate} from "../generator/index.mjs";
import {strictJson,validateLexicon} from "../lexicon/validate.mjs";
const MAX_LENGTH=16384, MAX_FORMULA_DEPTH=128;
const roots=strictJson(readFileSync(new URL("../lexicon/roots.json",import.meta.url),"utf8"));
const particles=strictJson(readFileSync(new URL("../lexicon/particles.json",import.meta.url),"utf8"));
validateLexicon(roots,particles);
function parse(input, roots, particles) {
  if(typeof input!=="string" || input.length>MAX_LENGTH) throw Error("Invalid input size/type");
  const tokens=[]; let i=0;
  while(i<input.length){
    if(/\s/u.test(input[i])){i++;continue;}
    const m=/^(?:"(?:[^"\\\u0000-\u001f]|\\["\\/bfnrt]|\\u[0-9a-fA-F]{4})*"|[a-z]+|\.)/u.exec(input.slice(i));
    if(!m)throw Error("Invalid character at "+i);
    tokens.push(m[0]);i+=m[0].length;
    if(i<input.length && !/\s/u.test(input[i]) && input[i]!==".")throw Error("Missing token boundary at "+i);
  }
  let p=0,depth=0; const peek=()=>tokens[p], cat=(c)=>Object.hasOwn(particles,peek()??"")&&particles[peek()].category===c;
  const fail=(message)=>{throw Error(message+" at token "+p);};
  const take=(word)=>{if(peek()!==word)fail("Expected "+word);p++;};
  const isRoot=()=>Object.hasOwn(roots,peek()??"");
  const termStart=()=>cat("pronoun")||cat("variable")||["lo","la","ho","ke"].includes(peek());
  const root=()=>{if(!isRoot())fail("Unknown or missing root");const id=tokens[p++];return {node:{kind:"root",id},types:roots[id].arguments.map(a=>a.type)};};
  function pred(){
    let n=0;while(peek()==="ma"){p++;n++;}
    let a=root();
    while(peek()==="jo"){p++;const b=root();if(a.types.length!==1||b.types.length!==1||a.types[0]!=="entity"||b.types[0]!=="entity")fail("jo requires unary entity predicates");a={node:{kind:"andPredicate",left:a.node,right:b.node},types:["entity"]};}
    while(n--){if(a.types.length!==1||a.types[0]!=="entity")fail("ma requires unary entity predicate");a={node:{kind:"causePredicate",predicate:a.node},types:["entity","entity"]};}
    return a;
  }
  function group(bound){take("ke");const value=formula(bound);take("ki");return value;}
  function term(bound){
    if(cat("pronoun"))return {kind:"pronoun",id:tokens[p++]};
    if(cat("variable")){const id=tokens[p++];if(!bound.includes(id))fail("Unbound variable "+id);return {kind:"variable",id};}
    if(peek()==="ho"){p++;return {kind:"unspecified"};}
    if(peek()==="lo"){p++;const a=pred();if(a.types.length!==1||a.types[0]!=="entity")fail("lo requires unary entity predicate");return {kind:"reference",predicate:a.node};}
    if(peek()==="la"){p++;if(!peek()?.startsWith('"'))fail("Expected quoted name");const value=JSON.parse(tokens[p++]);if(!value.trim()||/[\p{Cc}\p{Cs}]/u.test(value))fail("Invalid name");return {kind:"name",value};}
    if(peek()==="ke")return {kind:"proposition",formula:group(bound)};
    fail("Expected term");
  }
  function atomic(bound){
    const go=peek()==="go";let first,tense=null,neg=false;
    if(go)p++;else{first=term(bound);if(cat("tense"))tense=tokens[p++];if(peek()==="no"){p++;neg=true;}}
    const a=pred(),args=Array.from({length:a.types.length},()=>({kind:"unspecified"})), used=new Set();
    function assign(index,value){
      if(index>=args.length)fail("Argument out of range");
      if(used.has(index))fail("Duplicate argument");
      if(value.kind!=="unspecified"&&(value.kind==="proposition"?"proposition":"entity")!==a.types[index])fail("Argument type mismatch");
      used.add(index);args[index]=value;
    }
    if(!go){assign(0,first);let index=1;while(termStart())assign(index++,term(bound));}
    if(go&&!cat("position"))fail("go requires tagged argument");
    while(cat("position")){const index=["ra","re","ri","ro","ru"].indexOf(tokens[p++]);assign(index,term(bound));}
    let value={kind:"atom",predicate:a.node,args};
    if(neg)value={kind:"unary",op:"no",formula:value};
    if(tense)value={kind:"unary",op:tense,formula:value};
    return value;
  }
  function formula(bound){
    if(++depth>MAX_FORMULA_DEPTH)fail("Surface nesting limit exceeded");
    let v;
    if(cat("binary")){const op=tokens[p++];v={kind:"binary",op,left:group(bound),right:group(bound)};}
    else if(cat("quantifier")){const op=tokens[p++];if(!cat("variable"))fail("Expected variable");const variable=tokens[p++];v={kind:"quantifier",op,variable,formula:group([...bound,variable])};}
    else if(cat("tense")||peek()==="no"){const op=tokens[p++];v={kind:"unary",op,formula:group(bound)};}
    else v=atomic(bound);
    depth--;return v;
  }
  let mood=null,evidence=null;
  if(cat("mood"))mood=tokens[p++];else if(cat("evidence"))evidence=tokens[p++];
  const value=formula([]);
  if(peek()===".")p++;
  if(p!==tokens.length)fail("Unexpected trailing token");
  // Count actual formula nodes along each path, including implicit tense/NOT
  // wrappers and proposition-valued arguments. Predicate chains are separate.
  function checkDepth(f,d){
    if(d>MAX_FORMULA_DEPTH)fail("AST formula depth limit exceeded");
    if(f.kind==="binary"){checkDepth(f.left,d+1);checkDepth(f.right,d+1);}
    else if(f.kind==="unary"||f.kind==="quantifier")checkDepth(f.formula,d+1);
    else for(const a of f.args)if(a.kind==="proposition")checkDepth(a.formula,d+1);
  }
  checkDepth(value,1);
  const ast={kind:"sentence",mood,evidence,formula:value};
  if(generate(ast).length>MAX_LENGTH)fail("Canonical output size limit exceeded");
  return ast;
}
export const parseSentence=input=>parse(input,roots,particles);
