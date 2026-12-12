import { z } from "zod";
import { AppError,errorResponse,one,rows,run,transaction,sameOrigin,uid,now } from "@/lib/gtex-db";
import { getCandidate } from "./candidate-accounts";
import type { CandidateNotification, CandidateNotificationPreferences } from "@/web/candidate-types";

export function notificationPreferences(accountId:string):CandidateNotificationPreferences {
 const p=one<{notify_email:number;notify_sms:number}>("SELECT notify_email,notify_sms FROM candidate_accounts WHERE id=?",accountId);
 return {email:p?.notify_email!==0,sms:p?.notify_sms!==0};
}
export function candidateNotifications(accountId:string){
 const items=rows<CandidateNotification>("SELECT n.id,n.public_status,n.created_at,n.read_at,a.reference,v.title AS vacancy FROM candidate_notifications n JOIN candidate_account_applications c ON c.application_id=n.application_id AND c.account_id=n.account_id JOIN applications a ON a.id=n.application_id JOIN vacancies v ON v.id=a.vacancy_id WHERE n.account_id=? ORDER BY n.created_at DESC,n.id DESC LIMIT 100",accountId);
 const unread=one<{count:number}>("SELECT COUNT(*) AS count FROM candidate_notifications WHERE account_id=? AND read_at IS NULL",accountId)?.count||0;
 return {items,unread,preferences:notificationPreferences(accountId)};
}
export function recordCandidateNotification(applicationId:string,eventId:string,publicStatus:string){
 const account=one<{account_id:string}>("SELECT account_id FROM candidate_account_applications WHERE application_id=?",applicationId);
 if(account)run("INSERT OR IGNORE INTO candidate_notifications(id,account_id,application_id,event_id,public_status,created_at) VALUES (?,?,?,?,?,?)",uid(),account.account_id,applicationId,eventId,publicStatus,now());
}
const privateHeaders={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"};
export function getCandidateNotificationInbox(request:Request){
 try{const account=getCandidate(request);if(!account)throw new AppError(401,"გთხოვთ, შეხვიდეთ ანგარიშში.");return Response.json(candidateNotifications(account.id),{headers:privateHeaders});}catch(error){return errorResponse(error);}
}
export async function updateNotificationPreferences(request:Request){
 try{
  sameOrigin(request);
  const account=getCandidate(request);if(!account)throw new AppError(401,"გთხოვთ, შეხვიდეთ ანგარიშში.");
  const parsed=z.object({email:z.boolean(),sms:z.boolean()}).safeParse(await request.json().catch(()=>null));
  if(!parsed.success)throw new AppError(400,"შეამოწმეთ პარამეტრები.");
  const p=parsed.data;
  transaction(()=>{
   if(getCandidate(request)?.id!==account.id)throw new AppError(401,"გთხოვთ, შეხვიდეთ ანგარიშში.");
   run("UPDATE candidate_accounts SET notify_email=?,notify_sms=?,updated_at=? WHERE id=?",Number(p.email),Number(p.sms),now(),account.id);
   for(const channel of ["email","sms"] as const)if(!p[channel])run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE status='queued' AND channel=? AND application_id IN (SELECT application_id FROM candidate_account_applications WHERE account_id=?)",now(),channel,account.id);
  });
  return Response.json({ok:true},{headers:privateHeaders});
 }catch(error){return errorResponse(error);}
}
export async function markCandidateNotifications(request:Request){
 try{
  sameOrigin(request);
  const account=getCandidate(request);if(!account)throw new AppError(401,"გთხოვთ, შეხვიდეთ ანგარიშში.");
  const parsed=z.union([z.object({id:z.string().uuid()}),z.object({all:z.literal(true)})]).safeParse(await request.json().catch(()=>null));
  if(!parsed.success)throw new AppError(400,"არასწორი მოთხოვნა.");
  const d=parsed.data;
  if("id" in d){
   if(!one("SELECT id FROM candidate_notifications WHERE id=? AND account_id=?",d.id,account.id))throw new AppError(404,"შეტყობინება ვერ მოიძებნა.");
   run("UPDATE candidate_notifications SET read_at=? WHERE id=? AND account_id=? AND read_at IS NULL",now(),d.id,account.id);
  }else run("UPDATE candidate_notifications SET read_at=? WHERE account_id=? AND read_at IS NULL",now(),account.id);
  return Response.json({ok:true},{headers:privateHeaders});
 }catch(error){return errorResponse(error);}
}
