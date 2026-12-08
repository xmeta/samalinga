// Public development structural pilot; no independent adjudication or language comparison.
import {readFileSync} from "node:fs";
import {isDeepStrictEqual as equal} from "node:util";
import {parseCandidate,parseCandidateV2} from "./candidate-parser.mjs";
import {generateCandidateV2} from "./candidate-v2-generator.mjs";
import {generate} from "../generator/index.mjs";
import {toCandidateMeaning} from "./candidate-meaning.mjs";
import {loadPublic} from "./issue8.mjs";

const roots=JSON.parse(readFileSync(new URL("../lexicon/roots.json",import.meta.url),"utf8"));
const concepts={love:"ama",like:"suki",water:"pani",human:"manu",book:"kitabu",tea:"cai",see:"mira",read:"soma",know:"sabi",give:"dona",desire:"yau",drink:"biba",travel:"safari",healthy:"sana",good:"hao",light:"luma",world:"munda",language:"linga",organism:"biyo",same:"sama"};
const refs={speaker:"mi",addressee:"tu",third:"ta",speaker_group:"nu",third_plural:"li"};
const ops={not:"no",past:"pa",present:"na",future:"fu",and:"e",or:"o",xor:"eo",implies:"si",iff:"bi",exists:"en",forall:"an",possible:"po",necessary:"ni",obligatory:"do",permitted:"pu",cause_event:"ca"};
const markers={question:"ka",request:"pe",observation:"se",report:"he",inference:"du",verification:"te",hypothesis:"ha",unknown:"ne"};
const variableIds=["za","ze","zi","zo","zu"],slots=["ra","re","ri","ro","ru"];
class OutsideProjection extends Error {}
const outside=reason=>{throw new OutsideProjection(reason);};
const mapped=(map,k)=>Object.hasOwn(map,k)?map[k]:outside("unmapped:"+k);
const group=s=>"ke "+s+" ki";
// Encode the developer-draft neutral expression directly, not from parser AST.
// This is a narrow structural mapping, not a claim of natural or uniquely correct translation.
function render(target,version){
  function term(t,env){
    switch(t[0]){
      case "ref":return mapped(refs,t[1]);
      case "var":{const i=env.lastIndexOf(t[1]);if(i<0)outside("free_variable");return variableIds[i];}
      case "description":return "lo "+mapped(concepts,t[1]);
      case "name":return "la "+JSON.stringify(t[1]);
      case "unspecified":return "ho";
      case "proposition":return group(formula(t[1],env));
      default:outside("term:"+t[0]);
    }
  }
  function formula(t,env){
    const [op,...a]=t;
    if(op==="relation"){
      const id=mapped(concepts,a[0]);return "go "+id+" "+a.slice(1).map((v,i)=>slots[i]+" "+term(v,env)).join(" ");
    }
    if(["not","past","present","future","possible","necessary","obligatory","permitted"].includes(op))return mapped(ops,op)+" "+group(formula(a[0],env));
    if(["and","or","xor","implies","iff","cause_event"].includes(op))return mapped(ops,op)+" "+group(formula(a[0],env))+" "+group(formula(a[1],env));
    if(["forall","exists"].includes(op)){
      if(env.length===variableIds.length)outside("binder_depth");
      return mapped(ops,op)+" "+variableIds[env.length]+" "+group(formula(a[1],[...env,a[0]]));
    }
    if(version===2&&op==="exactly"){
      if(env.length===variableIds.length)outside("binder_depth");
      return "ko "+JSON.stringify(String(a[0]))+" "+variableIds[env.length]+" "+group(formula(a[2],[...env,a[1]]));
    }
    if(version===2&&op==="cause_entity")return "ce "+term(a[0],env)+" "+term(a[1],env)+" "+mapped(concepts,a[2]);
    // Existing ma remains a placeholder, not a verified cause relation.
    outside("formula:"+op);
  }
  let f=target,mark="";
  if(f[0]==="question"||f[0]==="request"){mark=mapped(markers,f[0]);f=f[1];}
  else if(f[0]==="evidence"){mark=mapped(markers,f[1]);f=f[2];}
  return (mark?mark+" ":"")+formula(f,[])+".";
}
// Normalize target variables to de Bruijn indices independently of runtime projection.
function expected(t,env=[]){
  const [op,...a]=t;
  if(op==="var"){const i=env.lastIndexOf(a[0]);if(i<0)throw Error("Free target variable");return ["bound",env.length-1-i];}
  if(op==="forall"||op==="exists")return [op,expected(a[1],[...env,a[0]])];
  if(op==="exactly")return [op,a[0],expected(a[2],[...env,a[1]])];
  return [op,...a.map(v=>Array.isArray(v)?expected(v,env):v)];
}
// Decode the existing semantic IR, rather than simply reversing the renderer's surface text.
function projected(ir){
  function term(t){
    switch(t.kind){
      case "context_index":return ["ref",({context_third:"third",context_plural:"third_plural"})[t.id]??t.id];
      case "bound":return ["bound",t.index];
      case "unspecified":return ["unspecified"];
      case "name_reference":return ["name",t.value];
      case "unresolved_description":
        if(t.predicate.kind!=="concept")throw Error("Unexpected description");
        return ["description",t.predicate.id];
      case "proposition":return ["proposition",formula(t.formula)];
      default:throw Error("Unexpected term "+t.kind);
    }
  }
  function formula(f){
    switch(f.kind){
      case "relation":
        if(f.predicate.kind!=="concept")throw Error("Unexpected predicate");
        return ["relation",f.predicate.id,...f.arguments.map(a=>term(a.value))];
      case "unary":return [f.op,formula(f.formula)];
      case "binary":return [f.op,formula(f.left),formula(f.right)];
      case "quantifier":return [f.op,formula(f.formula)];
      case "exactly":return ["exactly",f.count,formula(f.formula)];
      case "entity_cause":return ["cause_entity",term(f.causer),term(f.affected),f.predicate.id];
      default:throw Error("Unexpected formula "+f.kind);
    }
  }
  let f=formula(ir.formula);
  if(ir.mood)f=[ir.mood==="polar_question"?"question":ir.mood,f];
  if(ir.epistemic_claim)f=["evidence",ir.epistemic_claim.replace(/_claim$/,""),f];
  return f;
}
export function candidateDev96Pilot(version=1){
  if(version!==1&&version!==2)throw Error("Unsupported candidate version");
  const parse=version===2?parseCandidateV2:parseCandidate,serialize=version===2?generateCandidateV2:generate;
  const ctx=loadPublic(), rows=[];
  for(const t of ctx.tasks){
    const base={id:t.id,stratum:t.stratum,difficulty:t.difficulty,target:t.meaning};
    let surface;
    try{surface=render(t.meaning,version);}catch(e){
      if(!(e instanceof OutsideProjection))throw e;
      rows.push({...base,status:"outside_current_projection",reason:e.message});continue;
    }
    try{
      const ast=parse(surface), canonical=serialize(ast), other=parse(canonical);
      const expectedTarget=expected(t.meaning), actual=projected(toCandidateMeaning(ast,roots,version)), reference=projected(toCandidateMeaning(other,roots,version));
      const matched=equal(ast,other)&&equal(actual,expectedTarget)&&equal(reference,expectedTarget);
      rows.push({...base,surface,expected_structure:expectedTarget,actual_structure:actual,canonical_structure:reference,canonical,
        status:matched?"structural_match":"mismatch",written_utf16:surface.length});
    }catch(e){rows.push({...base,surface,status:"error",reason:String(e.message)});}
  }
  const summarize=rs=>{
    const count=s=>rs.filter(r=>r.status===s).length;
    const matched=count("structural_match"),outside=count("outside_current_projection"),failed=count("mismatch")+count("error");
    return {total:rs.length,structural_match:matched,outside_current_projection:outside,failed,
      all_task_structural_match:matched/rs.length,within_projection_match:rs.length-outside?matched/(rs.length-outside):null};
  };
  return {scope:"candidate_developer_draft_structural_mapping_only",manifest_sha256:ctx.manifest_sha256,
    all:summarize(rows),strata:Object.fromEntries([...new Set(rows.map(r=>r.stratum))].map(s=>[s,summarize(rows.filter(r=>r.stratum===s))])),
    rows,limitations:["Outside projection is not proof of linguistic inexpressibility.","Surface and canonical use the same candidate parser and candidate meaning IR; no independent semantic adjudication.","Structural agreement is not meaning equivalence, reference resolution or truth.","Written UTF-16 lengths are draft encodings, not optimal expression or speech measurements."]};
}
