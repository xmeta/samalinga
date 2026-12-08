// Explicit public boundary oracle; expected admission is specified separately from both implementations.
import {isDeepStrictEqual as equal} from "node:util";
import {parseSentence} from "../parser/index.mjs";
import {generate} from "../generator/index.mjs";
import {parseReference,ReferenceRejection} from "./reference-parser.mjs";

export function boundaryPilot({parse=parseSentence,referenceParse=parseReference,generateCanonical=generate}={}){
  const cases=[];
  const yes=(id,input)=>cases.push({id,input,expected:true});
  const no=(id,input)=>cases.push({id,input,expected:false});
  const canon=n=>'go mira ra mi re la "'+"A".repeat(n)+'".';
  const size=16384-canon(0).length;
  for(const n of [16383,16384,16385]){
    (n<=16384?yes:no)("raw-"+n,"mi sana.".padEnd(n," "));
  }
  for(const n of [size-1,size,size+1]){
    const add=n<=size?yes:no;
    add("canonical-name-"+n,canon(n));
    add("surface-name-"+n,'mi mira la "'+"A".repeat(n)+'".');
  }
  yes("canonical-without-period",canon(size).slice(0,-1));
  const nested=(n,s)=>"no ke ".repeat(n)+s+" ki".repeat(n)+".";
  for(const n of [125,126,127,128]){
    (n<=127?yes:no)("plain-depth-"+n,nested(n,"mi sana"));
    (n<=125?yes:no)("implicit-depth-"+n,nested(n,"mi pa no ama tu"));
    (n<=126?yes:no)("prop-depth-"+n,nested(n,"mi sabi ke tu sana ki"));
  }
  yes("long-jo","mi sana"+" jo sana".repeat(2000)+".");
  no("jo-over-limit","mi sana"+" jo sana".repeat(2048)+".");
  for(const cp of [0,1,31,127,128,133,159,0xd800,0xdfff]){
    no("escaped-invalid-"+cp,'mi mira la "A\\u'+cp.toString(16).padStart(4,"0")+'B".');
    no("raw-invalid-"+cp,'mi mira la "A'+String.fromCharCode(cp)+'B".');
  }
  for(const [i,v] of ["A B","A~B","A\u00a0B","é","e\u0301","漢字","😀",'A"B',"A\\B","A\u2028B"].entries())
    yes("valid-name-"+i,"mi mira la "+JSON.stringify(v)+".");
  yes("escaped-pair",'mi mira la "\\uD83D\\uDE00".');
  no("blank-name",'mi mira la "   ".');
  no("invalid-type-null",null);
  no("invalid-type-object",{});
  no("invalid-type-number",123);
  // Check deep left-associated predicates iteratively rather than relying on
  // Node's recursive deep equality or the production generator as sole oracle.
  function longShape(ast){
    let p=ast.formula.predicate;
    for(let i=0;i<2000;i++){
      if(p.kind!=="andPredicate"||!equal(p.right,{kind:"root",id:"sana"}))return false;
      p=p.left;
    }
    return equal(p,{kind:"root",id:"sana"})&&equal(ast.formula.args,[{kind:"pronoun",id:"mi"}]);
  }
  const rows=[];
  for(const c of cases){
    let actual=null,reference=null,actualError=null,referenceError=null,internalError=false;
    let canonical=null,stage="surface_admission",diagnostic=null;
    try{actual=parse(c.input);}catch(e){actualError=String(e?.message??e);internalError||=e?.constructor!==Error;}
    try{reference=referenceParse(c.input);}catch(e){referenceError=String(e?.message??e);internalError||=!(e instanceof ReferenceRejection);}
    let matched=!internalError&&(actual!==null)===c.expected&&(reference!==null)===c.expected;
    if(matched&&c.expected){
      try{
        stage="canonical_generation";
        canonical=generateCanonical(actual);
        stage="canonical_reparse";
        const reparsed=referenceParse(canonical);
        stage="canonical_comparison";
        if(c.id==="long-jo"){
          matched=longShape(actual)&&longShape(reference)&&longShape(reparsed)&&canonical==="go sana"+" jo sana".repeat(2000)+" ra mi.";
        }else matched=equal(actual,reference)&&equal(reparsed,reference);
        if(!matched)diagnostic={name:"Mismatch",message:"AST or canonical shape differs",code:null};
      }catch(e){
        matched=false;
        diagnostic={name:String(e?.name??"ThrownValue"),message:String(e?.message??e),code:typeof e?.code==="string"?e.code:null};
      }
    }
    rows.push({id:c.id,expected:c.expected,actual_accepted:actual!==null,reference_accepted:reference!==null,
      actual_error:actualError,reference_error:referenceError,passed:matched,
      ...(matched?{}:{input:c.input,canonical,stage,diagnostic:diagnostic??{name:"Mismatch",message:"Unexpected surface admission or internal error",code:null}})});
  }
  return {total:rows.length,passed:rows.filter(r=>r.passed).length,rows};
}
