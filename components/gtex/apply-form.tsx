"use client";
import { useCandidate } from "@/web/candidate-context";
import { useState,useRef,useMemo,type FormEvent } from "react";
import { MapPin,CheckCircle2,FileUp,ShieldCheck,AlertCircle,X,Loader2 } from "lucide-react";
import { type Catalog,type Vacancy,type Settings,type Preference,type Location,locationIncludes,preferredWorksites,normalizePhone,SOURCES,EMPLOYMENT,SCHEDULES,label } from "@/lib/gtex-model";
export function ApplyForm({catalog:c,vacancy:v,settings,initialCity="",initialLocation=""}:{catalog:Catalog;vacancy:Vacancy;settings:Settings;initialCity?:string;initialLocation?:string}){
 const cities=c.cities.filter(city=>v.worksites.some(w=>w.city_id===city.id));
 const defaultCity=cities.some(x=>x.id===initialCity)?initialCity:cities.length===1?cities[0].id:"";
 function eligibleLocations(city:string){return c.locations.filter(l=>l.city_id===city&&v.worksites.some(w=>w.city_id===city&&locationIncludes(c.locations,l.id,w.location_id)));}
 function defaultLocations(city:string,preferred=""){const options=eligibleLocations(city);return options.some(l=>l.id===preferred)?[preferred]:options.length===1?[options[0].id]:options.length===0&&city?["all"]:[];}
 const [city,setCity]=useState(defaultCity),[selected,setSelected]=useState<string[]>(()=>defaultLocations(defaultCity,initialLocation)),[branches,setBranches]=useState<Record<string,string>>({});
 const candidate=useCandidate();
 const [name,setName]=useState(candidate?.full_name||""),[phone,setPhone]=useState(candidate?.phone||""),[email,setEmail]=useState(candidate?.email||""),[comment,setComment]=useState(""),[linkedin,setLinkedin]=useState(""),[source,setSource]=useState("website"),[answers,setAnswers]=useState<Record<string,string>>({}),[consent,setConsent]=useState(false),[honey,setHoney]=useState("");
 const [reuseCV,setReuseCV]=useState(false);
 const [cv,setCv]=useState<File|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[fieldError,setFieldError]=useState("");
 const tracking=settings.guest_tracking==="1";
 const [sms,setSms]=useState(false),[mail,setMail]=useState(false),[smsProof,setSmsProof]=useState({id:"",code:""}),[mailProof,setMailProof]=useState({id:"",code:""}),[codeBusy,setCodeBusy]=useState(false),[codeNotice,setCodeNotice]=useState("");
 async function requestCode(channel:"sms"|"email"){
  setCodeNotice("");setError("");setCodeBusy(true);
  try{const response=await fetch("/api/guest/code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({channel,destination:channel==="sms"?phone:email})});const data=await response.json() as {id?:string;error?:string};if(!response.ok||!data.id)throw new Error(data.error||"კოდი ვერ გაიგზავნა.");(channel==="sms"?setSmsProof:setMailProof)({id:data.id,code:""});setCodeNotice("დადასტურების კოდი გაიგზავნა.");}catch(e){setError(e instanceof Error?e.message:"კოდი ვერ გაიგზავნა.");}finally{setCodeBusy(false);}
 }
 const fileInput=useRef<HTMLInputElement>(null),token=useRef(""),errorRef=useRef<HTMLDivElement>(null);
 const locationOptions=eligibleLocations(city);
 const preferences:Preference[]=useMemo(()=>selected.map(l=>({city_id:city,location_id:l==="all"?null:l,preferred_branch_id:branches[l]||null})),[selected,city,branches]);
 function changeCity(value:string){setCity(value);setSelected(defaultLocations(value));setBranches({});}
 function toggleLocation(id:string){setSelected(old=>id==="all"?(old.includes("all")?[]:["all"]):old.includes(id)?old.filter(x=>x!==id):[...old.filter(x=>x!=="all"),id]);setBranches(old=>({...old,[id]:"",all:""}));}
 function pickFile(file:File|null){if(file)setReuseCV(false);setFieldError("");if(file&&(!/\.(pdf|docx?)$/i.test(file.name)||file.size>5*1024*1024)){setCv(null);setFieldError("CV უნდა იყოს PDF, DOC ან DOCX, მაქსიმუმ 5 MB.");if(fileInput.current)fileInput.current.value="";return;}setCv(file);}
 async function send(e:FormEvent){
  e.preventDefault();setError("");
  if(!normalizePhone(phone)){setError("მიუთითეთ სწორი ტელეფონის ნომერი (მაგ. 5XX XXX XXX).");return;}
  if(v.format!=="remote"&&(!city||!selected.length)){setError("აირჩიეთ ქალაქი და ერთი ან რამდენიმე სასურველი ლოკაცია.");return;}
  if(tracking&&(!sms&&!mail)){setError("აირჩიეთ შეტყობინების მინიმუმ ერთი მეთოდი.");return;}
  if(tracking&&((sms&&(!smsProof.id||!/^\d{6}$/.test(smsProof.code)))||(mail&&(!mailProof.id||!/^\d{6}$/.test(mailProof.code))))){setError("შეიყვანეთ არჩეული არხების დადასტურების კოდები.");return;}
  if(!consent){setError("გთხოვთ, გაეცნოთ პერსონალური მონაცემების დამუშავების ინფორმაციას.");return;}
  if(v.questions.some(q=>q.required&&!answers[q.id]?.trim())){setError("უპასუხეთ ყველა სავალდებულო კითხვას.");return;}
  setBusy(true);
  try{
   if(!token.current)token.current=crypto.randomUUID();
   const payload={profile_cv_version:reuseCV?settings.profile_cv_version:undefined,vacancy_id:v.id,full_name:name,phone,email,preferences:city?preferences:[],answers,comment,linkedin,source,consent,consent_version:settings.privacy_version,token:token.current,website:honey,notification_sms:sms,notification_email:mail,sms_proof:sms?smsProof:undefined,email_proof:mail?mailProof:undefined};
   const form=new FormData();form.append("payload",JSON.stringify(payload));if(cv)form.append("cv",cv);
   const response=await fetch("/api/apply",{method:"POST",body:form});const data=await response.json() as {error?:string;reference?:string;notificationFailed?:boolean};
   if(!response.ok||!data.reference)throw new Error(data.error||"განაცხადი ვერ გაიგზავნა.");
   window.location.assign("/application-success?ref="+encodeURIComponent(data.reference)+(data.notificationFailed?"&notification=failed":""));
  }catch(e){setError(e instanceof Error?e.message:"დაფიქსირდა შეცდომა.");setTimeout(()=>errorRef.current?.focus(),0);}finally{setBusy(false);}
 }
 return <form onSubmit={send} className="application-form">
  {candidate?<div className="info-banner">განაცხადი შეინახება შენს პროფილში.</div>:<div className="info-banner">შეგიძლია განაცხადი რეგისტრაციის გარეშე გააგზავნო, ან <a href="/login">შეხვიდე ანგარიშში</a>.</div>}
  <section className="form-card"><div className="form-section-heading"><span className="form-step"><MapPin size={21}/></span><div><h2>სასურველი სამუშაო ლოკაცია</h2><p>აირჩიე შენთვის მოსახერხებელი მდებარეობა.</p></div></div>
   {v.format==="remote"&&!cities.length?<div className="info-banner"><CheckCircle2 size={20}/> ეს ვაკანსია დისტანციურია — ლოკაციის არჩევა საჭირო არ არის.</div>:<>
    <label className="field"><span>ქალაქი {v.format!=="remote"&&<b className="required">*</b>}</span><select value={city} onChange={e=>changeCity(e.target.value)} required={v.format!=="remote"}><option value="">აირჩიე ქალაქი</option>{cities.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    {city&&<><label className="field-label">სასურველი ლოკაცია {v.format!=="remote"&&<b className="required">*</b>}</label><div className="apply-location-options"><button type="button" aria-pressed={selected.includes("all")} className={"application-location "+(selected.includes("all")?"chosen":"")} onClick={()=>toggleLocation("all")}><span className="check-box">{selected.includes("all")?"✓":""}</span><span>ნებისმიერი აქტიური ლოკაცია ქალაქში</span></button>
      {locationOptions.map(l=><button key={l.id} type="button" aria-pressed={selected.includes(l.id)} className={"application-location "+(selected.includes(l.id)?"chosen":"")} onClick={()=>toggleLocation(l.id)}><span className="check-box">{selected.includes(l.id)?"✓":""}</span><span>{l.name}</span></button>)}</div>
      {!locationOptions.length&&<p className="muted small-text">ზუსტი სამუშაო ლოკაცია დამსაქმებელთან დაზუსტდება.</p>}
      {selected.map(l=>{const options=[...new Set(preferredWorksites(c,v,{city_id:city,location_id:l==="all"?null:l,preferred_branch_id:null}).map(w=>w.branch_id).filter(Boolean))];const labelText=l==="all"?"ქალაქი":c.locations.find(x=>x.id===l)?.name;return options.length>0?<label className="field optional-branch" key={l}><span>{labelText} · კონკრეტული ფილიალი <small>არასავალდებულო</small></span><select value={branches[l]||""} onChange={e=>setBranches(old=>({...old,[l]:e.target.value}))}><option value="">ნებისმიერი შესაბამისი ფილიალი</option>{options.map(bId=>{const b=c.branches.find(b=>b.id===bId);return b?<option key={b.id} value={b.id}>{b.name}{b.address?" · "+b.address:""}</option>:null})}</select></label>:null;})}
      <div className="info-banner"><CheckCircle2 size={19}/> შეგიძლია განაცხადი კონკრეტული ბრენდის არჩევის გარეშე გააკეთო.</div></>}
   </>}
  </section>
  <section className="form-card"><div className="form-section-heading"><span className="form-step">2</span><div><h2>საკონტაქტო ინფორმაცია</h2><p>დაგიკავშირდებით თქვენ მიერ მითითებულ ნომერზე.</p></div></div><div className="form-grid">
   <label className="field span-2"><span>სახელი და გვარი <b className="required">*</b></span><input required autoComplete="name" minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="სახელი გვარი"/></label>
   <label className="field"><span>ტელეფონის ნომერი <b className="required">*</b></span><input required type="tel" inputMode="tel" autoComplete="tel" value={phone} maxLength={30} onChange={e=>{setPhone(e.target.value);setSmsProof({id:"",code:""});}} placeholder="5XX XXX XXX"/></label>
   <label className="field"><span>ელფოსტა {tracking&&mail?<b className="required">*</b>:<small>არასავალდებულო</small>}</span><input required={tracking&&mail} type="email" autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);setMailProof({id:"",code:""});}} placeholder="example@email.ge"/></label>
  </div></section>
  {tracking&&<section className="form-card stack"><h2>შეტყობინებების მიღება</h2><p>აირჩიეთ მინიმუმ ერთი მეთოდი და დაადასტურეთ საკონტაქტო ინფორმაცია.</p>
    <label className="check-label"><input type="checkbox" checked={sms} disabled={settings.sms_ready!=="1"} onChange={e=>setSms(e.target.checked)}/> SMS</label>
    {sms&&<><button type="button" className="button secondary" disabled={codeBusy||!normalizePhone(phone)} onClick={()=>requestCode("sms")}>SMS კოდის გაგზავნა</button>{smsProof.id&&<label className="field"><span>SMS კოდი</span><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="[0-9]{6}" value={smsProof.code} onChange={e=>setSmsProof(p=>({...p,code:e.target.value}))}/></label>}</>}
    <label className="check-label"><input type="checkbox" checked={mail} disabled={settings.email_ready!=="1"} onChange={e=>setMail(e.target.checked)}/> ელფოსტა</label>
    {mail&&<><button type="button" className="button secondary" disabled={codeBusy||!email.trim()} onClick={()=>requestCode("email")}>ელფოსტის კოდის გაგზავნა</button>{mailProof.id&&<label className="field"><span>ელფოსტის კოდი</span><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="[0-9]{6}" value={mailProof.code} onChange={e=>setMailProof(p=>({...p,code:e.target.value}))}/></label>}</>}
    {codeNotice&&<p role="status" className="info-banner">{codeNotice}</p>}
  </section>}
  {v.questions.length>0&&<section className="form-card"><div className="form-section-heading"><span className="form-step">3</span><div><h2>რამდენიმე მოკლე კითხვა</h2><p>გაგვაცანი შენი გამოცდილება და შესაძლებლობები.</p></div></div><div className="questions-list">{v.questions.map((q,i)=><fieldset key={q.id} className="question"><legend>{q.prompt} {q.required?<b className="required">*</b>:<small> არასავალდებულო</small>}</legend>{q.type==="yesno"?<div className="radio-buttons">{[["yes","კი"],["no","არა"]].map(([key,text])=><label key={key} className={answers[q.id]===key?"selected":""}><input required={!!q.required} type="radio" name={"question-"+i} checked={answers[q.id]===key} value={key} onChange={()=>setAnswers(a=>({...a,[q.id]:key}))}/>{text}</label>)}</div>:<textarea required={!!q.required} maxLength={700} rows={3} value={answers[q.id]||""} onChange={e=>setAnswers(a=>({...a,[q.id]:e.target.value}))}/>}</fieldset>)}</div></section>}
  <section className="form-card"><div className="form-section-heading"><span className="form-step"><FileUp size={20}/></span><div><h2>დამატებითი ინფორმაცია</h2><p>ყველა ველი არასავალდებულოა.</p></div></div>
  {candidate&&settings.profile_cv_version&&<label className="check-label"><input type="checkbox" checked={reuseCV} onChange={e=>{setReuseCV(e.target.checked);if(e.target.checked){setCv(null);if(fileInput.current)fileInput.current.value="";}}}/>პროფილის CV-ის გამოყენება: {settings.profile_cv_name}</label>}<label className="upload-box" htmlFor="cv-file"><FileUp size={29}/><span><strong>{cv?cv.name:"ატვირთე CV, სურვილის შემთხვევაში"}</strong><small>{cv?Math.round(cv.size/1024)+" KB":"PDF, DOC ან DOCX · მაქს. 5 MB"}</small></span><span className="button secondary small">{cv?"შეცვლა":"ფაილის არჩევა"}</span></label><input id="cv-file" className="visually-hidden" ref={fileInput} type="file" accept=".pdf,.doc,.docx" onChange={e=>pickFile(e.target.files?.[0]||null)}/>{cv&&<button type="button" className="button text-button" onClick={()=>{pickFile(null);if(fileInput.current)fileInput.current.value="";}}><X size={15}/>ფაილის მოცილება</button>}{fieldError&&<div className="error-alert">{fieldError}</div>}
  <div className="form-grid"><label className="field span-2"><span>საიდან გაიგე ვაკანსიის შესახებ?</span><select value={source} onChange={e=>setSource(e.target.value)}>{Object.entries(SOURCES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{!!v.linkedin_enabled&&<label className="field span-2"><span>LinkedIn</span><input value={linkedin} onChange={e=>setLinkedin(e.target.value)} maxLength={400}/></label>}<label className="field span-2"><span>კომენტარი</span><textarea rows={3} maxLength={1000} value={comment} onChange={e=>setComment(e.target.value)} placeholder="თუ გსურს, მოგვწერე დამატებითი ინფორმაცია"/></label></div>
  </section>
  <div className="form-card consent-card"><div className="notice-icon"><ShieldCheck size={22}/></div><div><h3>პერსონალური მონაცემების დაცვა</h3><p>GTEX გამოიყენებს შენ მიერ მოწოდებულ ინფორმაციას დასაქმების მიზნებისთვის. შენახვის ვადა: {settings.retention_days||"365"} დღე. <a href="/privacy" target="_blank" rel="noreferrer">დეტალური ინფორმაცია</a>.</p><label className="check-label"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/><span>გავეცანი პერსონალური მონაცემების დამუშავების შესახებ ინფორმაციას. <b className="required">*</b></span></label></div></div>
  <div className="honeypot" aria-hidden="true"><label>ვებგვერდი<input tabIndex={-1} autoComplete="off" value={honey} onChange={e=>setHoney(e.target.value)}/></label></div>
  {error&&<div ref={errorRef} tabIndex={-1} role="alert" className="error-alert"><AlertCircle size={20}/>{error}</div>}
  <button className="button primary big full-width" type="submit" disabled={busy}>{busy?<><Loader2 className="spin" size={20}/> განაცხადის გაგზავნა...</>:"განაცხადის გაგზავნა"}</button><p className="form-footnote">გამოგზავნის შემდეგ მიიღებ განაცხადის ნომერს.</p>
 </form>;
}
