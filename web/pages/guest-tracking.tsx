import { CVAttachment } from "@/components/gtex/cv-attachment";
import { PublicFrame } from "@/components/gtex/public-shell";
import type { GuestSnapshot } from "@/server/guest-tracking";

const statuses: Record<string,string> = {new:"განაცხადი მიღებულია", review:"განხილვაშია", shortlist:"განხილვაშია", invite_pending:"განხილვაშია", reserve:"განხილვაშია", invited:"გასაუბრებაზე მოწვეული", interview:"გასაუბრება დაგეგმილია", offer:"სამუშაო შეთავაზება", hired:"დასაქმებულია", rejected:"არ შეირჩა", withdrawn:"განაცხადი გაუქმებულია"};
const recoveryMessages:Record<string,{text:string;error?:boolean}>={
 requested:{text:"მოთხოვნა მიღებულია. ბმული გაიგზავნება მხოლოდ იმ შემთხვევაში, თუ განაცხადის ნომერი და არჩეული, დადასტურებული საკონტაქტო ინფორმაცია ემთხვევა. შეამოწმეთ ელფოსტის Spam/Junk საქაღალდე ან სცადეთ სხვა დადასტურებული არხი."},
 "invalid-reference":{text:"მიუთითეთ განაცხადის სწორი ნომერი (GTX- და 10 სიმბოლო).",error:true},
 "invalid-contact":{text:"შეამოწმეთ არჩეული არხის ელფოსტა ან მობილურის ნომერი.",error:true},
 mismatch:{text:"განაცხადის ნომერი და არჩეული დადასტურებული საკონტაქტო ინფორმაცია არ ემთხვევა. გადაამოწმეთ ორივე ველი და არჩეული არხი.",error:true},
 unavailable:{text:"შეტყობინების არხი დროებით მიუწვდომელია. სცადეთ სხვა დადასტურებული არხი ან მოგვიანებით.",error:true},
 limited:{text:"მოთხოვნების რაოდენობა დროებით ამოიწურა. სცადეთ მოგვიანებით.",error:true},
 accepted:{text:"ბმული გაგზავნილია შეტყობინების სერვისში. შეამოწმეთ შემოსული შეტყობინებები და Spam/Junk საქაღალდე."},
 pending:{text:"ბმულის გაგზავნა მოლოდინშია. სისტემა ავტომატურად შეეცდება გაგზავნას."},
 failed:{text:"ბმულის გაგზავნა ვერ მოხერხდა. სცადეთ მოგვიანებით ან დაგვიკავშირდით.",error:true},
};
export function GuestTrackingPage({token,invalid,requested,recovery="",application,email}:{token:string;invalid:boolean;requested:boolean;recovery?:string;application:{snapshot:GuestSnapshot;status:string}|null;email:string}) {
  const s=application?.snapshot;
  const feedback=Object.hasOwn(recoveryMessages,recovery)?recoveryMessages[recovery]:requested?recoveryMessages.requested:null;
  return <PublicFrame email={email}><div className="container success-page"><div className="success-card">
    <h1>ჩემი განაცხადი</h1>
    {token ? <><p>განაცხადის სანახავად დაადასტურეთ ბმულის გახსნა. ბმული ერთჯერადია.</p><form method="post" action="/api/guest/access"><input type="hidden" name="token" value={token}/><button className="button primary" type="submit">განაცხადის ნახვა</button></form></>
      : s && application ? <div className="stack preserve-lines">
        <h2>{s.vacancy}</h2><p>{s.reference} · {s.applied_at.slice(0,10)}</p><p><strong>{statuses[application.status] || "განაცხადი მიღებულია"}</strong></p>
        <h3>გაგზავნილი ინფორმაცია</h3><p>{s.full_name}</p><p>{s.phone}</p>{s.email&&<p>{s.email}</p>}
        {s.preferences.map((p,i)=><p key={i}>{[p.city_name,p.location_name,p.branch_name].filter(Boolean).join(" · ")}</p>)}
        {s.answers.map((a,i)=><div key={i}><strong>{a.prompt}</strong><p>{a.answer==="yes"?"კი":a.answer==="no"?"არა":a.answer||"—"}</p></div>)}
        {s.comment&&<p>კომენტარი: {s.comment}</p>}{s.linkedin&&<p>LinkedIn: {s.linkedin}</p>}{s.cv&&<CVAttachment name={s.cv} reference={s.reference} scope="guest"/>}
        <form method="post" action="/api/guest/logout"><button className="button secondary" type="submit">გასვლა</button></form>
      </div> : <><p>გამოიყენეთ SMS-ით ან ელფოსტით მიღებული ბმული, ან მოითხოვეთ ახალი.</p>
      {invalid&&<p role="alert" className="error-alert">ბმული არასწორია ან ვადა ამოიწურა.</p>}
      {feedback&&<p role={feedback.error?"alert":"status"} className={feedback.error?"error-alert":"info-banner"}>{feedback.text}</p>}
      <p className="muted small-text">გამოიყენეთ განაცხადის შევსებისას არჩეული და კოდით დადასტურებული ელფოსტა ან ტელეფონი. მხოლოდ საკონტაქტო ველში მითითებული ელფოსტა საკმარისი არ არის.</p><form className="stack" method="post" action="/api/guest/recover">
        <label className="field"><span>განაცხადის ნომერი</span><input name="reference" placeholder="GTX-XXXXXXXXXX" required maxLength={14} autoCapitalize="characters" spellCheck={false}/></label>
        <label className="field"><span>შეტყობინების არხი</span><select name="channel"><option value="sms">SMS</option><option value="email">ელფოსტა</option></select></label>
        <label className="field"><span>დადასტურებული ტელეფონი ან ელფოსტა</span><input name="destination" required maxLength={200} autoCapitalize="none" spellCheck={false}/></label>
        <button className="button primary" type="submit">ახალი ბმულის მოთხოვნა</button>
      </form>{email&&<p className="muted small-text">ბმული არ მიგიღიათ? <a href={"mailto:"+email}>დაგვიკავშირდით</a>.</p>}</>}
    <a href="/vacancies" className="button text-button">ვაკანსიები</a>
  </div></div></PublicFrame>;
}
