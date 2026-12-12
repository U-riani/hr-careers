import { one,rows,run,now,transaction,AppError,getSettings } from "@/lib/gtex-db";
import { auditStatement,requireHR } from "@/lib/gtex-auth";
import { type AdminActor,type Template,dateText,formatTemplate } from "@/lib/gtex-model";
import { notificationEvents,notificationEvent,defaultNotificationText,unsupportedVariables,type NotificationEvent,type NotificationRule,type RuleChannel } from "@/lib/notification-rules";
import { candidateStatus } from "@/web/candidate-types";
import { trackingOrigin } from "./notifications";
import { z } from "zod";
type StoredRule={event:NotificationEvent;channel:RuleChannel;enabled:number;template_id:string|null};
export function notificationRule(event:NotificationEvent,channel:RuleChannel):NotificationRule{
 const stored=one<StoredRule>("SELECT * FROM recruitment_notification_rules WHERE event=? AND channel=?",event,channel);
 return {event,channel,enabled:stored?stored.enabled===1:true,template_id:stored?.template_id||null};
}
export function notificationRules(){
 return notificationEvents.flatMap(e=>(["email","sms"] as const).map(channel=>notificationRule(e.key,channel)));
}
function validateTemplate(t:Pick<Template,"channel"|"active"|"subject"|"body">,channel:RuleChannel){
 if(t.channel!==channel||t.active!==1||!t.body.trim()||(channel==="email"&&!t.subject.trim()))throw new AppError(400,"აირჩიეთ შესაბამისი არხის აქტიური და სრული შაბლონი.");
 if(unsupportedVariables(t.subject+"\n"+t.body).length)throw new AppError(400,"შაბლონში გამოყენებულია დაუშვებელი ცვლადი.");
}
export function assertTemplateRuleCompatibility(id:string,t:Pick<Template,"channel"|"active"|"subject"|"body">){
 const rules=rows<{channel:RuleChannel}>("SELECT channel FROM recruitment_notification_rules WHERE template_id=?",id);
 for(const r of rules)validateTemplate(t,r.channel);
}
export function saveNotificationRules(actor:AdminActor,input:unknown){
 requireHR(actor);
 const p=z.object({event:z.string(),email:z.object({enabled:z.boolean(),template_id:z.string().min(1).max(100).nullable()}),sms:z.object({enabled:z.boolean(),template_id:z.string().min(1).max(100).nullable()})}).safeParse(input);
 if(!p.success||!notificationEvents.some(e=>e.key===p.data.event))throw new AppError(400,"არასწორი შეტყობინების წესი.");
 const data=p.data,event=data.event as NotificationEvent;
 transaction(()=>{
  for(const channel of ["email","sms"] as const){
   const rule=data[channel];
   if(rule.template_id){
    const t=one<Template>("SELECT * FROM message_templates WHERE id=?",rule.template_id);
    if(!t)throw new AppError(400,"შაბლონი ვერ მოიძებნა.");
    validateTemplate(t,channel);
   }
   run("INSERT INTO recruitment_notification_rules(event,channel,enabled,template_id,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(event,channel) DO UPDATE SET enabled=excluded.enabled,template_id=excluded.template_id,updated_at=excluded.updated_at",event,channel,Number(rule.enabled),rule.template_id,now());
   if(!rule.enabled){
    if(event.startsWith("interview_"))run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE status='queued' AND kind=? AND channel=?",now(),event,channel);
    else run("UPDATE recruitment_notification_jobs SET status='cancelled',updated_at=? WHERE status='queued' AND kind='status' AND public_status=? AND channel=?",now(),candidateStatus(event),channel);
   }
  }
  auditStatement(actor,"update","notification_rule",event,"email="+data.email.enabled+"; sms="+data.sms.enabled)();
 });
 return {ok:true};
}
export function renderRecruitmentMessage(job:{application_id:string;kind:string;public_status:string;channel:RuleChannel;interview_id:string|null;reference:string}){
 const event=notificationEvent(job.kind,job.public_status);
 if(!event)return null;
 const rule=notificationRule(event,job.channel);
 if(!rule.enabled)return null;
 const t=rule.template_id?one<Template>("SELECT * FROM message_templates WHERE id=?",rule.template_id):null;
 if(rule.template_id&&!t)throw new Error("Notification template unavailable");
 if(t)validateTemplate(t,job.channel);
 const pattern=t||defaultNotificationText(event);
 const a=one<{full_name:string;position:string}>("SELECT a.full_name,v.title AS position FROM applications a JOIN vacancies v ON v.id=a.vacancy_id WHERE a.id=?",job.application_id);
 if(!a)throw new Error("Application unavailable");
 const interview=job.interview_id?one<{date_time:string;location:string;interviewer:string}>("SELECT date_time,location,interviewer FROM interviews WHERE id=? AND application_id=?",job.interview_id,job.application_id):event==="interview"||event==="invited"?one<{date_time:string;location:string;interviewer:string}>("SELECT date_time,location,interviewer FROM interviews WHERE application_id=? AND status='planned' ORDER BY date_time LIMIT 1",job.application_id):null;
 const settings=getSettings();
 const values={reference:job.reference,status:job.public_status,event:notificationEvents.find(e=>e.key===event)!.label,tracking_link:trackingOrigin()+"/track",position:a.position,name:a.full_name,interview_date:interview?dateText(interview.date_time,true):"დასაზუსტებელია",address:interview?.location||"დასაზუსტებელია",contact:interview?.interviewer||settings.recruitment_email||"",signature:settings.signature||"GTEX HR"};
 const subject=job.channel==="email"?formatTemplate(pattern.subject,values).trim():"";
 const body=formatTemplate(pattern.body,values).trim();
 if(!body||body.length>(job.channel==="sms"?500:5000)||(job.channel==="email"&&(!subject||subject.length>200||/[\r\n]/.test(subject))))throw new Error("Rendered notification exceeds allowed limits");
 return {subject,body};
}
