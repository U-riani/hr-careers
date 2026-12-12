import { z } from "zod";
import { AppError,errorResponse,getCatalog,now,one,rows,run,sameOrigin,transaction,uid } from "@/lib/gtex-db";
import { getCandidate } from "./candidate-accounts";
import { candidateStatus } from "@/web/candidate-types";
import { recordCandidateNotification } from "./candidate-notifications";
import { guestTrackingEnabled } from "./notifications";
import { guestApplication } from "./guest-tracking";
import { validateCV } from "./cv-validation";
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"};
const ok=()=>Response.json({ok:true},{headers});
function owner(request:Request){const a=getCandidate(request);if(!a)throw new AppError(401,"გთხოვთ, შეხვიდეთ ანგარიშში.");return a;}
export function workspace(accountId:string){
 const saved=rows<{id:string;title:string;slug:string;created_at:string}>("SELECT v.id,v.title,v.slug,s.created_at FROM candidate_saved_vacancies s JOIN vacancies v ON v.id=s.vacancy_id WHERE s.account_id=? ORDER BY s.created_at DESC",accountId);
 const active=new Set(getCatalog().vacancies.map(v=>v.id));
 const cv=one<{version_id:string;original_name:string;mime:string;updated_at:string}>("SELECT version_id,original_name,mime,updated_at FROM candidate_profile_cv WHERE account_id=?",accountId);
 return {saved:saved.map(v=>({...v,active:active.has(v.id)})),cv};
}
export function profileCV(accountId:string,version:string){
 return one<{name:string;mime:string;bytes:Uint8Array<ArrayBuffer>}>("SELECT original_name AS name,mime,content AS bytes FROM candidate_profile_cv WHERE account_id=? AND version_id=?",accountId,version);
}
export async function workspaceAction(request:Request,action:string){
 try{
  sameOrigin(request);const a=owner(request);
  if(action==="cv"){
   const form=await request.formData().catch(()=>null),file=form?.get("cv");
   if(!(file instanceof File))throw new AppError(400,"აირჩიეთ ფაილი.");
   const cv=await validateCV(file);
   transaction(()=>{if(owner(request).id!==a.id)throw new AppError(401,"ხელახლა შედით ანგარიშში.");run("INSERT INTO candidate_profile_cv(account_id,version_id,original_name,mime,content,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET version_id=excluded.version_id,original_name=excluded.original_name,mime=excluded.mime,content=excluded.content,updated_at=excluded.updated_at",a.id,uid(),cv.name,cv.mime,cv.bytes,now());});
   return ok();
  }
  const input=await request.json().catch(()=>null);
  if(owner(request).id!==a.id)throw new AppError(401,"ხელახლა შედით ანგარიშში.");
  if(action==="cv-delete"){
   if(input?.confirmed!==true)throw new AppError(400,"დაადასტურეთ წაშლა.");
   run("DELETE FROM candidate_profile_cv WHERE account_id=?",a.id);return ok();
  }
  if(action==="save-vacancy"){
   const p=z.object({id:z.string().min(1).max(100),saved:z.boolean()}).safeParse(input);if(!p.success)throw new AppError(400,"არასწორი მოთხოვნა.");
   if(p.data.saved){if(!getCatalog().vacancies.some(v=>v.id===p.data.id))throw new AppError(404,"ვაკანსია აღარ არის აქტიური.");run("INSERT OR IGNORE INTO candidate_saved_vacancies(account_id,vacancy_id,created_at) VALUES (?,?,?)",a.id,p.data.id,now());}
   else run("DELETE FROM candidate_saved_vacancies WHERE account_id=? AND vacancy_id=?",a.id,p.data.id);
   return ok();
  }
  if(action==="interview-response"){
   const p=z.object({id:z.string().min(1).max(100),response:z.enum(["confirmed","declined"])}).safeParse(input);if(!p.success)throw new AppError(400,"არასწორი მოთხოვნა.");const d=p.data;
   transaction(()=>{
    const i=one<{id:string;application_id:string;date_time:string}>("SELECT i.id,i.application_id,i.date_time FROM interviews i JOIN candidate_account_applications c ON c.application_id=i.application_id JOIN applications a ON a.id=i.application_id WHERE i.id=? AND c.account_id=? AND i.status='planned' AND i.date_time>? AND a.status NOT IN ('hired','rejected','withdrawn')",d.id,a.id,now());
    if(!i)throw new AppError(404,"გასაუბრება ვერ მოიძებნა ან პასუხის დრო ამოიწურა.");
    run("UPDATE interviews SET candidate_response=?,response_at=? WHERE id=?",d.response,now(),i.id);
    if(d.response==="declined")run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE interview_id=? AND kind='interview_reminder' AND status='queued'",now(),i.id);
   });return ok();
  }
  const p=z.object({reference:z.string().regex(/^GTX-[A-F0-9]{10}$/),confirmed:z.literal(true)}).safeParse(input);if(!p.success)throw new AppError(400,"დაადასტურეთ მოქმედება.");
  const reference=p.data.reference;
  if(action==="claim"){
   const guest=guestTrackingEnabled()?guestApplication(request):null;
   if(!guest||guest.snapshot.reference!==reference)throw new AppError(404,"გახსენით მოქმედი განაცხადის ბმული.");
   transaction(()=>{
    const row=one<{id:string;snapshot:string;email_destination:string}>("SELECT a.id,g.snapshot,g.email_destination FROM applications a JOIN guest_application_access g ON g.application_id=a.id WHERE a.reference=?",reference);
    if(!row||!row.email_destination||row.email_destination!==a.email)throw new AppError(403,"საჭიროა განაცხადში დადასტურებული ელფოსტით რეგისტრაცია.");
    const existing=one<{account_id:string}>("SELECT account_id FROM candidate_account_applications WHERE application_id=?",row.id);
    if(existing&&existing.account_id!==a.id)throw new AppError(409,"განაცხადი უკვე დაკავშირებულია.");
    if(!existing)run("INSERT INTO candidate_account_applications(application_id,account_id,snapshot) VALUES (?,?,?)",row.id,a.id,row.snapshot);
   });return ok();
  }
  if(action==="withdraw"){
   transaction(()=>{
    const app=one<{id:string;status:string}>("SELECT a.id,a.status FROM applications a JOIN candidate_account_applications c ON c.application_id=a.id WHERE c.account_id=? AND a.reference=?",a.id,reference);
    if(!app)throw new AppError(404,"განაცხადი ვერ მოიძებნა.");
    if(app.status==="withdrawn")return;
    if(["hired","rejected"].includes(app.status))throw new AppError(409,"განაცხადი დასრულებულია.");
    const event=uid(),stamp=now();
    run("UPDATE applications SET status='withdrawn',updated_at=? WHERE id=?",stamp,app.id);
    run("UPDATE interviews SET status='cancelled' WHERE application_id=? AND status='planned'",app.id);
    run("UPDATE interview_reminders SET status='cancelled' WHERE interview_id IN (SELECT id FROM interviews WHERE application_id=?) AND status='queued'",app.id);
    run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE application_id=? AND status='queued'",stamp,app.id);
    run("INSERT INTO application_status_history(id,application_id,from_status,to_status,actor,created_at) VALUES (?,?,?,'withdrawn','კანდიდატი',?)",event,app.id,app.status,stamp);
    recordCandidateNotification(app.id,event,candidateStatus("withdrawn"));
   });return ok();
  }
  throw new AppError(404,"უცნობი მოთხოვნა.");
 }catch(error){return errorResponse(error);}
}
