import { useState,type FormEvent } from "react";
import { Bookmark,FileText,Download,Eye,ClipboardList,Bell } from "lucide-react";
import type { CandidateWorkspace,CandidateApplication,CandidateNotificationInbox } from "../candidate-types";
import { dateText } from "@/lib/gtex-model";

async function action(route:string,data:unknown){
 const form=data instanceof FormData;
 const r=await fetch("/api/candidate/workspace/"+route,{method:"POST",...(form?{}:{headers:{"Content-Type":"application/json"}}),body:form?data:JSON.stringify(data)});
 const body=await r.json();if(!r.ok)throw Error(body.error||"დაფიქსირდა შეცდომა.");
}
export function SaveVacancy({id,saved}:{id:string;saved:boolean}){
 const [value,setValue]=useState(saved),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function toggle(){setBusy(true);setError("");try{await action("save-vacancy",{id,saved:!value});setValue(!value);}catch(e){setError(String(e instanceof Error?e.message:e));}finally{setBusy(false);}}
 return <div className="stack"><button type="button" className="button secondary" aria-pressed={value} disabled={busy} onClick={toggle}><Bookmark size={17} fill={value?"currentColor":"none"}/>{value?"შენახულია":"ვაკანსიის შენახვა"}</button>{error&&<small role="alert">{error}</small>}</div>;
}
export function SavedVacancies({workspace}:{workspace:CandidateWorkspace}){
 return <section className="stack"><h2>შენახული ვაკანსიები</h2>{!workspace.saved.length&&<p>შენახული ვაკანსიები არ გაქვს.</p>}{workspace.saved.map(v=><article className="form-card stack" key={v.id}><h3>{v.title}</h3><p className="muted">{v.active?"აქტიური":"აღარ არის აქტიური"}</p><div className="cv-actions">{v.active&&<a className="button primary" href={"/vacancies/"+encodeURIComponent(v.slug)}>ვაკანსიის ნახვა</a>}<SaveVacancy id={v.id} saved={true}/></div></article>)}<a href="/vacancies">ყველა ვაკანსია</a></section>;
}
export function ProfileCV({workspace}:{workspace:CandidateWorkspace}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const cv=workspace.cv,query="ref="+encodeURIComponent(cv?.version_id||"");
 async function upload(e:FormEvent){e.preventDefault();if(!file)return;setBusy(true);setError("");try{const form=new FormData();form.append("cv",file);await action("cv",form);window.location.assign("/profile/cv");}catch(e){setError(e instanceof Error?e.message:"შეცდომა");}finally{setBusy(false);}}
 async function remove(){if(!window.confirm("წავშალოთ პროფილის CV? გაგზავნილ განაცხადებზე ფაილები უცვლელი დარჩება."))return;setBusy(true);try{await action("cv-delete",{confirmed:true});window.location.assign("/profile/cv");}catch(e){setError(e instanceof Error?e.message:"შეცდომა");}finally{setBusy(false);}}
 return <section className="form-card stack candidate-profile-card"><h2>ჩემი CV</h2><p>შეინახე CV და გამოიყენე შემდეგ განაცხადებში. უკვე გაგზავნილი ფაილები არ შეიცვლება.</p>{cv&&<><p className="cv-filename"><FileText size={20}/>{cv.original_name}</p><div className="cv-actions">{cv.mime==="application/pdf"&&<a className="button secondary" href={"/cv-preview?scope=profile&"+query}><Eye size={18}/>ნახვა</a>}<a className="button secondary" href={"/api/profile/cv?"+query}><Download size={18}/>ჩამოტვირთვა</a><button className="button secondary" disabled={busy} onClick={remove}>წაშლა</button></div></>}<form className="stack" onSubmit={upload}><label className="field"><span>PDF, DOC, DOCX · მაქს. 5 MB</span><input type="file" accept=".pdf,.doc,.docx" onChange={e=>setFile(e.target.files?.[0]||null)} required/></label><button className="button primary" disabled={busy||!file}>{cv?"CV-ის შეცვლა":"CV-ის ატვირთვა"}</button></form>{error&&<p className="error-alert" role="alert">{error}</p>}</section>;
}
export function CandidateOverview({applications,inbox,workspace}:{applications:CandidateApplication[];inbox:CandidateNotificationInbox;workspace:CandidateWorkspace}){
 return <section className="stack"><h2>მიმოხილვა</h2><div className="candidate-overview-grid">{[{title:"ჩემი განაცხადები",count:applications.length,url:"/profile/applications",Icon:ClipboardList},{title:"შენახული ვაკანსიები",count:workspace.saved.length,url:"/profile/saved",Icon:Bookmark},{title:"წაუკითხავი შეტყობინებები",count:inbox.unread,url:"/profile/notifications",Icon:Bell}].map(x=><a className="form-card stack" href={x.url} key={x.url}><x.Icon size={22}/><strong>{x.count}</strong><span>{x.title}</span></a>)}</div><a className="button secondary" href="/profile/cv">{workspace.cv?"ჩემი CV-ის მართვა":"CV-ის ატვირთვა"}</a><a className="button primary" href="/vacancies">ვაკანსიების ნახვა</a></section>;
}
export function ApplicationProgress({application:a}:{application:CandidateApplication}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function withdraw(){if(!window.confirm("დარწმუნებული ხარ, რომ გსურს განაცხადის გაუქმება?"))return;setBusy(true);try{await action("withdraw",{reference:a.snapshot.reference,confirmed:true});window.location.assign("/profile/applications?ref="+encodeURIComponent(a.snapshot.reference));}catch(e){setError(e instanceof Error?e.message:"შეცდომა");}finally{setBusy(false);}}
 return <div className="stack"><h3>განაცხადის ისტორია</h3><div className="timeline-list">{a.timeline?.map((h,i)=><article key={i}><span className="timeline-dot"/><div><strong>{h.status}</strong><small>{dateText(h.at,true)}</small></div></article>)}</div>{!!a.interviews?.length&&<><h3>გასაუბრებები</h3>{a.interviews.map((i,k)=><p key={k}>{dateText(i.date_time,true)} · {i.location} · {i.status==="planned"?"დაგეგმილია":"გაუქმებულია"}</p>)}</>}{a.canWithdraw&&<button type="button" className="button secondary" disabled={busy} onClick={withdraw}>განაცხადის გაუქმება</button>}{error&&<p role="alert" className="error-alert">{error}</p>}</div>;
}
export function ClaimGuest(){
 const [reference,setReference]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function claim(e:FormEvent){e.preventDefault();if(!window.confirm("დავაკავშიროთ ეს განაცხადი შენს ანგარიშთან?"))return;setBusy(true);try{await action("claim",{reference:reference.trim().toUpperCase(),confirmed:true});window.location.assign("/profile/applications?ref="+encodeURIComponent(reference.trim().toUpperCase()));}catch(e){setError(e instanceof Error?e.message:"შეცდომა");}finally{setBusy(false);}}
 return <form className="form-card stack" onSubmit={claim}><h3>სტუმრის განაცხადის დაკავშირება</h3><p>ჯერ გახსენი მოქმედი განაცხადის ბმული იმავე ბრაუზერში. განაცხადში დადასტურებული ელფოსტა უნდა ემთხვეოდეს ანგარიშის ელფოსტას.</p><label className="field"><span>განაცხადის ნომერი</span><input required maxLength={14} placeholder="GTX-XXXXXXXXXX" value={reference} onChange={e=>setReference(e.target.value)}/></label><button className="button secondary" disabled={busy}>განაცხადის დაკავშირება</button>{error&&<p role="alert" className="error-alert">{error}</p>}<a href="/track">განაცხადის მოძებნა</a></form>;
}
