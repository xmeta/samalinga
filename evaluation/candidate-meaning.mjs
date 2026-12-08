// Experimental structural projection fork of meaning-ir.mjs; not adopted.
// Concept IDs are local, provisional mappings; a shared cross-language registry needs review.
const ids={ama:"love",suki:"like",pani:"water",manu:"human",kitabu:"book",cai:"tea",
  mira:"see",soma:"read",sabi:"know",dona:"give",yau:"desire",biba:"drink",safari:"travel",
  sana:"healthy",hao:"good",luma:"light",munda:"world",linga:"language",biyo:"organism",sama:"same"};
const pronouns={mi:"speaker",tu:"addressee",ta:"context_third",nu:"speaker_group",li:"context_plural"};
const ops={e:"and",o:"or",eo:"xor",si:"implies",bi:"iff",no:"not",pa:"past",na:"present",fu:"future",an:"forall",en:"exists",po:"possible",ni:"necessary",do:"obligatory",pu:"permitted",ca:"cause_event"};
const moods={ka:"polar_question",pe:"request"};
const evidence={se:"observation_claim",he:"report_claim",du:"inference_claim",te:"verification_claim",ha:"hypothesis_claim",ne:"unknown_claim"};
function mapped(map,key){if(!Object.hasOwn(map,key))throw Error("Unsupported symbol "+key);return map[key];}
export function toCandidateMeaning(ast,roots,version=1) {
  if(version!==1&&version!==2)throw Error("Unsupported candidate version");
  function pred(p){
    if(p.kind==="root")return {kind:"concept",id:mapped(ids,p.id)};
    if(p.kind==="andPredicate"){
      // Flatten left-associative chains iteratively, preserving operand order.
      const rights=[];let cur=p;
      while(cur.kind==="andPredicate"){rights.push(cur.right);cur=cur.left;}
      return {kind:"predicate_conjunction",operands:[pred(cur),...rights.reverse().map(pred)]};
    }
    if(p.kind==="causePredicate")return {kind:"causation_placeholder",predicate:pred(p.predicate)};
    throw Error("Unsupported predicate "+p.kind);
  }
  function term(t,b){
    switch(t.kind){
      case "pronoun":return {kind:"context_index",id:mapped(pronouns,t.id)};
      case "variable":{const index=b.lastIndexOf(t.id);if(index<0)throw Error("Free variable");return {kind:"bound",index:b.length-1-index};}
      case "unspecified":return {kind:"unspecified"};
      case "name":return {kind:"name_reference",value:t.value};
      case "reference":return {kind:"unresolved_description",predicate:pred(t.predicate)};
      case "proposition":return {kind:"proposition",formula:formula(t.formula,b)};
      default:throw Error("Unsupported term "+t.kind);
    }
  }
  function formula(f,b){
    switch(f.kind){
      case "atom":{
        const roles=f.predicate.kind==="root"?roots[f.predicate.id].arguments.map(a=>a.role):f.predicate.kind==="causePredicate"?["causer","affected"]:["shared_entity"];
        if(roles.length!==f.args.length)throw Error("Role mismatch");
        return {kind:"relation",predicate:pred(f.predicate),arguments:f.args.map((a,i)=>({role:roles[i],value:term(a,b)}))};
      }
      case "unary":return {kind:"unary",op:mapped(ops,f.op),formula:formula(f.formula,b)};
      case "binary":return {kind:"binary",op:mapped(ops,f.op),left:formula(f.left,b),right:formula(f.right,b)};
      case "quantifier":return {kind:"quantifier",op:mapped(ops,f.op),formula:formula(f.formula,[...b,f.variable])};
      case "exactly":
        if(version!==2)throw Error("Requires candidate v2");
        return {kind:"exactly",count:f.count,formula:formula(f.formula,[...b,f.variable])};
      case "entityCause":
        if(version!==2)throw Error("Requires candidate v2");
        return {kind:"entity_cause",causer:term(f.causer,b),affected:term(f.affected,b),predicate:pred(f.predicate)};
      default:throw Error("Unsupported formula "+f.kind);
    }
  }
  if(ast.kind!=="sentence")throw Error("Expected sentence");
  return {schema:"meaning-structure-candidate-v"+version,mood:ast.mood?mapped(moods,ast.mood):null,
    epistemic_claim:ast.evidence?mapped(evidence,ast.evidence):null,formula:formula(ast.formula,[])};
}
