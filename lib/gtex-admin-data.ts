import { ownerEmail } from "@/server/identity";
import { notificationRules } from "@/server/notification-rules";
import { recruitmentNotificationsEnabled } from "@/server/recruitment-notifications";
import { channelReady } from "@/server/notifications";
import { rows,one,getCatalog,getSettings,AppError,now } from "./gtex-db";
import { scope,assertApplication,audit,requireSuper } from "./gtex-auth";
import { type AdminActor,type Application,type Catalog,type Template,type Preference,prettyPreference,label,PIPELINE,SOURCES,csvEscape } from "./gtex-model";

type RawApplication=Omit<Application,"preferences">&{preferences_json:string};
const localTesting=()=>process.argv.includes("--dev") && ["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1") && !process.env.PUBLIC_ORIGIN && !process.env.TRUSTED_PROXY_IPS;
const appColumns="a.id,a.reference,a.is_test,a.recruiter_id,a.candidate_id,a.vacancy_id,v.title AS vacancy_title,a.full_name,a.phone,a.email,a.status,a.score,a.score_json,a.source,a.comment,a.linkedin,a.assigned_branch_id,a.favorite,a.rating,a.consent_version,a.applied_at,a.updated_at, CASE WHEN EXISTS(SELECT 1 FROM candidate_files f WHERE f.application_id=a.id) THEN 1 ELSE 0 END AS has_cv, (SELECT MAX(sent_at) FROM communications c WHERE c.application_id=a.id AND c.status='sent') AS last_contact, (SELECT answer FROM application_answers aa WHERE aa.application_id=a.id AND aa.prompt LIKE '%გამოცდილება%' LIMIT 1) AS experience, (SELECT json_group_array(json_object('city_id',p.city_id,'location_id',p.location_id,'preferred_branch_id',p.preferred_branch_id,'city_name',p.city_name,'location_name',p.location_name,'branch_name',p.branch_name)) FROM application_location_preferences p WHERE p.application_id=a.id) AS preferences_json";
function shapeApp(a:RawApplication):Application{const {preferences_json,...app}=a;let preferences:Preference[]=[];try{preferences=JSON.parse(preferences_json||"[]")}catch{}return {...app,preferences};}
function buildWhere(actor:AdminActor,params:URLSearchParams,exportAll=false){
 const s=scope(actor),parts=[s.sql],args:unknown[]=[...s.args];const get=(k:string)=>params.get(k)?.trim()||"";
 if(exportAll||!localTesting()){parts.push("a.is_test=0");if(get("test")==="yes")parts.push("1=0");}
 else if(get("test")==="yes")parts.push("a.is_test=1");
 else if(get("test")==="no")parts.push("a.is_test=0");
 const recruiter=get("recruiter");if(recruiter&&actor.role!=="branch"){if(recruiter==="unassigned")parts.push("a.recruiter_id IS NULL");else{parts.push("a.recruiter_id=?");args.push(recruiter);}}
 const keyword=get("q");if(keyword){parts.push("(a.full_name LIKE ? OR a.phone LIKE ? OR a.reference LIKE ?)");args.push("%"+keyword.slice(0,100)+"%","%"+keyword.slice(0,100)+"%","%"+keyword.slice(0,100)+"%");}
 for(const [key,col] of [["vacancy","vacancy_id"],["status","status"],["assigned","assigned_branch_id"]] as const){
  const v=get(key);if(v){if(key==="assigned"&&v==="unassigned"){parts.push("a.assigned_branch_id IS NULL");}else{parts.push("a."+col+"=?");args.push(v);}}
 }
 for(const [key,col] of [["city","city_id"],["location","location_id"],["preferred_branch","preferred_branch_id"]] as const){const v=get(key);if(v){parts.push("EXISTS(SELECT 1 FROM application_location_preferences p WHERE p.application_id=a.id AND p."+col+"=?)");args.push(v);}}
 const brand=get("brand");if(brand){parts.push("(EXISTS(SELECT 1 FROM branches b WHERE b.id=a.assigned_branch_id AND b.brand_id=?) OR EXISTS(SELECT 1 FROM application_location_preferences p JOIN branches b ON b.id=p.preferred_branch_id WHERE p.application_id=a.id AND b.brand_id=?))");args.push(brand,brand);}
 const min=get("min_score"),max=get("max_score");if(min&&Number.isFinite(+min)){parts.push("a.score>=?");args.push(Math.max(0,Math.min(100,+min)));}if(max&&Number.isFinite(+max)){parts.push("a.score<=?");args.push(Math.max(0,Math.min(100,+max)));}
 const cv=get("cv");if(cv==="yes"||cv==="no")parts.push((cv==="no"?"NOT ":"")+"EXISTS(SELECT 1 FROM candidate_files f WHERE f.application_id=a.id)");
 const contact=get("contact");if(contact==="yes"||contact==="no")parts.push((contact==="no"?"NOT ":"")+"EXISTS(SELECT 1 FROM communications c WHERE c.application_id=a.id AND c.status='sent')");
 const experience=get("experience");if(["yes","no"].includes(experience)){parts.push("EXISTS(SELECT 1 FROM application_answers aa WHERE aa.application_id=a.id AND aa.prompt LIKE '%გამოცდილება%' AND aa.answer=?)");args.push(experience);}
 const from=get("from"),to=get("to");if(/^\d{4}-\d{2}-\d{2}$/.test(from)){parts.push("a.applied_at>=?");args.push(new Date(from+"T00:00:00+04:00").toISOString());}if(/^\d{4}-\d{2}-\d{2}$/.test(to)){parts.push("a.applied_at<=?");args.push(new Date(to+"T23:59:59+04:00").toISOString());}
 if(get("favorite")==="1")parts.push("a.favorite=1");return {sql:parts.join(" AND "),args};
}
export async function listApplications(actor:AdminActor,params:URLSearchParams,exportAll=false){
 const w=buildWhere(actor,params,exportAll),offset=exportAll?0:Math.max(0,Math.min(10000,Math.floor(Number(params.get("offset"))||0))),limit=exportAll?5000:100;
 const order=params.get("sort")==="score"?"a.score DESC,a.applied_at DESC":"a.applied_at DESC";
 const [list,count]=await Promise.all([
  rows<RawApplication>("SELECT "+appColumns+" FROM applications a JOIN vacancies v ON v.id=a.vacancy_id WHERE "+w.sql+" ORDER BY "+order+" LIMIT ? OFFSET ?",...w.args,limit,offset),
  one<{count:number}>("SELECT COUNT(*) AS count FROM applications a WHERE "+w.sql,...w.args)
 ]);
 return {items:list.map(shapeApp),total:count?.count||0,offset,limit};
}
export async function visibleCatalog(actor:AdminActor):Promise<Catalog>{
 const c=await getCatalog(false);if(actor.role!=="branch")return c;
 const branches=c.branches.filter(b=>actor.branchIds.includes(b.id)),ids=new Set(branches.map(b=>b.id));
 return {...c,branches,vacancies:c.vacancies.filter(v=>v.worksites.some(w=>w.branch_id&&ids.has(w.branch_id))).map(v=>({...v,worksites:v.worksites.filter(w=>w.branch_id&&ids.has(w.branch_id))}))};
}
export async function reports(actor:AdminActor,params=new URLSearchParams()){
 const scoped=scope(actor),conditions=["("+scoped.sql+")","a.is_test=0"],args:unknown[]=[...scoped.args];
 for(const key of ["from","to"] as const){const value=params.get(key);if(!value)continue;if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(+new Date(value+"T00:00:00+04:00")))throw new AppError(400,"არასწორი თარიღი.");const date=new Date(value+"T00:00:00+04:00");conditions.push(key==="from"?"a.applied_at>=?":"a.applied_at<?");args.push(new Date(+date+(key==="to"?86400_000:0)).toISOString());}
 if(params.get("from")&&params.get("to")&&params.get("from")!>params.get("to")!)throw new AppError(400,"არასწორი თარიღის დიაპაზონი.");
 const s={sql:conditions.join(" AND "),args},today=new Date(new Date(Date.now()+4*3600_000).toISOString().slice(0,10)+"T00:00:00+04:00").toISOString();
 const week=new Date(Date.now()-7*86400_000).toISOString(),month=new Date(Date.now()-30*86400_000).toISOString();
 const [summary,pipeline,city,locations,branches,brands,sources,vacancies,interview,firstContact,fill]=await Promise.all([
  one<Record<string,number>>("SELECT COUNT(*) total, COALESCE(SUM(CASE WHEN a.applied_at>=? THEN 1 ELSE 0 END),0) today,COALESCE(SUM(CASE WHEN a.applied_at>=? THEN 1 ELSE 0 END),0) week,COALESCE(SUM(CASE WHEN a.applied_at>=? THEN 1 ELSE 0 END),0) month,COALESCE(SUM(a.status='shortlist'),0) shortlist,COALESCE(SUM(a.assigned_branch_id IS NULL),0) unassigned FROM applications a WHERE "+s.sql,today,week,month,...s.args),
  rows<{name:string;count:number}>("SELECT a.status name,COUNT(*) count FROM applications a WHERE "+s.sql+" GROUP BY a.status",...s.args),
  rows<{name:string;count:number}>("SELECT p.city_name name,COUNT(DISTINCT a.id) count FROM applications a JOIN application_location_preferences p ON p.application_id=a.id WHERE "+s.sql+" GROUP BY p.city_name ORDER BY count DESC",...s.args),
  rows<{name:string;count:number}>("SELECT p.city_name||' · '||COALESCE(NULLIF(p.location_name,''),'ყველა ლოკაცია') name,COUNT(DISTINCT a.id) count FROM applications a JOIN application_location_preferences p ON p.application_id=a.id WHERE "+s.sql+" GROUP BY 1 ORDER BY count DESC",...s.args),
  rows<{name:string;count:number}>("SELECT COALESCE(b.name,'გაუნაწილებელი') name,COUNT(*) count FROM applications a LEFT JOIN branches b ON b.id=a.assigned_branch_id WHERE "+s.sql+" GROUP BY 1 ORDER BY count DESC",...s.args),
  rows<{name:string;count:number}>("SELECT COALESCE(br.name,'გაუნაწილებელი') name,COUNT(*) count FROM applications a LEFT JOIN branches b ON b.id=a.assigned_branch_id LEFT JOIN brands br ON br.id=b.brand_id WHERE "+s.sql+" GROUP BY 1 ORDER BY count DESC",...s.args),
  rows<{name:string;count:number}>("SELECT a.source name,COUNT(*) count FROM applications a WHERE "+s.sql+" GROUP BY a.source ORDER BY count DESC",...s.args),
  rows<{name:string;count:number}>("SELECT v.title name,COUNT(*) count FROM applications a JOIN vacancies v ON v.id=a.vacancy_id WHERE "+s.sql+" GROUP BY v.id ORDER BY count DESC",...s.args),
  one<{planned:number;invited:number;interviewed:number}>("SELECT COALESCE(SUM(EXISTS(SELECT 1 FROM interviews i WHERE i.application_id=a.id AND i.status='planned' AND i.date_time>=?)),0) planned,COALESCE(SUM(EXISTS(SELECT 1 FROM application_status_history h WHERE h.application_id=a.id AND h.to_status IN ('invited','interview')) OR a.status IN ('invited','interview')),0) invited,COALESCE(SUM(EXISTS(SELECT 1 FROM interviews i WHERE i.application_id=a.id AND i.status='completed')),0) interviewed FROM applications a WHERE "+s.sql,now(),...s.args),
  one<{days:number|null}>("SELECT AVG(julianday((SELECT MIN(c.sent_at) FROM communications c WHERE c.application_id=a.id AND c.status='sent'))-julianday(a.applied_at)) days FROM applications a WHERE "+s.sql,...s.args),
  one<{days:number|null}>("SELECT AVG(julianday((SELECT MIN(h.created_at) FROM application_status_history h WHERE h.application_id=a.id AND h.to_status='hired'))-julianday(v.published_at)) days FROM applications a JOIN vacancies v ON v.id=a.vacancy_id WHERE "+s.sql,...s.args),
 ]);
 const milestones=rows<{name:string;count:number}>(`WITH stages(name) AS (VALUES ('review'),('shortlist'),('invited'),('interview'),('offer'),('hired')) SELECT stages.name,COUNT(DISTINCT a.id) count FROM stages LEFT JOIN applications a ON (`+s.sql+`) AND (a.status=stages.name OR EXISTS(SELECT 1 FROM application_status_history h WHERE h.application_id=a.id AND h.to_status=stages.name)) GROUP BY stages.name`,...s.args);
 const hires=one<{count:number;days:number|null}>("SELECT COUNT(*) count,AVG(julianday((SELECT MIN(h.created_at) FROM application_status_history h WHERE h.application_id=a.id AND h.to_status='hired'))-julianday(a.applied_at)) days FROM applications a WHERE a.status='hired' AND "+s.sql,...s.args);
 const attendance=one<{completed:number;no_show:number;cancelled:number}>("SELECT COALESCE(SUM(i.status='completed'),0) completed,COALESCE(SUM(i.status='no_show'),0) no_show,COALESCE(SUM(i.status='cancelled'),0) cancelled FROM interviews i JOIN applications a ON a.id=i.application_id WHERE "+s.sql,...s.args);
 const fulfillment=rows<{name:string;openings:number|null;hired:number}>("SELECT v.title name,v.openings,COALESCE(SUM(a.status='hired'),0) hired FROM applications a JOIN vacancies v ON v.id=a.vacancy_id WHERE "+s.sql+" GROUP BY v.id ORDER BY v.title",...s.args);
 const recruiterWorkload=actor.role==="branch"?[]:rows<{name:string;count:number}>("SELECT COALESCE(NULLIF(u.name,''),u.email,'გაუნაწილებელი') name,COUNT(*) count FROM applications a LEFT JOIN admin_users u ON u.id=a.recruiter_id WHERE "+s.sql+" AND a.status NOT IN ('hired','rejected','withdrawn') GROUP BY a.recruiter_id ORDER BY count DESC",...s.args);
 const deliveries=rows<{name:string;count:number}>("SELECT j.channel||' · '||j.status name,COUNT(*) count FROM recruitment_notification_jobs j JOIN applications a ON a.id=j.application_id WHERE "+s.sql+" GROUP BY 1 ORDER BY 1",...s.args);
 return {summary:summary||{},recruiterWorkload,milestones,hires:hires?.count||0,timeToHire:hires?.days??null,attendance:attendance||{completed:0,no_show:0,cancelled:0},fulfillment,deliveries,pipeline,city,locations,branches,brands,sources,vacancies,interview:interview||{planned:0,invited:0,interviewed:0},firstContact:firstContact?.days??null,fillDays:fill?.days??null};
}
export async function overview(actor:AdminActor){
 const [catalog,settings,templates,stats,applications,users,permissions,auditLog]=await Promise.all([
  visibleCatalog(actor),getSettings(),rows<Template>("SELECT * FROM message_templates ORDER BY channel,name"),reports(actor),listApplications(actor,new URLSearchParams({test:"no"})),
  actor.role==="super"?rows<{id:string;email:string;name:string;role:string;active:number;created_at:string;linked:number}>("SELECT id,email,name,role,active,created_at,EXISTS(SELECT 1 FROM node_credentials c WHERE c.admin_id=admin_users.id) linked FROM admin_users ORDER BY role,email"):[],
  actor.role==="super"?rows<{admin_id:string;branch_id:string}>("SELECT admin_id,branch_id FROM admin_permissions"):[],
  actor.role==="super"?rows<Record<string,unknown>>("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100"):[],
 ]);
 const publicCatalog=await getCatalog(true),active=actor.role==="branch"?publicCatalog.vacancies.filter(v=>v.worksites.some(w=>w.branch_id&&actor.branchIds.includes(w.branch_id))):publicCatalog.vacancies;
 const closing=active.filter(v=>v.closes_at&&v.closes_at<=new Date(Date.now()+7*86400_000).toISOString()).length;
 const configuredOwner=ownerEmail();
 const recruiters=actor.role==="branch"?[]:rows<{id:string;name:string;email:string}>("SELECT id,name,email FROM admin_users WHERE active=1 AND role IN ('super','recruiter') ORDER BY name,email");
 return {notificationRules:actor.role==="branch"?[]:notificationRules(),recruiters,localTesting:localTesting(),actor:{name:actor.name,role:actor.role},catalog,settings,templates,stats:{...stats,active:active.length,closing},applications,users:users.map(u=>({...u,is_owner:u.email===configuredOwner,branch_ids:permissions.filter(p=>p.admin_id===u.id).map(p=>p.branch_id)})),audit:auditLog,emailConfigured:channelReady("email"),smsConfigured:channelReady("sms"),recruitmentNotificationsEnabled:recruitmentNotificationsEnabled()};
}
export async function applicationDetail(actor:AdminActor,id:string){
 await assertApplication(actor,id);
 const s=scope(actor);
 const [app,answers,files,notes,history,assignments,interviews,communications,trackingAttempts,trackingJobs,recruitmentJobs,other]=await Promise.all([
  one<RawApplication>("SELECT "+appColumns+" FROM applications a JOIN vacancies v ON v.id=a.vacancy_id WHERE a.id=? AND "+s.sql,id,...s.args),
  rows("SELECT id,question_id,prompt,answer,awarded,flag FROM application_answers WHERE application_id=? ORDER BY rowid",id),
  rows("SELECT id,original_name,mime,size,uploaded_at FROM candidate_files WHERE application_id=?",id),
  rows("SELECT id,author_name,note,created_at FROM candidate_notes WHERE application_id=? ORDER BY created_at DESC",id),
  rows("SELECT * FROM application_status_history WHERE application_id=? ORDER BY created_at DESC",id),
  rows("SELECT * FROM application_assignment_history WHERE application_id=? ORDER BY created_at DESC",id),
  rows("SELECT * FROM interviews WHERE application_id=? ORDER BY date_time DESC",id),
  rows("SELECT * FROM communications WHERE application_id=? ORDER BY sent_at DESC",id),
  rows("SELECT id,channel,status,created_at,provider_id FROM guest_notification_attempts WHERE application_id=? ORDER BY created_at DESC,id DESC LIMIT 100",id),
  rows("SELECT id,channel,status,attempts,next_attempt_at,created_at,updated_at FROM tracking_notification_jobs WHERE application_id=? ORDER BY created_at DESC,id DESC LIMIT 100",id),
  rows("SELECT id,channel,public_status,status,attempts,provider_id,created_at FROM recruitment_notification_jobs WHERE application_id=? ORDER BY created_at DESC,id DESC LIMIT 100",id),
  rows("SELECT a.id,a.reference,a.status,a.applied_at,v.title FROM applications a JOIN vacancies v ON v.id=a.vacancy_id WHERE a.candidate_id=(SELECT candidate_id FROM applications WHERE id=?) AND a.id<>? AND "+s.sql,id,id,...s.args)
 ]);
 if(!app)throw new AppError(404,"განაცხადი ვერ მოიძებნა.");
 return {application:shapeApp(app),answers,files,notes,history,assignments,interviews,communications,trackingAttempts,trackingJobs,recruitmentJobs,other};
}
export async function csvExport(actor:AdminActor,params:URLSearchParams){
 const result=await listApplications(actor,params,true);if(result.total>5000)throw new AppError(400,"ექსპორტისთვის შეამცირეთ ფილტრებით შედეგები 5 000-მდე.");
 const c=await visibleCatalog(actor);
 const headers=["განაცხადი","სახელი და გვარი","ტელეფონი","ელფოსტა","ვაკანსია","სასურველი ლოკაცია","ფილიალი","სტატუსი","ქულა","CV","წყარო","თარიღი"];
 const output=[headers,...result.items.map(a=>[a.reference,a.full_name,a.phone,a.email,a.vacancy_title,a.preferences.map(p=>prettyPreference(c,p)).join("; "),c.branches.find(b=>b.id===a.assigned_branch_id)?.name||"",label(PIPELINE,a.status),a.score,a.has_cv?"კი":"არა",label(SOURCES,a.source),a.applied_at])].map(row=>row.map(csvEscape).join(",")).join("\r\n");
 await audit(actor,"export","applications","","rows:"+result.items.length);
 return new Response("\uFEFF"+output,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=GTEX-applications.csv","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
export async function cvDownload(actor:AdminActor,id:string,preview=false){
 const file=await one<{application_id:string;storage_key:string;original_name:string;mime:string}>("SELECT application_id,storage_key,original_name,mime FROM candidate_files WHERE id=?",id);
 if(!file)throw new AppError(404,"ფაილი ვერ მოიძებნა.");
 await assertApplication(actor,file.application_id);
 const object=one<{content:Uint8Array<ArrayBuffer>}>("SELECT content FROM node_cv_files WHERE storage_key=?",file.storage_key);
 if(!object)throw new AppError(404,"ფაილი ვერ მოიძებნა.");
 if(preview&&(file.mime!=="application/pdf"||! /\.pdf$/i.test(file.original_name)||new TextDecoder().decode(object.content.subarray(0,5))!=="%PDF-"))throw new AppError(415,"ამ ფაილის ფორმატის ნახვა შეუძლებელია.");
 await audit(actor,preview?"preview":"download","cv",id);
 return new Response(object.content,{headers:{"Content-Type":preview?"application/pdf":"application/octet-stream","Content-Disposition":(preview?"inline":"attachment")+"; filename*=UTF-8''"+encodeURIComponent(file.original_name),"Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'","X-Frame-Options":"DENY","Cross-Origin-Resource-Policy":"same-origin","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
export async function retentionPreview(actor:AdminActor){
 requireSuper(actor);const s=await getSettings(),days=Math.max(30,Math.min(3650,Number(s.retention_days)||365)),cutoff=new Date(Date.now()-days*86400_000).toISOString();
 const condition=localTesting()?"":" AND is_test=0";
 const [count,sample]=await Promise.all([one<{count:number}>("SELECT COUNT(*) count FROM applications WHERE applied_at<?"+condition,cutoff),rows("SELECT reference,applied_at FROM applications WHERE applied_at<?"+condition+" ORDER BY applied_at LIMIT 50",cutoff)]);
 return {days,cutoff,total:count?.count||0,sample,automatic:s.retention_auto==="1"};
}

export async function interviewSchedule(actor:AdminActor,params:URLSearchParams){
 const raw=params.get("from")||new Date().toISOString().slice(0,10),until=params.get("to")||new Date(Date.now()+30*86400_000).toISOString().slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!/^\d{4}-\d{2}-\d{2}$/.test(until))throw new AppError(400,"არასწორი თარიღი.");
 const from=new Date(raw+"T00:00:00+04:00"),end=new Date(until+"T00:00:00+04:00");
 if(!Number.isFinite(+from)||!Number.isFinite(+end)||end<from||+end-+from>92*86400_000)throw new AppError(400,"აირჩიეთ მაქსიმუმ 93 დღე.");
 const s=scope(actor),status=params.get("status")||"";
 const where=["("+s.sql+")","i.date_time>=?","i.date_time<?"],args:unknown[]=[...s.args,from.toISOString(),new Date(+end+86400_000).toISOString()];
 if(status){if(!["planned","completed","cancelled","no_show"].includes(status))throw new AppError(400,"არასწორი სტატუსი.");where.push("i.status=?");args.push(status);}
 return rows("SELECT i.id,i.application_id,i.date_time,i.location,i.interviewer,i.status,i.candidate_response,a.reference,a.full_name,a.is_test,v.title AS vacancy_title FROM interviews i JOIN applications a ON a.id=i.application_id JOIN vacancies v ON v.id=a.vacancy_id WHERE "+where.join(" AND ")+" ORDER BY i.date_time,i.id LIMIT 1000",...args);
}

export async function reportExport(actor:AdminActor,params:URLSearchParams){
 const r=await reports(actor,params);
 const lines:unknown[][]=[["Section","Metric","Value"],["Summary","Applications",r.summary.total||0],["Summary","Hired (current)",r.hires],["Summary","Average application-to-hire days",r.timeToHire??""],["Summary","Average vacancy publication-to-hire days",r.fillDays??""],["Attendance","Completed",r.attendance.completed],["Attendance","No show",r.attendance.no_show],["Attendance","Cancelled",r.attendance.cancelled]];
 for(const [section,items] of [["Milestones",r.milestones],["Pipeline",r.pipeline],["City",r.city],["Brand",r.brands],["Branch",r.branches],["Source",r.sources],["Vacancy",r.vacancies],["Automatic notifications",r.deliveries],["Active recruiter workload",r.recruiterWorkload]] as const)for(const row of items)lines.push([section,row.name,row.count]);
 for(const row of r.fulfillment){lines.push(["Vacancy openings",row.name,row.openings??""]);lines.push(["Vacancy hired in scope",row.name,row.hired]);}
 return new Response("\uFEFF"+lines.map(row=>row.map(csvEscape).join(",")).join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=gtex-recruitment-summary.csv","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
