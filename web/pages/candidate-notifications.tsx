import { useState } from "react";
import { Bell, Check, CheckCheck, Mail, MessageSquare } from "lucide-react";
import type { CandidateNotificationInbox } from "../candidate-types";

async function send(path:string,data:unknown){
 const response=await fetch("/api/candidate/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 const body=await response.json();
 if(!response.ok)throw new Error(body.error||"დაფიქსირდა შეცდომა.");
}
export function CandidateInbox({inbox}:{inbox:CandidateNotificationInbox}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function read(id?:string){
  setBusy(true);setError("");
  try{await send("notifications/read",id?{id}:{all:true});window.location.assign("/profile/notifications");}
  catch(e){setError(e instanceof Error?e.message:"დაფიქსირდა შეცდომა.");}finally{setBusy(false);}
 }
 return <section className="stack candidate-notifications">
  <div className="subheading"><div><h2>შეტყობინებები</h2><p className="muted">წაუკითხავი: {inbox.unread}</p></div>{inbox.unread>0&&<button className="button secondary" disabled={busy} onClick={()=>read()}><CheckCheck size={18}/>ყველას წაკითხულად მონიშვნა</button>}</div>
  {error&&<p className="error-alert" role="alert">{error}</p>}
  {!inbox.items.length&&<div className="form-card stack"><Bell size={26}/><p>შეტყობინებები ჯერ არ გაქვს.</p></div>}
  {inbox.items.map(n=><article key={n.id} className={"form-card candidate-notification "+(!n.read_at?"unread":"")}>
   <div className="candidate-notification-icon"><Bell size={21}/></div><div className="stack"><div><strong>{n.vacancy}</strong>{!n.read_at&&<span className="candidate-unread-label">ახალი</span>}<p className="muted small-text">{n.reference} · {new Intl.DateTimeFormat("ka-GE",{timeZone:"Asia/Tbilisi",dateStyle:"medium",timeStyle:"short"}).format(new Date(n.created_at))}</p></div><p>{n.public_status}</p><div className="cv-actions"><a className="button secondary" href={"/profile/applications?ref="+encodeURIComponent(n.reference)}>განაცხადის ნახვა</a>{!n.read_at&&<button className="button text-button" disabled={busy} onClick={()=>read(n.id)}><Check size={18}/>წაკითხულად მონიშვნა</button>}</div></div>
  </article>)}
  {inbox.items.length===100&&<p className="muted small-text">ნაჩვენებია ბოლო 100 შეტყობინება.</p>}
 </section>;
}
export function CandidatePreferences({inbox}:{inbox:CandidateNotificationInbox}){
 const [preferences,setPreferences]=useState(inbox.preferences),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 async function save(){
  setBusy(true);setError("");setNotice("");
  try{await send("notification-preferences",preferences);setNotice("პარამეტრები შენახულია.");}catch(e){setError(e instanceof Error?e.message:"დაფიქსირდა შეცდომა.");}finally{setBusy(false);}
 }
 return <section className="form-card stack candidate-profile-card"><h2>შეტყობინებების პარამეტრები</h2><p>აირჩიე, როგორ მიიღო განაცხადის სტატუსის განახლებები. შეტყობინებები გაიგზავნება მხოლოდ განაცხადში არჩეულ და დადასტურებულ არხებზე.</p>
  <label className="candidate-preference"><Mail size={22}/><span><strong>ელფოსტა</strong><small>სტატუსის ცვლილებები ელფოსტით</small></span><input type="checkbox" checked={preferences.email} disabled={busy} onChange={e=>{setPreferences(p=>({...p,email:e.target.checked}));setNotice("");}}/></label>
  <label className="candidate-preference"><MessageSquare size={22}/><span><strong>SMS</strong><small>სტატუსის ცვლილებები SMS-ით</small></span><input type="checkbox" checked={preferences.sms} disabled={busy} onChange={e=>{setPreferences(p=>({...p,sms:e.target.checked}));setNotice("");}}/></label>
  <div className="info-banner"><Bell size={20}/>ვებსაიტის შეტყობინებები ყოველთვის ხელმისაწვდომია. ვერიფიკაციის კოდები, პაროლის აღდგენა და მოთხოვნილი განაცხადის ბმულები ამ პარამეტრებით არ იზღუდება.</div>
  {error&&<p role="alert" className="error-alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <button className="button primary" disabled={busy} onClick={save}>პარამეტრების შენახვა</button>
 </section>;
}
