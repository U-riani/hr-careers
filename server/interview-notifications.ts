import { one,rows,run,transaction,uid,now } from "@/lib/gtex-db";
import { recordCandidateNotification } from "./candidate-notifications";
import { enqueueInterviewNotification } from "./recruitment-notifications";

type Interview={id:string;application_id:string;date_time:string;status:string};
export function updateInterviewNotifications(interview:Interview,previous:{date_time:string;location:string;status:string}|null,location:string,statusAlreadyNotified:boolean){
 const changed=!previous||previous.date_time!==interview.date_time||previous.location!==location||previous.status!==interview.status;
 if(!changed)return;
 run("UPDATE interview_reminders SET status='cancelled' WHERE interview_id=? AND status='queued'",interview.id);
 run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE interview_id=? AND status='queued'",now(),interview.id);
 if(interview.status==="planned"){
  if(!statusAlreadyNotified){
   const event=uid();
   recordCandidateNotification(interview.application_id,event,"გასაუბრების ინფორმაცია განახლდა");
   enqueueInterviewNotification(interview.application_id,event,interview.id,interview.date_time,"interview_update");
  }
  const due=new Date(interview.date_time).getTime()-2*3600_000;
  if(due>Date.now())run("INSERT INTO interview_reminders(id,interview_id,date_time,due_at,created_at) VALUES (?,?,?,?,?) ON CONFLICT(interview_id) DO UPDATE SET id=excluded.id,date_time=excluded.date_time,due_at=excluded.due_at,status='queued',created_at=excluded.created_at",uid(),interview.id,interview.date_time,due,now());
 }else if(interview.status==="cancelled"&&previous?.status==="planned"){
  const event=uid();
  recordCandidateNotification(interview.application_id,event,"გასაუბრება გაუქმებულია");
  enqueueInterviewNotification(interview.application_id,event,interview.id,interview.date_time,"interview_cancelled");
 }
}
export function processInterviewReminders(){
 transaction(()=>{
  const timestamp=Date.now();
  const due=rows<{id:string;interview_id:string;date_time:string;application_id:string;status:string;actual_date:string;application_status:string;is_test:number;candidate_response:string}>("SELECT r.id,r.interview_id,r.date_time,i.application_id,i.status,i.date_time AS actual_date,i.candidate_response,a.status AS application_status,a.is_test FROM interview_reminders r JOIN interviews i ON i.id=r.interview_id JOIN applications a ON a.id=i.application_id WHERE r.status='queued' AND r.due_at<=? ORDER BY r.due_at LIMIT 50",timestamp);
  const local=process.argv.includes("--dev")&&["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1")&&!process.env.PUBLIC_ORIGIN&&!process.env.TRUSTED_PROXY_IPS;
  for(const r of due){
   const valid=r.status==="planned"&&r.candidate_response!=="declined"&&r.actual_date===r.date_time&&new Date(r.date_time).getTime()>timestamp&&!["hired","rejected","withdrawn"].includes(r.application_status)&&(local||r.is_test!==1);
   run("UPDATE interview_reminders SET status=? WHERE id=? AND status='queued'",valid?"processed":"cancelled",r.id);
   if(!valid)continue;
   recordCandidateNotification(r.application_id,r.id,"გასაუბრების შეხსენება");
   enqueueInterviewNotification(r.application_id,r.id,r.interview_id,r.date_time,"interview_reminder");
  }
 });
}
