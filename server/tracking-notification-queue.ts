import { createHash,randomBytes } from "node:crypto";
import { one,rows,run,transaction,uid,now } from "@/lib/gtex-db";
import { guestTrackingEnabled,channelReady,trackingOrigin,sendNotification,type NotificationChannel } from "./notifications";

type Job={id:string;application_id:string;channel:NotificationChannel;attempts:number;claim_id:string};
const maxAttempts=3;
const retryDelays=[60_000,5*60_000];
const local=()=>process.argv.includes("--dev")&&["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1")&&!process.env.PUBLIC_ORIGIN&&!process.env.TRUSTED_PROXY_IPS;
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");

// Caller may already be inside the application submission transaction.
export function enqueueTrackingNotification(applicationId:string,channel:NotificationChannel) {
 const active=one<{id:string}>("SELECT id FROM tracking_notification_jobs WHERE application_id=? AND channel=? AND status IN ('queued','sending')",applicationId,channel);
 if(active)return active.id;
 const id=uid(),stamp=now();
 run("INSERT INTO tracking_notification_jobs(id,application_id,channel,next_attempt_at,created_at,updated_at) VALUES (?,?,?,?,?,?)",id,applicationId,channel,Date.now(),stamp,stamp);
 return id;
}

export async function processTrackingNotification(id:string):Promise<boolean> {
 if(!guestTrackingEnabled())return false;
 const claim=uid(),timestamp=Date.now();
 const job=transaction(()=>{
  const candidate=one<Job & {is_test:number}>("SELECT j.*,a.is_test FROM tracking_notification_jobs j JOIN applications a ON a.id=j.application_id WHERE j.id=? AND j.status='queued' AND j.next_attempt_at<=? AND j.attempts<?",id,timestamp,maxAttempts);
  if(!candidate||(!local()&&candidate.is_test===1))return null;
  if(!channelReady(candidate.channel))return null;
  run("UPDATE tracking_notification_jobs SET status='sending',attempts=attempts+1,lease_until=?,claim_id=?,updated_at=? WHERE id=?",timestamp+5*60_000,claim,now(),id);
  return {...candidate,attempts:candidate.attempts+1,claim_id:claim};
 });
 if(!job)return one<{status:string}>("SELECT status FROM tracking_notification_jobs WHERE id=?",id)?.status==="sent";
 let attemptId:string|undefined;
 try {
  const access=one<{sms_destination:string;email_destination:string}>("SELECT sms_destination,email_destination FROM guest_application_access WHERE application_id=?",job.application_id);
  const to=job.channel==="sms"?access?.sms_destination:access?.email_destination;
  if(!to)throw new Error("Missing verified contact");
  const token=randomBytes(32).toString("base64url"),origin=trackingOrigin(),attempt=uid();
  attemptId=attempt;
  transaction(()=>{
   run("INSERT INTO guest_access_tokens(token_hash,application_id,expires_at) VALUES (?,?,?)",hash(token),job.application_id,Date.now()+24*60*60_000);
   run("INSERT INTO guest_notification_attempts(id,application_id,channel,status,created_at) VALUES (?,?,?,'pending',?)",attempt,job.application_id,job.channel,now());
  });
  const provider=await sendNotification(job.channel,to,"GTEX — განაცხადის ნახვა","GTEX: განაცხადის სანახავად გამოიყენეთ ერთჯერადი ბმული (24 საათი): "+origin+"/track?token="+token);
  transaction(()=>{
   run("UPDATE guest_notification_attempts SET status='sent',provider_id=? WHERE id=?",provider,attempt);
   run("UPDATE tracking_notification_jobs SET status='sent',claim_id=NULL,lease_until=NULL,updated_at=? WHERE id=? AND claim_id=?",now(),id,claim);
  });
  return true;
 }catch{
  transaction(()=>{
   if(attemptId)run("UPDATE guest_notification_attempts SET status='failed' WHERE id=? AND status='pending'",attemptId);
   const retry=job.attempts<maxAttempts;
   run("UPDATE tracking_notification_jobs SET status=?,next_attempt_at=?,claim_id=NULL,lease_until=NULL,updated_at=? WHERE id=? AND claim_id=?",retry?"queued":"failed",Date.now()+(retry?retryDelays[job.attempts-1]:0),now(),id,claim);
  });
  // A provider may have accepted a request before a connection failure; keep its hashed link valid until expiry.
  return false;
 }
}

let running=false;
export async function processTrackingQueue() {
 if(running||!guestTrackingEnabled())return;
 running=true;
 try {
  const timestamp=Date.now();
  // Expired claims are ambiguous. Do not automatically resend after a worker crash.
  run("UPDATE tracking_notification_jobs SET status='failed',claim_id=NULL,lease_until=NULL,updated_at=? WHERE status='sending' AND lease_until<=?",now(),timestamp);
  const scope=local()?"":" AND a.is_test=0";
  const channels=(["sms","email"] as const).filter(channelReady);
  if(!channels.length)return;
  const due=rows<{id:string}>("SELECT j.id FROM tracking_notification_jobs j JOIN applications a ON a.id=j.application_id WHERE j.status='queued' AND j.next_attempt_at<=? AND j.channel IN ("+channels.map(()=>"?").join(",")+")"+scope+" ORDER BY j.next_attempt_at LIMIT 5",timestamp,...channels);
  for(const job of due)await processTrackingNotification(job.id);
 }finally{running=false;}
}
