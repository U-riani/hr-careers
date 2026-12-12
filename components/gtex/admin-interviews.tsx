import { useEffect,useState } from "react";
import { CalendarDays } from "lucide-react";
import { request,Dropdown,TextField,Loading } from "./admin-shared";
import { dateText } from "@/lib/gtex-model";

type Interview={id:string;application_id:string;date_time:string;location:string;interviewer:string;status:string;candidate_response:string;reference:string;full_name:string;vacancy_title:string;is_test:number};
const statusLabels:Record<string,string>={planned:"დაგეგმილი",completed:"ჩატარებული",cancelled:"გაუქმებული",no_show:"არ გამოცხადდა"};
const dateKey=(d:Date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tbilisi",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
export function InterviewCalendar({navigate}:{navigate:(reference:string)=>void}){
 const [from,setFrom]=useState(dateKey(new Date())),[to,setTo]=useState(dateKey(new Date(Date.now()+30*86400_000))),[status,setStatus]=useState("planned"),[items,setItems]=useState<Interview[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;setBusy(true);setError("");
  request<Interview[]>("/api/admin?"+new URLSearchParams({view:"interviews",from,to,status})).then(rows=>{if(active)setItems(rows);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
  return()=>{active=false;};
 },[from,to,status]);
 const groups=Object.entries(items.reduce<Record<string,Interview[]>>((acc,i)=>{const key=dateKey(new Date(i.date_time));(acc[key]||=[]).push(i);return acc;},{}));
 return <div className="admin-section"><div className="section-heading"><div><h2>გასაუბრებების განრიგი</h2><p>თარიღის მიხედვით დაჯგუფებული გასაუბრებები · თბილისის დრო</p></div></div><div className="admin-card"><div className="form-grid"><TextField label="თარიღიდან" type="date" value={from} onChange={setFrom}/><TextField label="თარიღამდე" type="date" value={to} onChange={setTo}/><Dropdown label="სტატუსი" value={status} onChange={setStatus} blank="ყველა" options={Object.entries(statusLabels).map(([value,label])=>({value,label}))}/></div></div>{busy?<Loading/>:error?<p className="error-alert" role="alert">{error}</p>:!items.length?<div className="admin-card">გასაუბრებები არ მოიძებნა.</div>:groups.map(([date,list])=><section className="admin-card stack" key={date}><h3>{date}</h3>{list.map(i=><article className="nested-card" key={i.id}><div className="subheading"><div><strong><CalendarDays size={17}/> {dateText(i.date_time,true)} · {i.full_name}</strong><p>{i.vacancy_title} · {i.location}</p><small>{i.interviewer||"—"} · {statusLabels[i.status]}{i.candidate_response?" · "+(i.candidate_response==="confirmed"?"დადასტურებულია":"უარი"):""}{i.is_test===1?" · სატესტო":""}</small></div><button className="button secondary small" onClick={()=>navigate(i.reference)}>განაცხადის ნახვა</button></div></article>)}</section>)}{items.length===1000&&<p>ნაჩვენებია პირველი 1000 ჩანაწერი. შეამცირეთ თარიღის დიაპაზონი.</p>}</div>;
}
