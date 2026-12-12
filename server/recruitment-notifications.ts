import { one,rows,run,transaction,uid,now } from "@/lib/gtex-db";
import { channelReady,guestTrackingEnabled,sendNotification,type NotificationChannel } from "./notifications";
import { recordCandidateNotification } from "./candidate-notifications";
import { notificationRule,renderRecruitmentMessage } from "./notification-rules";
import { notificationEvent,eventForStatus } from "@/lib/notification-rules";
import { candidateStatus } from "@/web/candidate-types";

export const recruitmentNotificationsEnabled=()=>process.env.GTEX_RECRUITMENT_NOTIFICATIONS_ENABLED==="true"&&guestTrackingEnabled();
const local=()=>process.argv.includes("--dev")&&["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1")&&!process.env.PUBLIC_ORIGIN&&!process.env.TRUSTED_PROXY_IPS;
const allowed=new Set(["review","shortlist","invite_pending","reserve","invited","interview","offer","hired","rejected","withdrawn"]);
type Job={kind:string;interview_id:string|null;interview_date:string|null;id:string;application_id:string;channel:NotificationChannel;attempts:number;public_status:string;reference:string;application_status:string;sms_destination:string;email_destination:string;is_test:number};

// Executed within the same transaction as the status history write.
export function enqueueRecruitmentStatus(applicationId:string,eventId:string,previous:string,next:string,notifyExternal=true){
 const publicStatus=candidateStatus(next);
 if(publicStatus===candidateStatus(previous))return;
 const application=one<{is_test:number}>("SELECT is_test FROM applications WHERE id=?",applicationId);
 if(!application||(!local()&&application.is_test===1))return;
 recordCandidateNotification(applicationId,eventId,publicStatus);
 run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE application_id=? AND status='queued' AND (kind='status' OR ? IN ('hired','rejected','withdrawn'))",now(),applicationId,next);
 const event=eventForStatus(publicStatus);
 if(!notifyExternal||!recruitmentNotificationsEnabled()||!allowed.has(next)||!event)return;
 const access=one<{sms_destination:string;email_destination:string;is_test:number}>("SELECT g.sms_destination,g.email_destination,a.is_test FROM guest_application_access g JOIN applications a ON a.id=g.application_id WHERE g.application_id=?",applicationId);
 if(!access||(!local()&&access.is_test===1))return;
 const timestamp=Date.now();
 for(const channel of ["sms","email"] as const){
  if(!notificationRule(event,channel).enabled||!(channel==="sms"?access.sms_destination:access.email_destination)||!channelAllowed(applicationId,channel))continue;
  run("INSERT OR IGNORE INTO recruitment_notification_jobs(id,application_id,event_id,public_status,channel,next_attempt_at,expires_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",uid(),applicationId,eventId,publicStatus,channel,timestamp,timestamp+24*60*60_000,now(),now());
 }
}

export function enqueueInterviewNotification(applicationId:string,eventId:string,interviewId:string,date:string,kind:"interview_update"|"interview_cancelled"|"interview_reminder"){
 if(!recruitmentNotificationsEnabled())return;
 const access=one<{sms_destination:string;email_destination:string;is_test:number;status:string}>("SELECT g.sms_destination,g.email_destination,a.is_test,a.status FROM guest_application_access g JOIN applications a ON a.id=g.application_id WHERE g.application_id=?",applicationId);
 if(!access||(!local()&&access.is_test===1))return;
 const event=kind;
 const timestamp=Date.now(),expires=kind==="interview_reminder"?Math.min(timestamp+24*3600_000,new Date(date).getTime()):timestamp+24*3600_000;
 for(const channel of ["sms","email"] as const){
  if(!notificationRule(event,channel).enabled||!(channel==="sms"?access.sms_destination:access.email_destination)||!channelAllowed(applicationId,channel))continue;
  run("INSERT OR IGNORE INTO recruitment_notification_jobs(id,application_id,event_id,public_status,channel,next_attempt_at,expires_at,created_at,updated_at,kind,interview_id,interview_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",uid(),applicationId,eventId,candidateStatus(access.status),channel,timestamp,expires,now(),now(),kind,interviewId,date);
 }
}
function channelAllowed(applicationId:string,channel:NotificationChannel){
 const prefs=one<{notify_email:number;notify_sms:number}>("SELECT a.notify_email,a.notify_sms FROM candidate_accounts a JOIN candidate_account_applications c ON c.account_id=a.id WHERE c.application_id=?",applicationId);
 return !prefs||(channel==="sms"?prefs.notify_sms:prefs.notify_email)===1;
}
let busy=false;
export async function processRecruitmentNotifications(){
 if(busy||!recruitmentNotificationsEnabled())return;
 busy=true;
 try{
  const timestamp=Date.now();
  run("UPDATE recruitment_notification_jobs SET status='failed',claim_id=NULL,lease_until=NULL,updated_at=? WHERE status='sending' AND lease_until<=?",now(),timestamp);
  run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE status='queued' AND expires_at<=?",now(),timestamp);
  const channels=(["sms","email"] as const).filter(channelReady);
  if(!channels.length)return;
  const scope=local()?"":" AND a.is_test=0";
  const due=rows<{id:string}>("SELECT j.id FROM recruitment_notification_jobs j JOIN applications a ON a.id=j.application_id WHERE j.status='queued' AND j.next_attempt_at<=? AND j.expires_at>? AND j.channel IN ("+channels.map(()=>"?").join(",")+")"+scope+" ORDER BY j.next_attempt_at LIMIT 5",timestamp,timestamp,...channels);
  for(const {id} of due){
   const claim=uid();
   const job=transaction(()=>{
    const row=one<Job>("SELECT j.*,a.reference,a.status AS application_status,a.is_test,g.sms_destination,g.email_destination FROM recruitment_notification_jobs j JOIN applications a ON a.id=j.application_id JOIN guest_application_access g ON g.application_id=j.application_id WHERE j.id=? AND j.status='queued' AND j.next_attempt_at<=? AND j.expires_at>? AND j.attempts<3",id,Date.now(),Date.now());
    if(!row||(!local()&&row.is_test===1))return null;
    const interview=row.interview_id?one<{date_time:string;status:string;candidate_response:string}>("SELECT date_time,status,candidate_response FROM interviews WHERE id=? AND application_id=?",row.interview_id,row.application_id):null;
    const relevant=row.kind==="status"?candidateStatus(row.application_status)===row.public_status:!!interview&&interview.date_time===row.interview_date&&(row.kind==="interview_cancelled"?interview.status==="cancelled":interview.status==="planned"&&new Date(interview.date_time).getTime()>Date.now()&&!["hired","rejected","withdrawn"].includes(row.application_status)&&(row.kind!=="interview_reminder"||interview.candidate_response!=="declined"));
    const event=notificationEvent(row.kind,row.public_status);
    if(!event||!notificationRule(event,row.channel).enabled||!channelAllowed(row.application_id,row.channel)||!relevant){run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE id=?",now(),id);return null;}
    run("UPDATE recruitment_notification_jobs SET status='sending',attempts=attempts+1,claim_id=?,lease_until=?,updated_at=? WHERE id=?",claim,Date.now()+5*60_000,now(),id);
    return {...row,attempts:row.attempts+1};
   });
   if(!job)continue;
   try{
    const to=job.channel==="sms"?job.sms_destination:job.email_destination;
    if(!to)throw new Error("Missing verified channel");
    const message=renderRecruitmentMessage(job);
    if(!message){run("UPDATE recruitment_notification_jobs SET status='cancelled',claim_id=NULL,lease_until=NULL,updated_at=? WHERE id=? AND claim_id=?",now(),id,claim);continue;}
    const provider=await sendNotification(job.channel,to,message.subject,message.body);
    run("UPDATE recruitment_notification_jobs SET status='sent',provider_id=?,claim_id=NULL,lease_until=NULL,updated_at=? WHERE id=? AND claim_id=?",provider,now(),id,claim);
   }catch{
    const retry=job.attempts<3;
    run("UPDATE recruitment_notification_jobs SET status=?,next_attempt_at=?,claim_id=NULL,lease_until=NULL,updated_at=? WHERE id=? AND claim_id=?",retry?"queued":"failed",Date.now()+(job.attempts===1?60_000:300_000),now(),id,claim);
   }
  }
 }finally{busy=false;}
}
