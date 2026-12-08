import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {isDeepStrictEqual} from "node:util";
import {strictJson} from "../lexicon/validate.mjs";

export const STRATA=["daily","arguments_reference","negation_logic","quantification_scope","tense_modality","causality_evidence"];
export const DIFFICULTIES=["basic","advanced"];
export const LANGUAGES=["samalinga","lidepla","lojban","esperanto","toki_pona","english"];
const ROLES=["target","primary","primary","additional","additional","reference"];
export const FOUNDATION="74c935b19c0a7d7bec756f39f3500cded67617cd";
export const PINNED_FILES=["evaluation/dev96.json","evaluation/protocol.md","evaluation/issue8-schema.json","evaluation/issue8.mjs","evaluation/issue8-check.mjs",".github/workflows/evaluation.yml","lexicon/validate.mjs"];
const hash=b=>createHash("sha256").update(b).digest("hex");
const fail=(p,msg)=>{throw Error(p+": "+msg);};
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const eq=isDeepStrictEqual;
const schema=strictJson(readFileSync(new URL("./issue8-schema.json",import.meta.url),"utf8"));
const types={object:obj,array:Array.isArray,string:v=>typeof v==="string",integer:Number.isSafeInteger,null:v=>v===null};
// Deliberately limited to keywords in the checked-in schema. Not a general JSON Schema engine.
export function validateSchema(value,s,p="$"){
  if(s.$ref){
    const key=s.$ref.match(/^#\/\$defs\/([a-z]+)$/)?.[1];
    if(!key||!Object.hasOwn(schema.$defs,key))fail(p,"unknown schema reference");
    return validateSchema(value,schema.$defs[key],p);
  }
  if(s.anyOf){
    if(!s.anyOf.some(c=>{try{validateSchema(value,c,p);return true;}catch{return false;}}))fail(p,"no matching schema option");
  }
  if(Object.hasOwn(s,"const")&&!eq(value,s.const))fail(p,"constant mismatch");
  if(s.enum&&!s.enum.some(x=>eq(value,x)))fail(p,"invalid enumeration");
  if(s.type&&![s.type].flat().some(t=>types[t]?.(value)))fail(p,"invalid type");
  if(s.pattern&&(typeof value!=="string"||!new RegExp(s.pattern,"u").test(value)))fail(p,"pattern mismatch");
  if(s.minLength!==undefined&&value.length<s.minLength)fail(p,"short string");
  if(s.minimum!==undefined&&value<s.minimum)fail(p,"below minimum");
  if(Array.isArray(value)){
    if(value.length<(s.minItems??0)||value.length>(s.maxItems??Infinity))fail(p,"array length");
    if(s.items)value.forEach((x,i)=>validateSchema(x,s.items,p+"["+i+"]"));
  }
  if(obj(value)){
    if(Object.keys(value).length<(s.minProperties??0))fail(p,"too few properties");
    for(const k of s.required??[])if(!Object.hasOwn(value,k))fail(p,"missing "+k);
    for(const [k,v] of Object.entries(value)){
      if(Object.hasOwn(s.properties??{},k))validateSchema(v,s.properties[k],p+"."+k);
      else if(s.additionalProperties===false)fail(p,"unknown field "+k);
      else if(obj(s.additionalProperties))validateSchema(v,s.additionalProperties,p+"."+k);
    }
  }
}
// Neutral development AST. This validates structure and binding, NOT semantic equivalence.
const relationArity={love:2,like:2,drink:2,read:2,healthy:1,human:1,book:1,water:1,see:2,know:2,desire:2,give:3,same:2,language:1,good:1,travel:4,organism:1};
const referents=new Set(["speaker","addressee","third","speaker_group","third_plural"]);
const unary=new Set(["not","question","request","past","present","future","possible","necessary","obligatory","permitted"]);
const binary=new Set(["and","or","xor","implies","iff","cause_event"]);
const evidence=new Set(["observation","report","inference","verification","hypothesis","unknown"]);
function nonempty(v){return typeof v==="string"&&v.trim().length>0;}
function ast(n,kind,env=[],depth=0){
  if(depth>64||!Array.isArray(n)||!nonempty(n[0]))fail("meaning","invalid or too deep AST");
  const [op,...a]=n, rec=(v,k="formula",e=env)=>ast(v,k,e,depth+1);
  const len=k=>{if(a.length!==k)fail("meaning",op+" arity");};
  if(kind==="term"||kind==="proposition"){
    if(op==="unspecified"){len(0);return;}
    if(kind==="proposition"){if(op!=="proposition")fail("meaning","expected proposition");len(1);rec(a[0]);return;}
    if(op==="var"){len(1);if(!env.includes(a[0]))fail("meaning","unbound variable");return;}
    if(op==="ref"){len(1);if(!referents.has(a[0]))fail("meaning","unknown context referent");return;}
    if(op==="name"||op==="description"){len(1);if(!nonempty(a[0]))fail("meaning","empty referent");return;}
    fail("meaning","unknown term "+op);
  }
  if(op==="relation"){
    const [id,...args]=a;
    if(typeof id!=="string")fail("meaning","relation id must be string");
    if(!Object.hasOwn(relationArity,id)||args.length!==relationArity[id])fail("meaning","relation id/arity "+id);
    args.forEach((v,i)=>rec(v,i===1&&["know","desire"].includes(id)?"proposition":"term"));return;
  }
  if(unary.has(op)){len(1);rec(a[0]);return;}
  if(binary.has(op)){len(2);a.forEach(v=>rec(v));return;}
  if(op==="exists"||op==="forall"){len(2);if(!nonempty(a[0]))fail("meaning","invalid binder");rec(a[1],"formula",[...env,a[0]]);return;}
  if(op==="exactly"){len(3);if(!Number.isSafeInteger(a[0])||a[0]<0||!nonempty(a[1]))fail("meaning","invalid cardinality/binder");rec(a[2],"formula",[...env,a[1]]);return;}
  if(op==="probability"){len(2);if(!Number.isFinite(a[0])||a[0]<0||a[0]>1)fail("meaning","invalid probability");rec(a[1]);return;}
  if(op==="evidence"){len(2);if(!evidence.has(a[0]))fail("meaning","invalid evidence");rec(a[1]);return;}
  if(op==="cause_entity"){len(3);rec(a[0],"term");rec(a[1],"term");if(typeof a[2]!=="string"||!Object.hasOwn(relationArity,a[2])||relationArity[a[2]]!==1)fail("meaning","invalid causation predicate");return;}
  fail("meaning","unknown formula "+op);
}
export function validateTasks(d){
  validateSchema(d,schema.$defs.tasks);
  const ids=new Set(), meanings=new Set(), counts=new Map(), scenarios=new Set();
  for(const t of d.tasks){
    if(ids.has(t.id)||scenarios.has(t.scenario_ja)||!t.id.startsWith("dev-"+t.stratum+"-"))fail("task", "duplicate or inconsistent id/scenario");
    if(!t.scenario_ja.trim())fail("task","empty scenario");
    const m=JSON.stringify(t.meaning);
    if(meanings.has(m))fail("task","duplicate meaning");
    ids.add(t.id);scenarios.add(t.scenario_ja);meanings.add(m);
    ast(t.meaning,"formula");
    const key=t.stratum+"/"+t.difficulty;counts.set(key,(counts.get(key)??0)+1);
  }
  for(const s of STRATA)for(const d of DIFFICULTIES)if(counts.get(s+"/"+d)!==8)fail("tasks","unbalanced stratum "+s+"/"+d);
  return d.tasks;
}
export function validateManifest(m,read){
  validateSchema(m,schema);
  if(m.foundation_commit!==FOUNDATION)fail("manifest","unexpected foundation");
  if(!eq(Object.keys(m.files_sha256).sort(),[...PINNED_FILES].sort()))fail("manifest","unexpected pinned paths");
  for(const path of PINNED_FILES)if(hash(read(path))!==m.files_sha256[path])fail("manifest","digest mismatch "+path);
  if(!eq(m.languages.map(l=>l.id),LANGUAGES)||!eq(m.languages.map(l=>l.role),ROLES))fail("manifest","language identities/roles");
  return m;
}
export function loadPublic(){
  const read=p=>readFileSync(new URL("../"+p,import.meta.url));
  const raw=read("evaluation/issue8-manifest.json");
  const manifest=validateManifest(strictJson(raw.toString("utf8")),read);
  const tasks=validateTasks(strictJson(read(manifest.task_file).toString("utf8")));
  return {manifest,manifest_sha256:hash(raw),tasks};
}
export function validateRun(run,ctx){
  validateSchema(run,schema.$defs.run);
  if(run.manifest_sha256!==ctx.manifest_sha256)fail("run","manifest mismatch");
  const tasks=new Set(ctx.tasks.map(t=>t.id)), cells=new Map();
  for(const r of run.records){
    if(!tasks.has(r.task_id))fail("record","unknown task");
    const k=r.task_id+"/"+r.language;
    if(cells.has(k))fail("record","duplicate cell");
    if((r.support==="unsupported")!==(r.status==="unsupported"))fail("record","support/status contradiction");
    if(r.support==="unknown"&&r.status!=="missing")fail("record","unknown support must be missing");
    if(r.status==="answered"){ast(r.answer,"formula");}
    else if(r.answer!==null)fail("record","answer must be null");
    if((r.status==="missing"||r.status==="unsupported")&&r.elapsed_ms!==null)fail("record","elapsed on unobserved cell");
    cells.set(k,r);
  }
  for(const t of ctx.tasks)for(const l of LANGUAGES)if(!cells.has(t.id+"/"+l))fail("run","missing cell");
  return cells;
}
const ratio=(n,d)=>d===0?null:n/d;
function median(a){a=[...a].sort((x,y)=>x-y);const n=a.length;return n===0?null:n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;}
const isCorrect=(t,r)=>r.status==="answered"&&eq(r.answer,t.meaning);
function score(tasks,language,cells){
  const rows=tasks.map(t=>[t,cells.get(t.id+"/"+language)]);
  const statuses={answered:0,invalid:0,missing:0,unsupported:0};
  const support={supported:0,unsupported:0,unknown:0};
  let correct=0;const times=[];
  for(const [t,r] of rows){statuses[r.status]++;support[r.support]++;if(isCorrect(t,r))correct++;if(r.elapsed_ms!==null)times.push(r.elapsed_ms);}
  const n=rows.length;
  return {n,correct,statuses,support,operational_correct_lower:ratio(correct,n),operational_correct_upper:ratio(correct+statuses.missing,n),
    observed_accuracy:ratio(correct,statuses.answered+statuses.invalid),expressibility_lower:ratio(support.supported,n),
    expressibility_upper:ratio(support.supported+support.unknown,n),elapsed_median_ms:median(times),elapsed_n:times.length};
}
const SEED=0x53414d41, REPS=10000;
function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296;};}
function quantile(a,p){const i=(a.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return a[lo]+(a[hi]-a[lo])*(i-lo);}
function paired(tasks,other,cells){
  const pairs=tasks.map(t=>{const a=cells.get(t.id+"/samalinga"),b=cells.get(t.id+"/"+other);return {group:t.stratum+"/"+t.difficulty,a,b,d:Number(isCorrect(t,a))-Number(isCorrect(t,b))};});
  const n=pairs.length, known=pairs.filter(p=>p.a.status!=="missing"&&p.b.status!=="missing").length;
  const groups=new Map();for(const p of pairs){if(!groups.has(p.group))groups.set(p.group,[]);groups.get(p.group).push(p.d);}
  const result={target:"samalinga",other,n,complete_pairs:known,estimate:null,simultaneous_ci:null,method:"paired-stratum-difficulty-bootstrap-bonferroni",replicates:REPS,seed:SEED,group_sizes:Object.fromEntries([...groups].map(([k,v])=>[k,v.length]))};
  if(n===0||known!==n)return {...result,reason:n===0?"empty_scope":"missing_pairs"};
  const estimate=pairs.reduce((s,p)=>s+p.d,0)/n, rand=rng(SEED), values=[];
  for(let i=0;i<REPS;i++){let sum=0;for(const g of groups.values())for(let j=0;j<g.length;j++)sum+=g[Math.floor(rand()*g.length)];values.push(sum/n);}
  values.sort((a,b)=>a-b);
  return {...result,estimate,simultaneous_ci:[quantile(values,.0125),quantile(values,.9875)],reason:null};
}
export function analyzeRun(run,ctx){
  const cells=validateRun(run,ctx);
  const common=ctx.tasks.filter(t=>LANGUAGES.every(l=>cells.get(t.id+"/"+l).support==="supported"));
  const scopes={all:ctx.tasks,common};
  return {schema:"samalinga-benchmark-synthetic-report-v1",scope:"synthetic_only",comparative_superiority:"not_evaluated",
    manifest_sha256:ctx.manifest_sha256,run_id:run.run_id,results:Object.fromEntries(Object.entries(scopes).map(([k,tasks])=>[k,{
      n:tasks.length,languages:Object.fromEntries(LANGUAGES.map(l=>[l,score(tasks,l,cells)])),
      paired_primary:["lidepla","lojban"].map(l=>paired(tasks,l,cells))
    }]))};
}
export function syntheticRun(ctx,variant="complete"){
  if(!["complete","missing","empty_common"].includes(variant))fail("synthetic","unknown variant");
  const records=ctx.tasks.flatMap((t,i)=>LANGUAGES.map((l,j)=>{
    let support=(variant==="empty_common"||((i+3*j)%19===0))?"unsupported":"supported";
    let status=support==="unsupported"?"unsupported":(i+j)%17===0?"invalid":"answered";
    if(variant==="missing"&&i===1&&j===0){support="supported";status="missing";}
    if(variant==="missing"&&i===2&&j===1){support="unknown";status="missing";}
    const answer=status==="answered"?structuredClone((i+j)%7===0?["not",t.meaning]:t.meaning):null;
    return {task_id:t.id,language:l,support,status,answer,answer_version:"synthetic-v1",materials_version:"synthetic-no-materials",
      translator_refs:["synthetic-translator-a","synthetic-translator-b"],adjudicator_ref:"synthetic-adjudicator",rater_ref:"synthetic-rater",elapsed_ms:status==="answered"||status==="invalid"?(i+j)*10:null};
  }));
  return {schema:"samalinga-benchmark-run-v1",scope:"synthetic_only",run_id:"synthetic-"+variant.replaceAll("_","-"),manifest_sha256:ctx.manifest_sha256,records};
}
