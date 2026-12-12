import { useState, type FormEvent } from "react";
import { UserRound, ClipboardList, LockKeyhole, Mail, Bell, Settings2, LayoutDashboard, Bookmark, FileText } from "lucide-react";
import { CVAttachment } from "@/components/gtex/cv-attachment";
import { PublicFrame } from "@/components/gtex/public-shell";
import { type CandidateProfile, type CandidateApplication, type CandidateNotificationInbox, type CandidateWorkspace } from "../candidate-types";

import { CandidateOverview, SavedVacancies, ProfileCV, ApplicationProgress, ClaimGuest, CandidateSecurity } from "./candidate-workspace";
import { CandidateInbox, CandidatePreferences } from "./candidate-notifications";

async function post(path:string,data:unknown) {
 const response=await fetch("/api/candidate/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 const result=await response.json() as {ok?:boolean;id?:string;error?:string};
 if(!response.ok)throw new Error(result.error||"დაფიქსირდა შეცდომა.");
 return result;
}
export function CandidateAuth({mode,email,consentVersion,emailReady}:{mode:"login"|"register"|"reset";email:string;consentVersion:string;emailReady:boolean}) {
 const [address,setAddress]=useState(""),[name,setName]=useState(""),[phone,setPhone]=useState(""),[password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[consent,setConsent]=useState(false);
 const [proof,setProof]=useState({id:"",code:""}),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const needsCode=mode!=="login",register=mode==="register";
 const heading=register?"რეგისტრაცია":mode==="reset"?"პაროლის აღდგენა":"შესვლა";
 async function code(){
  setBusy(true);setError("");setNotice("");
  try{const res=await post(register?"register-code":"reset-code",{channel:"email",destination:address});if(!res.id)throw Error("კოდი ვერ გაიგზავნა.");setProof({id:res.id,code:""});setNotice("დადასტურების კოდი გამოგზავნილია ელფოსტაზე.");}
  catch(e){setError(e instanceof Error?e.message:"დაფიქსირდა შეცდომა.");}finally{setBusy(false);}
 }
 async function submit(e:FormEvent){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{await post(mode,{email:address,password,confirm,full_name:name,phone,consent,consent_version:consentVersion,proof});window.location.assign(mode==="reset"?"/login":"/profile");}
  catch(e){setError(e instanceof Error?e.message:"დაფიქსირდა შეცდომა.");}finally{setBusy(false);}
 }
 return <PublicFrame email={email}><div className="container success-page"><div className="success-card candidate-auth">
  <div className="empty-icon">{register?<UserRound size={30}/>:<LockKeyhole size={30}/>}</div>
  <h1>{heading}</h1><p>{register?"შექმენი შენი კარიერული სივრცე.":mode==="reset"?"დაადასტურე ელფოსტა და შექმენი ახალი პაროლი.":"კეთილი იყოს შენი დაბრუნება."}</p>
  <form className="stack login-form" onSubmit={submit}>
   {register&&<><label className="field"><span>სახელი და გვარი *</span><input autoComplete="name" required minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label className="field"><span>ტელეფონი (არასავალდებულო)</span><input type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)}/></label></>}
   <label className="field"><span>ელფოსტა *</span><input type="email" autoComplete="username" required maxLength={200} value={address} onChange={e=>{setAddress(e.target.value);setProof({id:"",code:""});setNotice("");}}/></label>
   {needsCode&&<><button className="button secondary" type="button" disabled={busy||!emailReady||!address.trim()} onClick={code}><Mail size={17}/>კოდის გაგზავნა</button>{!emailReady&&<p className="muted small-text">ელფოსტის სერვისი ჯერ მიუწვდომელია.</p>}{proof.id&&<label className="field"><span>დადასტურების კოდი *</span><input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={proof.code} onChange={e=>setProof(p=>({...p,code:e.target.value}))}/></label>}</>}
   <label className="field"><span>პაროლი *</span><input type="password" required autoComplete={needsCode?"new-password":"current-password"} minLength={needsCode?14:1} maxLength={256} value={password} onChange={e=>setPassword(e.target.value)}/></label>
   {needsCode&&<><small className="muted">მინიმუმ 14 სიმბოლო.</small><label className="field"><span>გაიმეორე პაროლი *</span><input type="password" required minLength={14} maxLength={256} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label></>}
   {register&&<label className="check-label"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>გავეცანი <a href="/privacy" target="_blank" rel="noreferrer">მონაცემთა დაცვის ინფორმაციას</a>.</span></label>}
   {error&&<p className="error-alert" role="alert">{error}</p>}{notice&&<p role="status" className="info-banner">{notice}</p>}
   <button type="submit" className="button primary" disabled={busy||(needsCode&&(!proof.id||proof.code.length!==6))}>{heading}</button>
  </form>
  <div className="candidate-auth-links">{mode==="login"?<><a href="/forgot-password">დაგავიწყდა პაროლი?</a><a href="/register">რეგისტრაცია</a></>:<a href="/login">შესვლა</a>}<a href="/vacancies">ვაკანსიების ნახვა</a></div>
 </div></div></PublicFrame>;
}

export function CandidateProfilePage({profile,applications,email,privacyEmail=email,inbox,workspace,selectedReference="",initialTab="profile",saved=false}:{profile:CandidateProfile;applications:CandidateApplication[];email:string;privacyEmail?:string;inbox:CandidateNotificationInbox;workspace:CandidateWorkspace;selectedReference?:string;initialTab?:"overview"|"profile"|"applications"|"notifications"|"preferences"|"cv"|"saved";saved?:boolean}) {
 const [tab,setTab]=useState(initialTab),[name,setName]=useState(profile.full_name),[phone,setPhone]=useState(profile.phone),[busy,setBusy]=useState(false),[notice,setNotice]=useState(saved?"ცვლილებები შენახულია.":""),[error,setError]=useState("");
 async function save(e:FormEvent){
  e.preventDefault();setBusy(true);setNotice("");setError("");
  try{await post("profile",{full_name:name,phone});window.location.assign("/profile/details?saved=1");}catch(e){setError(e instanceof Error?e.message:"დაფიქსირდა შეცდომა.");}finally{setBusy(false);}
 }
 return <PublicFrame email={email}><div className="container candidate-dashboard">
  <header className="candidate-dashboard-heading"><div><span className="eyebrow-mini red-text">ჩემი კარიერული სივრცე</span><h1>გამარჯობა, {profile.full_name}!</h1><p className="muted">მართე შენი პროფილი და განაცხადები.</p></div><form action="/api/candidate/logout" method="post"><button className="button secondary" type="submit">გასვლა</button></form></header>
  <div className="candidate-tabs"><a className={"button "+(tab==="overview"?"primary":"secondary")} href="/profile"><LayoutDashboard size={18}/>მიმოხილვა</a><button type="button" className={"button "+(tab==="profile"?"primary":"secondary")} onClick={()=>setTab("profile")}><UserRound size={18}/>ჩემი პროფილი</button><button type="button" className={"button "+(tab==="applications"?"primary":"secondary")} onClick={()=>setTab("applications")}><ClipboardList size={18}/>ჩემი განაცხადები ({applications.length})</button><a className={"button "+(tab==="cv"?"primary":"secondary")} href="/profile/cv"><FileText size={18}/>ჩემი CV</a><a className={"button "+(tab==="saved"?"primary":"secondary")} href="/profile/saved"><Bookmark size={18}/>შენახული</a><a className={"button "+(tab==="notifications"?"primary":"secondary")} href="/profile/notifications"><Bell size={18}/>შეტყობინებები{inbox.unread>0?" ("+inbox.unread+")":""}</a><a className={"button "+(tab==="preferences"?"primary":"secondary")} href="/profile/preferences"><Settings2 size={18}/>პარამეტრები</a></div>
  {tab==="overview"?<CandidateOverview applications={applications} inbox={inbox} workspace={workspace}/>:tab==="cv"?<ProfileCV workspace={workspace}/>:tab==="saved"?<SavedVacancies workspace={workspace}/>:tab==="notifications"?<CandidateInbox inbox={inbox}/>:tab==="preferences"?<div className="stack"><CandidatePreferences inbox={inbox}/><CandidateSecurity privacyEmail={privacyEmail}/></div>:tab==="profile"?<section className="form-card stack candidate-profile-card"><h2>პერსონალური ინფორმაცია</h2><form className="stack" onSubmit={save}>
   <label className="field"><span>სახელი და გვარი *</span><input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label>
   <label className="field"><span>დადასტურებული ელფოსტა</span><input readOnly value={profile.email}/></label>
   <label className="field"><span>ტელეფონი</span><input type="tel" maxLength={30} autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
   {error&&<p className="error-alert" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   <button type="submit" className="button primary" disabled={busy}>შენახვა</button>
  </form><a href="/forgot-password">პაროლის შეცვლა / აღდგენა</a></section>:<section className="stack">
   <h2>ჩემი განაცხადები</h2>
   {!applications.length&&<div className="form-card stack"><p>ჯერ არ გაქვს ამ ანგარიშით გაგზავნილი განაცხადი.</p><a className="button primary" href="/vacancies">ვაკანსიების ნახვა</a></div>}
   {applications.map(a=>{const {snapshot:s,status}=a;return <details key={s.reference} open={selectedReference===s.reference||undefined} className="form-card candidate-application"><summary><div><strong>{s.vacancy}</strong><p className="muted small-text">{s.reference} · {s.applied_at.slice(0,10)}</p></div><span className="candidate-status">{status}</span></summary><div className="stack candidate-application-data"><ApplicationProgress application={a}/><h3>გაგზავნილი ინფორმაცია</h3><p>{s.full_name} · {s.phone} · {s.email}</p>{s.preferences.map((p,i)=><p key={i}>{[p.city_name,p.location_name,p.branch_name].filter(Boolean).join(" · ")}</p>)}{s.answers.map((a,i)=><div key={i}><strong>{a.prompt}</strong><p>{a.answer==="yes"?"კი":a.answer==="no"?"არა":a.answer||"—"}</p></div>)}{s.comment&&<p>კომენტარი: {s.comment}</p>}{s.linkedin&&<p>LinkedIn: {s.linkedin}</p>}{s.cv&&<CVAttachment name={s.cv} reference={s.reference} scope="candidate"/>}</div></details>;})}
   <ClaimGuest/><p className="muted">სტუმრის რეჟიმში გაგზავნილი განაცხადებისთვის გამოიყენე მიღებული ბმული ან <a href="/track">განაცხადის მოძებნა</a>.</p>
  </section>}
 </div></PublicFrame>;
}
