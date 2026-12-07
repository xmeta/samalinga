// Input must be a validated AST from the parser.
export function generate(ast){
  const group=f=>"ke "+formula(f)+" ki";
  function pred(p){if(p.kind==="root")return p.id;if(p.kind==="andPredicate")return pred(p.left)+" jo "+pred(p.right);if(p.kind==="causePredicate")return "ma "+pred(p.predicate);throw Error("Invalid predicate");}
  function term(t){switch(t.kind){case "pronoun":case "variable":return t.id;case "unspecified":return "ho";case "reference":return "lo "+pred(t.predicate);case "name":return "la "+JSON.stringify(t.value);case "proposition":return group(t.formula);default:throw Error("Invalid term");}}
  function formula(f){switch(f.kind){case "atom":return "go "+pred(f.predicate)+" "+f.args.map((a,i)=>["ra","re","ri","ro","ru"][i]+" "+term(a)).join(" ");case "unary":return f.op+" "+group(f.formula);case "binary":return f.op+" "+group(f.left)+" "+group(f.right);case "quantifier":return f.op+" "+f.variable+" "+group(f.formula);default:throw Error("Invalid formula");}}
  return [ast.mood||ast.evidence,formula(ast.formula)].filter(Boolean).join(" ")+".";
}
