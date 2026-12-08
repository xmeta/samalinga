// Candidate-only serializer derived from generator/index.mjs; not independent.
// Input must be a validated AST from the parser.
export function generateCandidateV2(ast){
  const group=f=>"ke "+formula(f)+" ki";
  function pred(p){
    let prefix="";
    while(p.kind==="causePredicate"){prefix+="ma ";p=p.predicate;}
    const rights=[];
    // Parsed jo chains are left-associated; avoid recursion over their length.
    while(p.kind==="andPredicate"){if(p.right.kind!=="root")throw Error("Invalid predicate");rights.push(p.right.id);p=p.left;}
    if(p.kind!=="root")throw Error("Invalid predicate");
    return prefix+[p.id,...rights.reverse()].join(" jo ");
  }
  function term(t){switch(t.kind){case "pronoun":case "variable":return t.id;case "unspecified":return "ho";case "reference":return "lo "+pred(t.predicate);case "name":return "la "+JSON.stringify(t.value);case "proposition":return group(t.formula);default:throw Error("Invalid term");}}
  function formula(f){switch(f.kind){case "atom":return "go "+pred(f.predicate)+" "+f.args.map((a,i)=>["ra","re","ri","ro","ru"][i]+" "+term(a)).join(" ");case "unary":return f.op+" "+group(f.formula);case "binary":return f.op+" "+group(f.left)+" "+group(f.right);case "quantifier":return f.op+" "+f.variable+" "+group(f.formula);case "exactly":return "ko "+JSON.stringify(String(f.count))+" "+f.variable+" "+group(f.formula);case "entityCause":return "ce "+term(f.causer)+" "+term(f.affected)+" "+pred(f.predicate);default:throw Error("Invalid formula");}}
  return [ast.mood||ast.evidence,formula(ast.formula)].filter(Boolean).join(" ")+".";
}
