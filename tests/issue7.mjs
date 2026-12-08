import assert from "node:assert/strict";
import {parseSentence as parse} from "../parser/index.mjs";
import {generate} from "../generator/index.mjs";
import {truth} from "../logic/truth.mjs";
import {strictJson,validateLexicon,validateGrammar} from "../lexicon/validate.mjs";

// Expected nodes and canonical text are specified independently of P and G.
const root=id=>({kind:"root",id});
const pronoun=id=>({kind:"pronoun",id});
const variable=id=>({kind:"variable",id});
const unspecified=()=>({kind:"unspecified"});
const ref=id=>({kind:"reference",predicate:root(id)});
const name=value=>({kind:"name",value});
const prop=formula=>({kind:"proposition",formula});
const atom=(predicate,...args)=>({kind:"atom",predicate:typeof predicate==="string"?root(predicate):predicate,args});
const unary=(op,formula)=>({kind:"unary",op,formula});
const binary=(op,left,right)=>({kind:"binary",op,left,right});
const quantifier=(op,variable,formula)=>({kind:"quantifier",op,variable,formula});
const sentence=(formula,mood=null,evidence=null)=>({kind:"sentence",mood,evidence,formula});
const mi=pronoun("mi"),tu=pronoun("tu"),za=variable("za"),ze=variable("ze");
export function runIssue7Checks(roots,particles,grammar){
  let checks=0;
  const test=(label,fn)=>{try{fn();checks++;}catch(e){throw Error(label,{cause:e});}};
  const reject=(s,pattern)=>test("reject "+s.slice(0,90),()=>assert.throws(()=>parse(s),pattern));
  const expected=(surface,ast,canonical)=>test("oracle "+surface.slice(0,90),()=>{
    assert.deepEqual(parse(surface),ast);
    assert.equal(generate(ast),canonical);
    assert.deepEqual(parse(canonical),ast);
  });
  const love=atom("ama",mi,tu);
  expected("mi pa no ama tu.",sentence(unary("pa",unary("no",love))),"pa ke no ke go ama ra mi re tu ki ki.");
  expected("no ke pa ke mi ama tu ki ki.",sentence(unary("no",unary("pa",love))),"no ke pa ke go ama ra mi re tu ki ki.");
  expected("mi dona ri tu.",sentence(atom("dona",mi,unspecified(),tu)),"go dona ra mi re ho ri tu.");
  expected("go dona ri tu ra mi re lo kitabu.",sentence(atom("dona",mi,ref("kitabu"),tu)),"go dona ra mi re lo kitabu ri tu.");
  expected("ka tu ama mi.",sentence(atom("ama",tu,mi),"ka"),"ka go ama ra tu re mi.");
  expected("se mi sana.",sentence(atom("sana",mi),null,"se"),"se go sana ra mi.");
  expected("mi sabi ke tu sana ki.",sentence(atom("sabi",mi,prop(atom("sana",tu)))),"go sabi ra mi re ke go sana ra tu ki.");
  expected("an za ke si ke za manu ki ke za biyo ki ki.",sentence(quantifier("an","za",binary("si",atom("manu",za),atom("biyo",za)))),"an za ke si ke go manu ra za ki ke go biyo ra za ki ki.");
  expected("en za ke an ze ke za ama ze ki ki.",sentence(quantifier("en","za",quantifier("an","ze",atom("ama",za,ze)))),"en za ke an ze ke go ama ra za re ze ki ki.");
  expected("an za ke e ke en za ke za sana ki ki ke za manu ki ki.",sentence(quantifier("an","za",binary("e",quantifier("en","za",atom("sana",za)),atom("manu",za)))),"an za ke e ke en za ke go sana ra za ki ki ke go manu ra za ki ki.");
  const joined={kind:"andPredicate",left:{kind:"andPredicate",left:root("sana"),right:root("manu")},right:root("hao")};
  expected("mi ma sana jo manu jo hao tu.",sentence(atom({kind:"causePredicate",predicate:joined},mi,tu)),"go ma sana jo manu jo hao ra mi re tu.");
  expected('mi mira la "名😀".',sentence(atom("mira",mi,name("名😀"))),'go mira ra mi re la "名😀".');
  expected('mi mira la "\\uD83D\\uDE00".',sentence(atom("mira",mi,name("😀"))),'go mira ra mi re la "😀".');
  for(const s of ["mi sabi tu.","mi ama ke tu sana ki.","e ke en za ke za sana ki ki ke za manu ki.","an za ke ze sana ki.","mi ma ma sana tu.","mi sana jo ama.","go dona ra mi ra ho.","go sabi ra ke mi sana ki re ho.","go safari ru mi.","mi dona ho re tu."])reject(s);

  // Raw and canonical length are separately bounded, including omitted period.
  for(const n of [16383,16384,16385]){
    const s="mi sana.".padEnd(n," ");
    if(n<=16384)expected(s,sentence(atom("sana",mi)),"go sana ra mi.");
    else reject(s,/input size/);
  }
  const canonicalName=n=>'go mira ra mi re la "'+"A".repeat(n)+'".';
  const size=16384-canonicalName(0).length;
  for(const n of [size-1,size]){
    const value="A".repeat(n);
    expected('mi mira la "'+value+'".',sentence(atom("mira",mi,name(value))),canonicalName(n));
    expected(canonicalName(n),sentence(atom("mira",mi,name(value))),canonicalName(n));
  }
  reject('mi mira la "'+"A".repeat(size+1)+'".',/Canonical output size/);
  reject(canonicalName(size+1),/input size/);
  expected(canonicalName(size).slice(0,-1),sentence(atom("mira",mi,name("A".repeat(size)))),canonicalName(size));
  reject('mi mira la "'+"A".repeat(16370)+'".',/Canonical output size/);
  const nested=(n,inner)=>"no ke ".repeat(n)+inner+" ki".repeat(n)+".";
  const wrap=(n,inner)=>{for(let i=0;i<n;i++)inner=unary("no",inner);return inner;};
  for(const n of [124,125]){
    expected(nested(n,"mi pa no ama tu"),sentence(wrap(n,unary("pa",unary("no",love)))),nested(n,"pa ke no ke go ama ra mi re tu ki ki"));
  }
  reject(nested(126,"mi pa no ama tu"),/AST formula depth/);
  reject(nested(127,"mi pa no ama tu"),/AST formula depth/);
  expected(nested(127,"mi sana"),sentence(wrap(127,atom("sana",mi))),nested(127,"go sana ra mi"));
  reject(nested(128,"mi sana"),/Surface nesting/);
  expected(nested(126,"mi sabi ke tu sana ki"),sentence(wrap(126,atom("sabi",mi,prop(atom("sana",tu))))),nested(126,"go sabi ra mi re ke go sana ra tu ki"));
  reject(nested(127,"mi sabi ke tu sana ki"),/Surface nesting|AST formula depth/);
  const chain="sana"+" jo sana".repeat(2000);
  let chainAst=root("sana");
  for(let i=0;i<2000;i++)chainAst={kind:"andPredicate",left:chainAst,right:root("sana")};
  // Node assert's deep comparison itself can overflow on very deep predicates.
  test("long jo chain independent shape",()=>{
    const s="mi "+chain+".", canonical="go "+chain+" ra mi.";
    const a=parse(s), b=parse(canonical);
    for(const ast of [a,b]){
      assert.deepEqual(ast.formula.args,[mi]);
      let p=ast.formula.predicate;
      for(let i=0;i<2000;i++){assert.equal(p.kind,"andPredicate");assert.deepEqual(p.right,root("sana"));p=p.left;}
      assert.deepEqual(p,root("sana"));
      assert.equal(generate(ast),canonical);
    }
    assert.equal(generate(sentence(atom(chainAst,mi))),canonical);
  });
  reject("mi sana"+" jo sana".repeat(2048)+".",/input size/);

  for(const cp of [0,1,31,127,128,133,159,0xd800,0xdfff]){
    const escaped="\\u"+cp.toString(16).padStart(4,"0");
    reject('mi mira la "A'+escaped+'B".',/Invalid name/);
    reject('mi mira la "A'+String.fromCharCode(cp)+'B".');
  }
  for(const value of ["A\u0020B","A\u007eB","A\u00a0B","é","e\u0301","漢字","😀",'A"B',"A\\B","A\u2028B"]){
    const q=JSON.stringify(value);
    expected("mi mira la "+q+".",sentence(atom("mira",mi,name(value))),"go mira ra mi re la "+q+".");
  }
  reject('mi mira la "   ".',/Invalid name/);

  for(const [p,r] of [[true,false],[false,true]])test("NOT "+p,()=>assert.equal(truth("no",p),r));
  for(const args of [["no"],["no",1],["no",true,false],["e",true],["e",true,0],["e",true,false,true],["unknown",true,false]])test("truth invalid "+args,()=>assert.throws(()=>truth(...args)));

  for(const source of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"x":[{"a":1,"a":2}]}','{"__proto__":1,"__proto__":2}'])test("duplicate JSON "+source,()=>assert.throws(()=>strictJson(source),/Duplicate/));
  test("separate JSON scopes",()=>assert.deepEqual(strictJson('{"a":1,"b":[{"a":2},{"a":3}],"c":"a: }"}'),{a:1,b:[{a:2},{a:3}],c:"a: }"}));
  for(const arity of [1,2,3,4,5])test("valid dictionary arity "+arity,()=>{
    const r=structuredClone(roots);
    r.ama.arity=arity;
    r.ama.arguments=Array.from({length:arity},(_,i)=>({position:i+1,type:"entity",role:"slot"+(i+1)}));
    validateLexicon(r,particles);
  });
  for(const [label,mutate] of [
    ["root id",r=>r.ama.id="suki"],["arity zero",r=>r.ama.arity=0],
    ["arity six",r=>{r.ama.arguments=Array.from({length:6},(_,i)=>({position:i+1,type:"entity",role:"x"}));r.ama.arity=6;}],
    ["arity mismatch",r=>r.ama.arity=3],["noninteger arity",r=>r.ama.arity=1.5],
    ["duplicate position",r=>r.ama.arguments[1].position=1],["wrong position type",r=>r.ama.arguments[0].position="1"],
    ["unknown type",r=>r.ama.arguments[1].type="number"],["empty role",r=>r.ama.arguments[0].role=""],
    ["collision",r=>r.mi={...r.ama,id:"mi"}]
  ])test("lexicon "+label,()=>{const r=structuredClone(roots);mutate(r);assert.throws(()=>validateLexicon(r,particles));});
  for(const [label,mutate] of [["id",p=>p.mi.id="tu"],["category",p=>p.ra.category="pronoun"],["missing",p=>delete p.jo],["extra",p=>p.x={id:"x",category:"group"}]])test("particle "+label,()=>{const p=structuredClone(particles);mutate(p);assert.throws(()=>validateLexicon(roots,p));});
  for(const [label,alter] of [["missing",s=>s.replace(' | "ru"',"")],["duplicate",s=>s.replace('"ra" | "re"','"ra" | "ra"')],["structure",s=>s.replace('"go", predicate','"go", term')],["unknown",s=>s.replace('"ka" | "pe"','"ka" | "xx"')]])test("grammar "+label,()=>assert.throws(()=>validateGrammar(alter(grammar),particles)));

  // Seeded independent grammar/AST oracle, not G(P(s))-only.
  let state=0x53414d41;
  function pick(xs){state=(Math.imul(state,1664525)+1013904223)>>>0;return xs[(state>>>8)%xs.length];}
  function entity(bound){const id=pick(["mi","tu","ta","ho","lo","name",...bound]);if(id==="ho")return [unspecified(),"ho"];if(id==="lo")return [ref("pani"),"lo pani"];if(id==="name"){const v=pick(["名😀","A B",'A"B',"e\u0301","A\\B"]);return [name(v),"la "+JSON.stringify(v)];}return [bound.includes(id)?variable(id):pronoun(id),id];}
  function make(d,bound){
    const kind=d>0?pick(["atom","atom","unary","binary","quantifier","prop"]):"atom";
    if(kind==="unary"){const op=pick(["no","pa","na","fu"]),x=make(d-1,bound);return [unary(op,x[0]),op+" ke "+x[1]+" ki",op+" ke "+x[2]+" ki"];}
    if(kind==="binary"){const op=pick(["e","o","eo","si","bi"]),a=make(d-1,bound),b=make(d-1,bound);return [binary(op,a[0],b[0]),op+" ke "+a[1]+" ki ke "+b[1]+" ki",op+" ke "+a[2]+" ki ke "+b[2]+" ki"];}
    if(kind==="quantifier"){const op=pick(["an","en"]),id=pick(["za","ze","zi"]),x=make(d-1,[...bound,id]);return [quantifier(op,id,x[0]),op+" "+id+" ke "+x[1]+" ki",op+" "+id+" ke "+x[2]+" ki"];}
    const a=entity(bound);
    if(kind==="prop"){const b=make(d-1,bound);return [atom("sabi",a[0],prop(b[0])),a[1]+" sabi ke "+b[1]+" ki","go sabi ra "+a[1]+" re ke "+b[2]+" ki"];}
    const id=pick(["ama","mira","dona","sana","safari"]), arity={ama:2,mira:2,dona:3,sana:1,safari:4}[id];
    const args=[a,...Array.from({length:arity-1},()=>entity(bound))];
    const slots=["ra","re","ri","ro"], canonical="go "+id+" "+args.map((a,i)=>slots[i]+" "+a[1]).join(" ");
    const surface=pick([args[0][1]+" "+id+(arity>1?" "+args.slice(1).map(a=>a[1]).join(" "):""),"go "+id+" "+args.map((a,i)=>slots[i]+" "+a[1]).reverse().join(" ")]);
    return [atom(id,...args.map(a=>a[0])),surface,canonical];
  }
  for(let i=0;i<512;i++){
    const [f,s,c]=make(5,[]), mark=pick([null,"ka","pe","se","he","du","te","ha","ne"]);
    const mood=["ka","pe"].includes(mark)?mark:null,evidence=mark&&!mood?mark:null;
    const prefix=mark?mark+" ":"";
    expected(prefix+s+(i%2?".":""),sentence(f,mood,evidence),prefix+c+".");
  }
  console.log(checks+" Issue #7 checks passed (seed 0x53414d41, 512 generated independent oracle cases)");
}
