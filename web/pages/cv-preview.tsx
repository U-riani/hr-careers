import { ArrowLeft, Download, ExternalLink, FileText } from "lucide-react";
import { PublicFrame } from "@/components/gtex/public-shell";

export function CVPreviewPage({name,reference,scope,email,previewable,error}:{name:string;reference:string;scope:"guest"|"candidate"|"profile";email:string;previewable:boolean;error?:string}) {
 const back=scope==="guest"?"/track":scope==="profile"?"/profile/cv":"/profile/applications";
 const download="/api/"+scope+"/cv?ref="+encodeURIComponent(reference);
 const preview=download+"&mode=preview";
 return <PublicFrame email={email}>
  <div className="container cv-preview-page">
   <a className="button text-button" href={back}><ArrowLeft size={18}/> განაცხადზე დაბრუნება</a>
   <section className="form-card stack">
    <div className="cv-preview-heading">
     <div className="cv-preview-title"><FileText size={25} aria-hidden="true"/><div><h1>ატვირთული CV</h1><p className="muted cv-filename">{name}</p></div></div>
     {!error&&<div className="cv-actions">{previewable&&<a className="button secondary" href={preview} target="_blank" rel="noopener noreferrer"><ExternalLink size={17}/> ახალ ჩანართში ნახვა</a>}<a className="button primary" href={download}><Download size={18}/> ჩამოტვირთვა</a></div>}
    </div>
    {error?<p className="error-alert" role="alert">{error}</p>:previewable?<><iframe className="cv-preview-frame" title="ატვირთული CV-ის PDF დოკუმენტი" src={preview} referrerPolicy="no-referrer"/><p className="muted small-text">თუ დოკუმენტი არ ჩანს, გახსენით ახალ ჩანართში ან ჩამოტვირთეთ.</p></>:<p>ამ ფორმატის წინასწარი ნახვა მიუწვდომელია. ჩამოტვირთეთ დოკუმენტი.</p>}
   </section>
  </div>
 </PublicFrame>;
}
