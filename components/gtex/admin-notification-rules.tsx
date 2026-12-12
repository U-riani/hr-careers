"use client";
import { useState } from "react";
import { Bell,Mail,MessageSquare } from "lucide-react";
import { notificationEvents,defaultNotificationText,unsupportedVariables,notificationVariables,type NotificationEvent,type RuleChannel,type NotificationRule } from "@/lib/notification-rules";
import { formatTemplate } from "@/lib/gtex-model";
import { type Overview,type Perform,Toggle,Dropdown } from "./admin-shared";
const example={reference:"GTX-A12B34C56D",status:"გასაუბრება დაგეგმილია",event:"გასაუბრების განახლება",tracking_link:"https://careers.example.com/track",position:"მოლარე-კონსულტანტი",name:"გიორგი",interview_date:"15 დეკ. 2026, 14:00",address:"თბილისი, ოფისი",contact:"GTEX HR",signature:"GTEX-ის HR გუნდი"};
function EventRule({event,d,perform}:{event:typeof notificationEvents[number];d:Overview;perform:Perform}){
 const current=(channel:RuleChannel):NotificationRule=>d.notificationRules.find(r=>r.event===event.key&&r.channel===channel)||{event:event.key,channel,enabled:true,template_id:null};
 const [draft,setDraft]=useState(()=>({email:current("email"),sms:current("sms")}));
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[expanded,setExpanded]=useState(false);
 const changed=(["email","sms"] as const).some(c=>draft[c].enabled!==current(c).enabled||draft[c].template_id!==current(c).template_id);
 const set=(channel:RuleChannel,p:Partial<NotificationRule>)=>setDraft(r=>({...r,[channel]:{...r[channel],...p}}));
 async function save(){
  setBusy(true);setError("");
  try{await perform("notification.rules.save",{event:event.key,email:draft.email,sms:draft.sms});}
  catch(e){setError(e instanceof Error?e.message:"შენახვა ვერ მოხერხდა.");}finally{setBusy(false);}
 }
 return <article className="admin-card stack">
 <div className="subheading"><div><h3>{event.label}</h3><p>{event.description}</p></div><button className="button secondary small" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"დახურვა":"წინასწარი ნახვა"}</button></div>
 <div className="notification-rule-channels">{(["email","sms"] as const).map(channel=>{
  const r=draft[channel],templates=d.templates.filter(t=>t.active===1&&t.channel===channel&&t.body.trim()&&(channel==="sms"||t.subject.trim())&&!unsupportedVariables(t.subject+"\n"+t.body).length),selected=d.templates.find(t=>t.id===r.template_id),pattern=selected||defaultNotificationText(event.key);
  const body=formatTemplate(pattern.body,{...example,event:event.label,status:event.label}),subject=formatTemplate(pattern.subject,{...example,event:event.label,status:event.label});
  return <div className="nested-card stack" key={channel}><div className="subheading"><strong>{channel==="email"?<Mail size={17}/>:<MessageSquare size={17}/>} {channel==="email"?"ელფოსტა":"SMS"}</strong><Toggle label="ავტომატური გაგზავნა" value={r.enabled} disabled={busy} onChange={v=>set(channel,{enabled:!!v})}/></div>
   <Dropdown label="შაბლონი" value={r.template_id||""} blank="სისტემური შაბლონი" options={templates.map(t=>({value:t.id,label:t.name}))} disabled={busy} onChange={v=>set(channel,{template_id:v||null})}/>
   {expanded&&<div className="stack"><small className="muted">მაგალითი · სატესტო მონაცემები</small>{channel==="email"&&<strong>{subject}</strong>}<p className="preserve-lines">{body}</p>{channel==="sms"&&<small>{body.length}/500 სიმბოლო</small>}{!r.enabled&&<small>გაგზავნა გამორთულია.</small>}</div>}
  </div>;
 })}</div>
 {error&&<p className="error-alert" role="alert">{error}</p>}
 <div className="inline-actions"><button className="button primary small" disabled={busy||!changed} onClick={save}>წესის შენახვა</button>{changed&&<button className="button secondary small" disabled={busy} onClick={()=>setDraft({email:current("email"),sms:current("sms")})}>გაუქმება</button>}</div>
 </article>;
}
export function NotificationRulesAdmin({overview:d,perform,onTemplates}:{overview:Overview;perform:Perform;onTemplates:()=>void}){
 return <div className="admin-section"><div className="section-heading"><div><h2>შეტყობინებების წესები</h2><p>მართეთ ავტომატური შეტყობინებების არხები და შაბლონები თითოეული მოვლენისთვის.</p></div><button className="button secondary" onClick={onTemplates}>შაბლონების მართვა</button></div>
 <div className="admin-card stack"><div className="info-banner"><Bell size={20}/>{d.recruitmentNotificationsEnabled?"ავტომატური გარე შეტყობინებები ჩართულია.":"ავტომატური გარე შეტყობინებები გამორთულია სერვერის კონფიგურაციაში."}</div><p>გაგზავნა შესაძლებელია მხოლოდ განაცხადში არჩეულ და დადასტურებულ არხებზე, კანდიდატის პარამეტრების გათვალისწინებით. წესის გამორთვა აუქმებს რიგში დარჩენილ შესაბამის შეტყობინებებს. ვებსაიტის შეტყობინებები, ვერიფიკაცია და განაცხადის ბმულები არ იცვლება.</p><small className="muted">შაბლონის ცვლადები: {notificationVariables.map(v=>"{"+v+"}").join(", ")}</small></div>
 {notificationEvents.map(event=><EventRule key={event.key+":"+JSON.stringify(d.notificationRules.filter(r=>r.event===event.key))} event={event} d={d} perform={perform}/>)}
 </div>;
}
