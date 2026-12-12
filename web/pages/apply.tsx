import { Clock3,BriefcaseBusiness,MapPin,ShieldCheck } from "lucide-react";
import { PublicFrame } from "@/components/gtex/public-shell";
import { ApplyForm } from "@/components/gtex/apply-form";
import { EMPLOYMENT,SCHEDULES,label } from "@/lib/gtex-model";
import type { JobPage } from "@/web/page-types";

export function ApplyPage({catalog:c,vacancy:v,city,location,email,settings}:JobPage) {
 return <PublicFrame active="vacancies" email={email}><div className="container apply-layout"><a href={"/vacancies/"+v.slug} className="breadcrumb">ვაკანსიის დეტალები</a><div className="apply-heading"><span className="eyebrow-mini red-text">გადადგი პირველი ნაბიჯი</span><h1>განაცხადის შევსება</h1><p>შეავსე ფორმა {v.title} პოზიციაზე. მხოლოდ 1–2 წუთი.</p></div><div className="apply-columns"><ApplyForm catalog={c} vacancy={v} settings={settings} initialCity={city} initialLocation={location}/><aside className="detail-sidebar"><article className="summary-card"><div className="job-icon"><BriefcaseBusiness size={23}/></div><p className="eyebrow-mini">შერჩეული ვაკანსია</p><h2>{v.title}</h2><div className="summary-lines"><span><MapPin size={18}/>შენი სასურველი ლოკაცია</span><span><BriefcaseBusiness size={18}/>{label(EMPLOYMENT,v.employment)}</span><span><Clock3 size={18}/>{label(SCHEDULES,v.schedule)}</span></div><hr/><div className="privacy-hint"><ShieldCheck size={22}/><div><strong>შენი მონაცემები დაცულია</strong><p>განაცხადს განიხილავს მხოლოდ უფლებამოსილი HR გუნდი.</p></div></div></article></aside></div></div></PublicFrame>;
}
