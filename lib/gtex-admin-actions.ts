import { ownerEmail } from "@/server/identity";
import { saveNotificationRules,assertTemplateRuleCompatibility } from "@/server/notification-rules";
import { updateInterviewNotifications } from "@/server/interview-notifications";
import { enqueueRecruitmentStatus } from "@/server/recruitment-notifications";
import { channelReady, sendNotification } from "@/server/notifications";
import { z } from "zod";
import { AppError,rows,one,run,batch,statement,uid,now,getCatalog,getSettings,transaction,type SqlStatement } from "./gtex-db";
import { requireHR,requireSuper,assertApplication,audit,auditStatement } from "./gtex-auth";
import { type AdminActor,type Preference,type Branch,type Location,type Vacancy,type Question,PIPELINE,VACANCY_STATUSES,normalizePhone,locationIncludes,preferredWorksites,calculateScore } from "./gtex-model";
const id=z.string().min(1).max(100),nullableId=id.nullable().default(null),active=z.number().int().min(0).max(1);
const str=(limit:number)=>z.string().trim().max(limit).default("");
const name=z.string().trim().min(2).max(200);
const date=z.string().refine(v=>!Number.isNaN(new Date(v).getTime())).nullable().default(null);
const parse=<T extends z.ZodTypeAny>(schema:T,value:unknown):z.output<T>=>{const result=schema.safeParse(value);if(!result.success)throw new AppError(400,"გთხოვთ, შეამოწმოთ ფორმის სავალდებულო ველები და მნიშვნელობები.");return result.data;};
const dateISO=(d?:string|null)=>d?new Date(d).toISOString():null;
const vacancySchema=z.object({
 id:id.optional(),slug:z.string().trim().max(100).default(""),title:name,summary:str(500),introduction:str(6000),
 duties:str(10000),requirements:str(10000),skills:str(6000),benefits:str(6000),
 category:z.enum(["retail","office","logistics","technical"]),department:str(180),
 employment:z.enum(["full","part","hourly"]),schedule:z.enum(["shift","fixed","flexible"]),
 contract:z.enum(["standard","indefinite","fixed","temporary","internship","daily"]),duration:str(180),format:z.enum(["onsite","hybrid","remote"]),
 salary_min:z.number().int().min(0).max(1_000_000).nullable().default(null),salary_max:z.number().int().min(0).max(1_000_000).nullable().default(null),
 salary_public:active.default(0),openings:z.number().int().min(1).max(10000).nullable().default(null),
 status:z.enum(["draft","scheduled","active","paused","expired","archived"]),published_at:date,closes_at:date,start_date:date,end_date:date,linkedin_enabled:active.default(0),
 worksites:z.array(z.object({id:id.optional(),city_id:id,location_id:nullableId,branch_id:nullableId,brand_id:nullableId,active:active.default(1)})).max(300),
 questions:z.array(z.object({id:id.optional(),prompt:z.string().trim().min(3).max(700),type:z.enum(["yesno","text"]),desired:z.enum(["yes","no"]).default("yes"),weight:z.number().int().min(0).max(80),required:active,attention:active})).max(30),
});
async function saveVacancy(actor:AdminActor,input:unknown){
 requireHR(actor);
 const v=parse(vacancySchema,input),existing=v.id?await one<{id:string;slug:string;created_at:string}>("SELECT id,slug,created_at FROM vacancies WHERE id=?",v.id):null;
 if(v.id&&!existing)throw new AppError(404,"ვაკანსია ვერ მოიძებნა.");
 const c=await getCatalog(false),stamp=now(),vacancyId=existing?.id||uid(),slug=v.slug||existing?.slug||"job-"+vacancyId.slice(0,12);
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw new AppError(400,"ბმულის დასახელება უნდა შეიცავდეს მხოლოდ ლათინურ ასოებს, ციფრებსა და დეფისს.");
 if(await one("SELECT id FROM vacancies WHERE slug=? AND id<>?",slug,vacancyId))throw new AppError(400,"ეს ბმული უკვე გამოიყენება.");
 const pub=dateISO(v.published_at)||(v.status==="active"?stamp:null),close=dateISO(v.closes_at),start=dateISO(v.start_date),end=dateISO(v.end_date);
 if(v.status==="scheduled"&&!pub)throw new AppError(400,"დაგეგმილ ვაკანსიას მიუთითეთ გამოქვეყნების თარიღი.");
 if(pub&&close&&close<=pub||start&&end&&end<start)throw new AppError(400,"თარიღების თანმიმდევრობა არასწორია.");
 if(v.status==="active"&&close&&close<=stamp)throw new AppError(400,"აქტიური ვაკანსიის დასრულების თარიღი მომავალში უნდა იყოს.");
 if(v.salary_min!==null&&v.salary_max!==null&&v.salary_min>v.salary_max)throw new AppError(400,"ხელფასის დიაპაზონი არასწორია.");
 const duplicates=new Set<string>();
 const worksites=v.worksites.map(w=>{
  let city_id=w.city_id,location_id=w.location_id,branch_id=w.branch_id,brand_id=w.brand_id;
  const branch=branch_id?c.branches.find(b=>b.id===branch_id):null;
  if(branch_id&&!branch)throw new AppError(400,"ფილიალი ვერ მოიძებნა.");
  if(branch){city_id=branch.city_id;location_id=branch.location_id;brand_id=branch.brand_id;}
  const city=c.cities.find(x=>x.id===city_id),loc=location_id?c.locations.find(x=>x.id===location_id&&x.city_id===city_id):null,brand=brand_id?c.brands.find(b=>b.id===brand_id):null;
  if(!city||location_id&&!loc||brand_id&&!brand)throw new AppError(400,"ლოკაციის, ქალაქის ან ბრენდის კავშირი არასწორია.");
  const key=[city_id,location_id,branch_id,brand_id].join("|");if(duplicates.has(key))throw new AppError(400,"სამუშაო ლოკაცია დუბლირებულია.");duplicates.add(key);
  if(w.active&&(!city.active||loc&&!loc.active||branch&&!branch.active||brand&&!brand.active))throw new AppError(400,"გააქტიურებული სამუშაო ლოკაცია შეიცავს დახურულ ქალაქს, ფილიალს ან ბრენდს.");
  const rowId=w.id&&c.vacancies.find(x=>x.id===vacancyId)?.worksites.some(x=>x.id===w.id)?w.id:uid();
  return {id:rowId,city_id,location_id,branch_id,brand_id,active:w.active};
 });
 if(["active","scheduled"].includes(v.status)&&v.format!=="remote"&&!worksites.some(w=>w.active))throw new AppError(400,"გამოქვეყნებისთვის საჭიროა მინიმუმ ერთი აქტიური სამუშაო ლოკაცია.");
 const fields=[slug,v.title,v.summary,v.introduction,v.duties,v.requirements,v.skills,v.benefits,v.category,v.department,v.employment,v.schedule,v.contract,v.duration,v.format,v.salary_min,v.salary_max,v.salary_public,v.openings,v.status,pub,close,start,end,v.linkedin_enabled,stamp];
 const names="slug,title,summary,introduction,duties,requirements,skills,benefits,category,department,employment,schedule,contract,duration,format,salary_min,salary_max,salary_public,openings,status,published_at,closes_at,start_date,end_date,linkedin_enabled,updated_at";
 const statements:SqlStatement[]=[
  existing?statement("UPDATE vacancies SET "+names.split(",").map(n=>n+"=?").join(",")+" WHERE id=?",...fields,vacancyId):
   statement("INSERT INTO vacancies(id,created_at,"+names+") VALUES ("+Array.from({length:fields.length+2},()=>"?").join(",")+")",vacancyId,stamp,...fields),
  statement("UPDATE vacancy_locations SET active=0 WHERE vacancy_id=?",vacancyId),
  statement("UPDATE screening_questions SET active=0 WHERE vacancy_id=?",vacancyId),
 ];
 for(const w of worksites)statements.push(statement("INSERT INTO vacancy_locations(id,vacancy_id,city_id,location_id,branch_id,brand_id,active) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET city_id=excluded.city_id,location_id=excluded.location_id,branch_id=excluded.branch_id,brand_id=excluded.brand_id,active=excluded.active",w.id,vacancyId,w.city_id,w.location_id,w.branch_id,w.brand_id,w.active));
 const questionIds=new Set<string>();for(const [order,q] of v.questions.entries()){
  const qId=q.id&&c.vacancies.find(x=>x.id===vacancyId)?.questions.some(x=>x.id===q.id)?q.id:uid();
  if(questionIds.has(qId))throw new AppError(400,"კითხვა დუბლირებულია.");questionIds.add(qId);
  statements.push(statement("INSERT INTO screening_questions(id,vacancy_id,prompt,type,desired,weight,required,attention,sort_order,active) VALUES (?,?,?,?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET prompt=excluded.prompt,type=excluded.type,desired=excluded.desired,weight=excluded.weight,required=excluded.required,attention=excluded.attention,sort_order=excluded.sort_order,active=1",qId,vacancyId,q.prompt,q.type,q.desired,q.type==="yesno"?q.weight:0,q.required,q.type==="yesno"?q.attention:0,order));
 }
 statements.push(auditStatement(actor,existing?"update":"create","vacancy",vacancyId,v.status));
 await batch(statements);return {id:vacancyId,slug};
}
async function vacancyStatus(actor:AdminActor,input:unknown){
 requireHR(actor);const d=parse(z.object({id,status:z.enum(["active","paused","archived","draft","expired"])}),input);
 const c=await getCatalog(false),v=c.vacancies.find(x=>x.id===d.id);if(!v)throw new AppError(404,"ვაკანსია ვერ მოიძებნა.");
 if(d.status==="active"){
  if(v.closes_at&&v.closes_at<=now())throw new AppError(400,"განაახლეთ განაცხადის ბოლო ვადა.");
  if(v.format!=="remote"&&!v.worksites.some(w=>w.active&&c.cities.some(x=>x.id===w.city_id&&x.active)&&(!w.location_id||c.locations.some(x=>x.id===w.location_id&&x.active))&&(!w.branch_id||c.branches.some(x=>x.id===w.branch_id&&x.active))&&(!w.brand_id||c.brands.some(x=>x.id===w.brand_id&&x.active))))throw new AppError(400,"დაამატეთ აქტიური სამუშაო ლოკაცია.");
 }
 await batch([statement("UPDATE vacancies SET status=?,published_at=CASE WHEN ?='active' AND (published_at IS NULL OR published_at>?) THEN ? ELSE published_at END,updated_at=? WHERE id=?",d.status,d.status,now(),now(),now(),d.id),auditStatement(actor,"status","vacancy",d.id,v.status+" → "+d.status)]);return {};
}
async function directorySave(actor:AdminActor,input:unknown){
 requireHR(actor);
 const d=parse(z.object({kind:z.enum(["city","location","brand","branch"]),id:id.optional(),name,active:active.default(1),sort_order:z.number().int().min(0).max(9999).default(0),city_id:id.optional(),location_id:id.optional(),brand_id:nullableId,parent_id:nullableId,type:z.enum(["district","mall","street","address","landmark","other"]).default("landmark"),aliases:str(500),address:str(500),map_url:str(500)}),input);
 const c=await getCatalog(false),rowId=d.id||uid(),normal=d.name.toLocaleLowerCase(),same=(a:string)=>a.trim().toLocaleLowerCase()===normal;
 const list=d.kind==="city"?c.cities:d.kind==="location"?c.locations:d.kind==="brand"?c.brands:c.branches;
 if(d.id&&!list.some(x=>x.id===d.id))throw new AppError(404,"ჩანაწერი ვერ მოიძებნა.");
 let sql:SqlStatement[];
 if(d.kind==="city"){
  if(c.cities.some(x=>x.id!==rowId&&same(x.name)))throw new AppError(400,"ქალაქი უკვე არსებობს.");
  sql=[statement("INSERT INTO cities(id,name,sort_order,active) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,sort_order=excluded.sort_order,active=excluded.active",rowId,d.name,d.sort_order,d.active)];
 }else if(d.kind==="brand"){
  if(c.brands.some(x=>x.id!==rowId&&same(x.name)))throw new AppError(400,"ბრენდი უკვე არსებობს.");
  sql=[statement("INSERT INTO brands(id,name,active) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,active=excluded.active",rowId,d.name,d.active)];
 }else if(d.kind==="location"){
  if(!d.city_id||!c.cities.some(x=>x.id===d.city_id))throw new AppError(400,"აირჩიეთ ქალაქი.");
  const old=c.locations.find(x=>x.id===rowId);
  if(old&&old.city_id!==d.city_id)throw new AppError(400,"არსებული ლოკაციის ქალაქის შეცვლის ნაცვლად შექმენით ახალი ლოკაცია.");
  if(d.parent_id&&(!c.locations.some(x=>x.id===d.parent_id&&x.city_id===d.city_id)||locationIncludes(c.locations,rowId,d.parent_id)))throw new AppError(400,"ზემდგომი ლოკაცია არასწორია.");
  if(c.locations.some(x=>x.id!==rowId&&x.city_id===d.city_id&&same(x.name)))throw new AppError(400,"ეს ლოკაცია ქალაქში უკვე არსებობს.");
  sql=[statement("INSERT INTO locations(id,city_id,parent_id,name,type,aliases,sort_order,active) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET parent_id=excluded.parent_id,name=excluded.name,type=excluded.type,aliases=excluded.aliases,sort_order=excluded.sort_order,active=excluded.active",rowId,d.city_id,d.parent_id,d.name,d.type,d.aliases,d.sort_order,d.active)];
 }else{
  const loc=c.locations.find(x=>x.id===d.location_id&&x.city_id===d.city_id);
  if(!loc||d.brand_id&&!c.brands.some(x=>x.id===d.brand_id))throw new AppError(400,"აირჩიეთ სწორი ქალაქი, ლოკაცია და ბრენდი.");
  if(d.map_url&&(!d.map_url.startsWith("https://")||!URL.canParse(d.map_url)))throw new AppError(400,"რუკის ბმული უნდა იყოს HTTPS მისამართი.");
  if(c.branches.some(x=>x.id!==rowId&&x.location_id===loc.id&&x.brand_id===d.brand_id&&same(x.name)))throw new AppError(400,"ფილიალი უკვე არსებობს.");
  sql=[statement("INSERT INTO branches(id,city_id,location_id,brand_id,name,address,map_url,active) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET city_id=excluded.city_id,location_id=excluded.location_id,brand_id=excluded.brand_id,name=excluded.name,address=excluded.address,map_url=excluded.map_url,active=excluded.active",rowId,loc.city_id,loc.id,d.brand_id,d.name,d.address,d.map_url,d.active),
   statement("UPDATE vacancy_locations SET city_id=?,location_id=?,brand_id=? WHERE branch_id=?",loc.city_id,loc.id,d.brand_id,rowId)];
 }
 await batch([...sql,auditStatement(actor,d.id?"update":"create",d.kind,rowId,d.active?"active":"inactive")]);return {id:rowId};
}
const terminalStatuses=new Set(["hired","rejected","withdrawn"]);
function changeStatusInTransaction(actor:AdminActor,id:string,previous:string,status:string,reason="",notifyExternal=true){
 if(previous===status)return;
 if(terminalStatuses.has(previous)&&!(previous==="rejected"&&status==="review"&&actor.role==="super"&&reason.trim().length>=3))throw new AppError(409,"დასრულებული განაცხადის სტატუსი ვერ შეიცვლება.");
 const stamp=now(),eventId=uid();
 run("UPDATE applications SET status=?,updated_at=? WHERE id=?",status,stamp,id);
 run("INSERT INTO application_status_history(id,application_id,from_status,to_status,actor,created_at) VALUES (?,?,?,?,?,?)",eventId,id,previous,status,actor.name,stamp);
 if(terminalStatuses.has(status)){run("UPDATE interviews SET status='cancelled' WHERE application_id=? AND status='planned'",id);run("UPDATE interview_reminders SET status='cancelled' WHERE interview_id IN (SELECT id FROM interviews WHERE application_id=?) AND status='queued'",id);}
 auditStatement(actor,"status","application",id,previous+" → "+status+(reason?" · "+reason:""))();
 enqueueRecruitmentStatus(id,eventId,previous,status,notifyExternal);
}
async function setStatus(actor:AdminActor,ids:string[],status:string,reason="",notifyExternal=true){
 if(!Object.hasOwn(PIPELINE,status))throw new AppError(400,"არასწორი სტატუსი.");
 const items=await Promise.all([...new Set(ids)].map(i=>assertApplication(actor,i)));
 transaction(()=>{
  for(const a of items){
   const current=one<{status:string}>("SELECT status FROM applications WHERE id=?",a.id);
   if(!current)throw new AppError(404,"განაცხადი ვერ მოიძებნა.");
   if(current.status!==a.status)throw new AppError(409,"განაცხადის სტატუსი შეიცვალა. განაახლეთ გვერდი.");
   changeStatusInTransaction(actor,a.id,current.status,status,reason,notifyExternal);
  }
 });
}
async function assignBranch(actor:AdminActor,input:unknown){
 requireHR(actor);const d=parse(z.object({id,branch_id:nullableId}),input),app=await assertApplication(actor,d.id),c=await getCatalog(false),v=c.vacancies.find(x=>x.id===app.vacancy_id);
 if(d.branch_id){
  const branch=c.branches.find(x=>x.id===d.branch_id&&x.active),prefs=await rows<Preference>("SELECT * FROM application_location_preferences WHERE application_id=?",d.id);
  if(!branch||!v||!v.worksites.some(w=>w.branch_id===branch.id&&w.active)||!prefs.some(p=>preferredWorksites(c,v,p).some(w=>w.branch_id===branch.id&&w.active)))throw new AppError(400,"ფილიალი უნდა შეესაბამებოდეს კანდიდატის სასურველ ლოკაციასა და ვაკანსიას.");
 }
 await batch([statement("UPDATE applications SET assigned_branch_id=?,updated_at=? WHERE id=?",d.branch_id,now(),d.id),statement("INSERT INTO application_assignment_history(id,application_id,from_branch,to_branch,actor,created_at) VALUES (?,?,?,?,?,?)",uid(),d.id,app.assigned_branch_id,d.branch_id,actor.name,now()),auditStatement(actor,"assign","application",d.id)]);return {};
}
async function saveSettings(actor:AdminActor,input:unknown){
 requireHR(actor);const d=parse(z.object({company_name:name,recruitment_email:z.string().email().max(200),privacy_email:z.string().email().max(200),whatsapp_number:str(30),sender_name:name,signature:str(500),retention_days:z.number().int().min(30).max(3650),retention_auto:active}),input);
 const previous=await getSettings(),phone=d.whatsapp_number?normalizePhone(d.whatsapp_number):"";
 if(d.whatsapp_number&&!phone)throw new AppError(400,"WhatsApp-ის ნომერი არასწორია.");
 if(actor.role!=="super"&&(String(d.retention_days)!==previous.retention_days||String(d.retention_auto)!==previous.retention_auto))throw new AppError(403,"შენახვის ვადას მხოლოდ სუპერ ადმინისტრატორი ცვლის.");
 const changedPrivacy=String(d.retention_days)!==previous.retention_days||d.privacy_email!==previous.privacy_email||d.company_name!==previous.company_name;
 const settings={...d,whatsapp_number:phone||"",...(changedPrivacy?{privacy_version:now().slice(0,10)+"-"+uid().slice(0,6)}:{})};
 await batch([...Object.entries(settings).map(([k,v])=>statement("INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",k,String(v))),auditStatement(actor,"update","settings")]);return {};
}
async function saveAdmin(actor:AdminActor,input:unknown){
 requireSuper(actor);const d=parse(z.object({email:z.string().trim().email().max(200),name:str(200),role:z.enum(["super","recruiter","branch"]),active:active,branch_ids:z.array(id).max(300)}),input);
 const email=d.email.toLowerCase();if(email===ownerEmail())throw new AppError(400,"საიტის მფლობელის წვდომა არ იცვლება.");
 const existing=await one<{id:string}>("SELECT id FROM admin_users WHERE email=?",email),adminId=existing?.id||uid();
 if(adminId===actor.id&&!d.active)throw new AppError(400,"საკუთარ წვდომას ვერ გააუქმებთ.");
 const c=await getCatalog(false),branches=[...new Set(d.branch_ids)];
 if(d.role==="branch"&&(!branches.length||branches.some(i=>!c.branches.some(b=>b.id===i))))throw new AppError(400,"მიუთითეთ ფილიალის მენეჯერის დასაშვები ფილიალები.");
 await batch([statement("INSERT INTO admin_users(id,email,name,role,active,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,role=excluded.role,active=excluded.active",adminId,email,d.name,d.role,d.active,now()),statement("DELETE FROM admin_permissions WHERE admin_id=?",adminId),...(d.role==="branch"?branches.map(b=>statement("INSERT INTO admin_permissions(id,admin_id,branch_id) VALUES (?,?,?)",uid(),adminId,b)):[]),auditStatement(actor,"update","admin",adminId,d.role)]);return {};
}
async function logCommunication(actor:AdminActor,applicationId:string,channel:string,status:string,templateId:string|null,providerReference=""){
 await assertApplication(actor,applicationId);
 transaction(()=>{
  const app=one<{status:string}>("SELECT status FROM applications WHERE id=?",applicationId);
  if(!app)throw new AppError(404,"განაცხადი ვერ მოიძებნა.");
  run("INSERT INTO communications(id,application_id,channel,status,template_id,provider_reference,actor,sent_at) VALUES (?,?,?,?,?,?,?,?)",uid(),applicationId,channel,status,templateId,providerReference.slice(0,150),actor.name,now());
  auditStatement(actor,status,"communication",applicationId,channel)();
  // Generic communication does not change the recruitment status.
 });
}
async function deleteApplication(actor:AdminActor,idValue:string){
 const a=await assertApplication(actor,idValue);
 await batch([statement("DELETE FROM applications WHERE id=?",idValue),statement("DELETE FROM candidates WHERE id=? AND NOT EXISTS(SELECT 1 FROM applications WHERE candidate_id=?)",a.candidate_id,a.candidate_id),auditStatement(actor,"delete","application",idValue)]);
}
export async function runRetention(actor:AdminActor,automatic=false){
 requireSuper(actor);const s=await getSettings();
 if(automatic&&s.retention_auto!=="1")return {deleted:0};
 const days=Math.max(30,Math.min(3650,Number(s.retention_days)||365)),cutoff=new Date(Date.now()-days*86400_000).toISOString();
 const local=process.argv.includes("--dev") && ["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1") && !process.env.PUBLIC_ORIGIN && !process.env.TRUSTED_PROXY_IPS;
 const due=await rows<{id:string}>("SELECT id FROM applications WHERE applied_at<?"+(local?"":" AND is_test=0")+" ORDER BY applied_at LIMIT 50",cutoff);
 let deleted=0;for(const a of due){await deleteApplication(actor,a.id);deleted++;}
 await run("DELETE FROM rate_limits WHERE window_start<?",Math.floor(Date.now()/3_600_000)-24);
 return {deleted};
}
export async function adminAction(actor:AdminActor,action:string,input:unknown):Promise<unknown>{
 if(action==="vacancy.save")return saveVacancy(actor,input);
 if(action==="vacancy.status")return vacancyStatus(actor,input);
 if(action==="directory.save")return directorySave(actor,input);
 if(action==="application.status"){
  const d=parse(z.object({ids:z.array(id).min(1).max(50),status:z.string().max(40),reason:str(500),notify_external:z.boolean().default(true)}),input);await setStatus(actor,d.ids,d.status,d.reason,d.notify_external);return {};
 }
 if(action==="application.assign")return assignBranch(actor,input);
 if(action==="application.recruiter"){
  requireHR(actor);const d=parse(z.object({id,recruiter_id:nullableId}),input);await assertApplication(actor,d.id);
  transaction(()=>{if(d.recruiter_id&&!one("SELECT id FROM admin_users WHERE id=? AND active=1 AND role IN ('super','recruiter')",d.recruiter_id))throw new AppError(400,"აირჩიეთ აქტიური რეკრუტერი.");run("UPDATE applications SET recruiter_id=?,updated_at=? WHERE id=?",d.recruiter_id,now(),d.id);auditStatement(actor,"assign","recruiter",d.id,d.recruiter_id||"unassigned")();});return {};
 }
 if(action==="application.rescore"){
  requireHR(actor);const d=parse(z.object({id}),input),a=await assertApplication(actor,d.id);
  const [questions,saved,application,prefs,cv]=await Promise.all([
   rows<Question>("SELECT * FROM screening_questions WHERE vacancy_id=? AND active=1 ORDER BY sort_order",a.vacancy_id),
   rows<{question_id:string;answer:string}>("SELECT question_id,answer FROM application_answers WHERE application_id=?",a.id),
   one<{format:string}>("SELECT format FROM vacancies WHERE id=?",a.vacancy_id),
   one<{count:number}>("SELECT count(*) count FROM application_location_preferences WHERE application_id=?",a.id),
   one<{id:string}>("SELECT id FROM candidate_files WHERE application_id=?",a.id),
  ]);
  const calculation=calculateScore(questions,Object.fromEntries(saved.map(x=>[x.question_id,x.answer])),application?.format==="remote"||!!prefs?.count,!!cv);
  const breakdown={screening:calculation.screening,location:calculation.location,cv:calculation.cv,earned:calculation.earned,total:calculation.total,flags:calculation.flags};
  await batch([statement("UPDATE applications SET score=?,score_json=?,updated_at=? WHERE id=?",calculation.score,JSON.stringify(breakdown),now(),a.id),...calculation.answers.map(q=>statement("UPDATE application_answers SET awarded=?,flag=? WHERE application_id=? AND question_id=?",q.awarded,q.flag,a.id,q.question_id)),auditStatement(actor,"rescore","application",a.id)]);return {};
 }
 if(action==="application.note"){
  const d=parse(z.object({id,note:z.string().trim().min(1).max(4000)}),input);await assertApplication(actor,d.id);
  await batch([statement("INSERT INTO candidate_notes(id,application_id,author_id,author_name,note,created_at) VALUES (?,?,?,?,?,?)",uid(),d.id,actor.id,actor.name,d.note,now()),auditStatement(actor,"note","application",d.id)]);return {};
 }
 if(action==="application.rating"){
  const d=parse(z.object({id,favorite:active,rating:z.number().int().min(0).max(5)}),input);await assertApplication(actor,d.id);
  await batch([statement("UPDATE applications SET favorite=?,rating=?,updated_at=? WHERE id=?",d.favorite,d.rating,now(),d.id),auditStatement(actor,"rate","application",d.id)]);return {};
 }
 if(action==="application.correct"){
  requireHR(actor);const d=parse(z.object({id,full_name:name,phone:str(30),email:z.union([z.literal(""),z.string().email().max(200)])}),input),a=await assertApplication(actor,d.id),phone=normalizePhone(d.phone);
  if(!phone)throw new AppError(400,"ტელეფონის ნომერი არასწორია.");
  const duplicate=await one("SELECT id FROM candidates WHERE phone=? AND id<>?",phone,a.candidate_id);if(duplicate)throw new AppError(400,"ნომერი უკვე სხვა კანდიდატს უკავშირდება; ცვლილება დაზუსტებას საჭიროებს.");
  await batch([statement("UPDATE applications SET full_name=?,phone=?,email=?,updated_at=? WHERE id=?",d.full_name,phone,d.email,now(),d.id),statement("UPDATE candidates SET full_name=?,phone=?,email=? WHERE id=?",d.full_name,phone,d.email,a.candidate_id),auditStatement(actor,"correct","application",d.id)]);return {};
 }
 if(action==="interview.save"){
  const d=parse(z.object({id,interview_id:id.optional(),date_time:z.string().refine(v=>!Number.isNaN(new Date(v).getTime())),location:name,interviewer:str(200),feedback:str(3000),status:z.enum(["planned","completed","cancelled","no_show"])}),input),app=await assertApplication(actor,d.id);
  const interviewId=d.interview_id||uid(),dateValue=new Date(d.date_time).toISOString();
  transaction(()=>{
   const current=one<{status:string}>("SELECT status FROM applications WHERE id=?",d.id);
   if(!current||current.status!==app.status)throw new AppError(409,"განაცხადი შეიცვალა. განაახლეთ გვერდი.");
   const previous=d.interview_id?one<{date_time:string;location:string;status:string}>("SELECT date_time,location,status FROM interviews WHERE id=? AND application_id=?",d.interview_id,d.id):null;
   if(d.interview_id&&!previous)throw new AppError(404,"ინტერვიუ ვერ მოიძებნა.");
   if(d.status==="planned"){
    if(terminalStatuses.has(current.status))throw new AppError(409,"დასრულებულ განაცხადზე ინტერვიუ ვერ დაიგეგმება.");
    if(new Date(dateValue).getTime()<=Date.now())throw new AppError(400,"აირჩიეთ მომავალი თარიღი.");
    const from=new Date(new Date(dateValue).getTime()-30*60_000).toISOString(),to=new Date(new Date(dateValue).getTime()+30*60_000).toISOString();
    if(one("SELECT id FROM interviews WHERE id<>? AND status='planned' AND date_time>? AND date_time<? AND (application_id=? OR (?<>'' AND lower(trim(interviewer))=lower(trim(?)))) LIMIT 1",interviewId,from,to,d.id,d.interviewer,d.interviewer))throw new AppError(409,"ინტერვიუს დრო ემთხვევა სხვა დაგეგმილ ინტერვიუს.");
   }
   run("INSERT INTO interviews(id,application_id,date_time,location,interviewer,status,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET date_time=excluded.date_time,location=excluded.location,interviewer=excluded.interviewer,status=excluded.status",interviewId,d.id,dateValue,d.location,d.interviewer,d.status,now());
   run("UPDATE interviews SET feedback=? WHERE id=?",d.feedback,interviewId);
   if(previous&&(previous.date_time!==dateValue||previous.location!==d.location||previous.status!==d.status))run("UPDATE interviews SET candidate_response='',response_at=NULL WHERE id=?",interviewId);
   auditStatement(actor,"update","interview",interviewId)();
   if(d.status==="planned")changeStatusInTransaction(actor,d.id,current.status,"interview");
   updateInterviewNotifications({id:interviewId,application_id:d.id,date_time:dateValue,status:d.status},previous,d.location,d.status==="planned"&&current.status!=="interview");
  });return {};
 }
 if(action==="notification.rules.save")return saveNotificationRules(actor,input);
 if(action==="template.save"){
  requireHR(actor);const d=parse(z.object({id:id.optional(),channel:z.enum(["email","whatsapp","sms"]),name,subject:str(200),body:z.string().trim().min(1).max(5000),active:active}),input),tId=d.id||uid();
  if(d.channel==="sms"&&d.body.length>500)throw new AppError(400,"SMS შაბლონი უნდა შეიცავდეს მაქსიმუმ 500 სიმბოლოს.");
  if(d.id&&!await one("SELECT id FROM message_templates WHERE id=?",d.id))throw new AppError(404,"შაბლონი ვერ მოიძებნა.");
  if(d.id)assertTemplateRuleCompatibility(d.id,d);
  await batch([statement("INSERT INTO message_templates(id,channel,name,subject,body,active) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET channel=excluded.channel,name=excluded.name,subject=excluded.subject,body=excluded.body,active=excluded.active",tId,d.channel,d.name,d.channel==="email"?d.subject:"",d.body,d.active),auditStatement(actor,"update","template",tId)]);return {};
 }
 if(action==="communication.confirm"){
  const d=parse(z.object({id,channel:z.enum(["email","whatsapp"]),template_id:nullableId,confirmed:z.literal(true)}),input),a=await assertApplication(actor,d.id);
  if(d.channel==="email"&&!a.email)throw new AppError(400,"კანდიდატს ელფოსტა არ აქვს.");
  await logCommunication(actor,d.id,d.channel,"sent",d.template_id,"manual-confirmed");return {};
 }
 if(action==="communication.bulk_confirm"){
  const d=parse(z.object({ids:z.array(id).min(1).max(50),channel:z.enum(["email","whatsapp"]),template_id:nullableId,confirmed:z.literal(true)}),input);
  const apps=await Promise.all([...new Set(d.ids)].map(i=>assertApplication(actor,i))),stamp=now(),statements:SqlStatement[]=[];
  if(d.channel==="email"&&apps.some(a=>!a.email))throw new AppError(400,"ზოგ კანდიდატს ელფოსტა არ აქვს.");
  for(const a of apps){
   statements.push(statement("INSERT INTO communications(id,application_id,channel,status,template_id,provider_reference,actor,sent_at) VALUES (?,?,?,'sent',?,'manual-confirmed',?,?)",uid(),a.id,d.channel,d.template_id,actor.name,stamp),auditStatement(actor,"sent","communication",a.id,d.channel));
   // Generic bulk communication does not change the recruitment status.
  }
  await batch(statements);return {count:apps.length};
 }
 if(action==="communication.sms"){
  const d=parse(z.object({id,template_id:id,body:z.string().trim().min(1).max(500),confirmed:z.literal(true)}),input),a=await assertApplication(actor,d.id);
  if(!one("SELECT id FROM message_templates WHERE id=? AND channel='sms' AND active=1",d.template_id))throw new AppError(400,"აირჩიეთ აქტიური SMS შაბლონი.");
  const phone=normalizePhone(a.phone);
  if(!phone||!/^\+9955\d{8}$/.test(phone))throw new AppError(400,"კანდიდატის მობილური ნომერი არასწორია.");
  if(!channelReady("sms"))throw new AppError(503,"SMS სერვისი ჯერ არ არის კონფიგურირებული.");
  let providerId="";
  try{providerId=await sendNotification("sms",phone,"",d.body);}
  catch{await logCommunication(actor,d.id,"sms","failed",d.template_id);throw new AppError(502,"SMS ვერ გაიგზავნა. შეამოწმეთ პროვაიდერი.");}
  await logCommunication(actor,d.id,"sms","sent",d.template_id,providerId);return {};
 }
 if(action==="communication.email"){
  const d=parse(z.object({id,template_id:nullableId,subject:z.string().trim().min(1).max(200),body:z.string().trim().min(1).max(5000),confirmed:z.literal(true)}),input),a=await assertApplication(actor,d.id);
  if(!a.email)throw new AppError(400,"კანდიდატს ელფოსტა არ აქვს.");
  if(!channelReady("email"))throw new AppError(503,"ელფოსტის პროვაიდერი ჯერ არ არის კონფიგურირებული.");
  let providerId="";
  try{providerId=await sendNotification("email",a.email.trim(),d.subject,d.body);}
  catch{await logCommunication(actor,d.id,"email","failed",d.template_id);throw new AppError(502,"ელფოსტა ვერ გაიგზავნა. შეამოწმეთ პროვაიდერი.");}
  await logCommunication(actor,d.id,"email","sent",d.template_id,providerId);return {};
 }
 if(action==="settings.save")return saveSettings(actor,input);
 if(action==="admin.save")return saveAdmin(actor,input);
 if(action==="application.delete"){
  requireSuper(actor);const d=parse(z.object({id,confirmed:z.literal(true)}),input);await deleteApplication(actor,d.id);return {};
 }
 if(action==="retention.delete"){
  requireSuper(actor);parse(z.object({confirmation:z.literal("DELETE")}),input);return runRetention(actor);
 }
 throw new AppError(400,"მოქმედება უცნობია.");
}
