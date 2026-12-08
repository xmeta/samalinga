// Strict JSON and draft lexicon invariants; no external dependencies.
export function strictJson(source) {
  const value = JSON.parse(source);
  // JSON.parse has already established syntax. Scan decoded member names
  // within each object (including escaped keys), not arbitrary strings.
  const tokens = [...source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]:]/gs)].map(m=>m[0]);
  const stack=[];
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i];
    if(t==="{")stack.push(new Set());
    else if(t==="[")stack.push(null);
    else if(t==="}"||t==="]")stack.pop();
    else if(t.startsWith('"')&&tokens[i+1]===":"){
      const key=JSON.parse(t), keys=stack.at(-1);
      if(!keys||keys.has(key))throw Error("Duplicate or invalid JSON member: "+key);
      keys.add(key);
    }
  }
  return value;
}
const record=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const words={
  pronoun:"mi tu ta nu li",tense:"pa na fu",negation:"no",mood:"ka pe",
  reference:"lo la",group:"ke ki",placeholder:"ho",position:"ra re ri ro ru",
  prefix:"go",binary:"e o eo si bi",quantifier:"an en",variable:"za ze zi zo zu",
  formation:"ma jo",evidence:"se he du te ha ne"
};
const expected=new Map(Object.entries(words).flatMap(([category,s])=>s.split(" ").map(id=>[id,category])));
export function validateLexicon(roots,particles){
  if(!record(roots)||!record(particles)||Object.keys(roots).length===0)throw Error("Invalid lexicon");
  for(const [id,p] of Object.entries(particles)){
    if(!record(p)||p.id!==id||!expected.has(id)||p.category!==expected.get(id))throw Error("Invalid particle "+id);
  }
  if(Object.keys(particles).length!==expected.size)throw Error("Missing particle");
  for(const [id,r] of Object.entries(roots)){
    if(!record(r)||r.id!==id||/[^a-z]/.test(id)||!/^(?:[pbtdkgmnfszhclryw]?[aeiou]n?){2,}$/.test(id)||Object.hasOwn(particles,id)
      ||!Number.isInteger(r.arity)||r.arity<1||r.arity>5||!Array.isArray(r.arguments)||r.arguments.length!==r.arity)
      throw Error("Invalid root "+id);
    for(const [i,a] of r.arguments.entries()){
      if(!record(a)||a.position!==i+1||!["entity","proposition"].includes(a.type)||typeof a.role!=="string"||!a.role.trim())
        throw Error("Invalid argument "+id+":"+(i+1));
    }
  }
}
export function validateGrammar(source,particles){
  const text=source.replace(/\(\*[\s\S]*?\*\)/g,"");
  const rules=new Map();
  for(const statement of text.split(";")){
    if(!statement.trim())continue;
    const m=/^\s*([a-z]+)\s*=\s*([\s\S]+)$/.exec(statement);
    if(!m||rules.has(m[1]))throw Error("Invalid or duplicate EBNF production");
    rules.set(m[1],m[2].trim().replace(/\s+/g," "));
  }
  // The structural subset is explicitly mirrored in the parser.
  const structural={
    sentence:'[ mood | evidence ], formula, [ "." ]',
    formula:'atomic | unary, group | binary, group, group | quantifier, variable, group',
    atomic:'term, [ tense ], [ "no" ], predicate, { term }, { tagged } | "go", predicate, tagged, { tagged }',
    group:'"ke", formula, "ki"',
    term:'pronoun | variable | "lo", predicate | "la", name | "ho" | group',
    tagged:'position, term',
    predicate:'{ "ma" }, root, { "jo", root }',
    unary:'"no" | tense'
  };
  for(const [name,body] of Object.entries(structural))if(rules.get(name)!==body)throw Error("EBNF mismatch: "+name);
  const categories=["position","binary","quantifier","variable","tense","mood","evidence","pronoun"];
  for(const category of categories){
    const body=rules.get(category);
    if(!body||!/^"[a-z]+"(?: \| "[a-z]+")*$/.test(body))throw Error("Invalid EBNF category "+category);
    const listed=body.split(" | ").map(s=>JSON.parse(s));
    const actual=Object.keys(particles).filter(id=>particles[id].category===category);
    if(listed.length!==actual.length||new Set(listed).size!==listed.length||listed.some(id=>!actual.includes(id)))throw Error("EBNF category mismatch "+category);
  }
  if(rules.size!==Object.keys(structural).length+categories.length)throw Error("Unexpected EBNF production");
  const terminals=new Set([...text.matchAll(/"([a-z]+)"/g)].map(m=>m[1]));
  if(terminals.size!==Object.keys(particles).length||Object.keys(particles).some(id=>!terminals.has(id)))throw Error("EBNF particle inventory mismatch");
}
