import { FileText, Download } from "lucide-react";
import { PublicFrame } from "@/components/gtex/public-shell";
import type { GuestSnapshot } from "@/server/guest-tracking";

const statuses: Record<string,string> = {new:"განაცხადი მიღებულია", review:"განხილვაშია", shortlist:"განხილვაშია", invite_pending:"განხილვაშია", reserve:"განხილვაშია", invited:"გასაუბრებაზე მოწვეული", interview:"გასაუბრება დაგეგმილია", offer:"სამუშაო შეთავაზება", hired:"დასაქმებულია", rejected:"არ შეირჩა", withdrawn:"განაცხადი გაუქმებულია"};
export function GuestTrackingPage({token,invalid,requested,application,email}:{token:string;invalid:boolean;requested:boolean;application:{snapshot:GuestSnapshot;status:string}|null;email:string}) {
  const s=application?.snapshot;
  return <PublicFrame email={email}><div className="container success-page"><div className="success-card">
    <h1>ჩემი განაცხადი</h1>
    {token ? <><p>განაცხადის სანახავად დაადასტურეთ ბმულის გახსნა. ბმული ერთჯერადია.</p><form method="post" action="/api/guest/access"><input type="hidden" name="token" value={token}/><button className="button primary" type="submit">განაცხადის ნახვა</button></form></>
      : s && application ? <div className="stack preserve-lines">
        <h2>{s.vacancy}</h2><p>{s.reference} · {s.applied_at.slice(0,10)}</p><p><strong>{statuses[application.status] || "განაცხადი მიღებულია"}</strong></p>
        <h3>გაგზავნილი ინფორმაცია</h3><p>{s.full_name}</p><p>{s.phone}</p>{s.email&&<p>{s.email}</p>}
        {s.preferences.map((p,i)=><p key={i}>{[p.city_name,p.location_name,p.branch_name].filter(Boolean).join(" · ")}</p>)}
        {s.answers.map((a,i)=><div key={i}><strong>{a.prompt}</strong><p>{a.answer==="yes"?"კი":a.answer==="no"?"არა":a.answer||"—"}</p></div>)}
        {s.comment&&<p>კომენტარი: {s.comment}</p>}{s.linkedin&&<p>LinkedIn: {s.linkedin}</p>}{s.cv&&<section className="stack"><h3>ატვირთული CV</h3><p><FileText size={18}/> {s.cv}</p><a className="button secondary" href={"/api/guest/cv?ref="+encodeURIComponent(s.reference)}><Download size={18}/> ფაილის ჩამოტვირთვა</a></section>}
        <form method="post" action="/api/guest/logout"><button className="button secondary" type="submit">გასვლა</button></form>
      </div> : <><p>გამოიყენეთ SMS-ით ან ელფოსტით მიღებული ბმული, ან მოითხოვეთ ახალი.</p>
      {invalid&&<p role="alert" className="error-alert">ბმული არასწორია ან ვადა ამოიწურა.</p>}
      {requested&&<p role="status" className="info-banner">თუ მონაცემები ემთხვევა, ახალ ბმულს მიიღებთ მითითებული არხით.</p>}
      <form className="stack" method="post" action="/api/guest/recover">
        <label className="field"><span>განაცხადის ნომერი</span><input name="reference" placeholder="GTX-XXXXXXXXXX" required maxLength={14}/></label>
        <label className="field"><span>შეტყობინების არხი</span><select name="channel"><option value="sms">SMS</option><option value="email">ელფოსტა</option></select></label>
        <label className="field"><span>დადასტურებული ტელეფონი ან ელფოსტა</span><input name="destination" required maxLength={200}/></label>
        <button className="button primary" type="submit">ახალი ბმულის მოთხოვნა</button>
      </form></>}
    <a href="/vacancies" className="button text-button">ვაკანსიები</a>
  </div></div></PublicFrame>;
}
