import { PublicFrame } from "@/components/gtex/public-shell";
import { CheckCircle2,Mail } from "lucide-react";

export function ApplicationSuccessPage({ref,email}:{ref:string;email:string}) {
 if(!ref)return <PublicFrame email={email}><div className="container centered-page"><h1>აირჩიე სასურველი ვაკანსია</h1><p>განაცხადის გაგზავნის შემდეგ მიიღებ უნიკალურ ნომერს.</p><a className="button primary" href="/vacancies">ვაკანსიები</a></div></PublicFrame>;
 return <PublicFrame email={email}><div className="container success-page"><div className="success-card"><div className="success-icon"><CheckCircle2 size={48}/></div><h1>მადლობა ინტერესისთვის!</h1><p>შენი განაცხადი წარმატებით მივიღეთ. GTEX-ის HR გუნდი განიხილავს შენს განაცხადს და საჭიროების შემთხვევაში დაგიკავშირდება.</p><div className="reference-box"><small>განაცხადის ნომერი</small><strong>{ref}</strong></div><a className="button secondary" href="/track">განაცხადის ნახვა / ახალი ბმული</a><p className="small-text muted">თუ შეტყობინება არ მიიღე, შეგიძლია ახალი ბმული მოითხოვო.</p><a className="button primary" href="/vacancies">სხვა ვაკანსიების ნახვა</a><p className="small-text muted">კითხვებისთვის: <a href={"mailto:"+email}>{email}</a></p></div></div></PublicFrame>;
}
