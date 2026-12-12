import { Download, Eye, FileText } from "lucide-react";

export function CVAttachment({name,reference,scope}:{name:string;reference:string;scope:"guest"|"candidate"}) {
 const query="ref="+encodeURIComponent(reference);
 const pdf=/\.pdf$/i.test(name);
 return <section className="stack cv-attachment">
  <h3>ატვირთული CV</h3>
  <p className="cv-filename"><FileText size={20} aria-hidden="true"/><span>{name}</span></p>
  <div className="cv-actions">
   {pdf&&<a className="button primary" href={"/cv-preview?scope="+scope+"&"+query}><Eye size={18}/> ფაილის ნახვა</a>}
   <a className="button secondary" href={"/api/"+scope+"/cv?"+query}><Download size={18}/> ფაილის ჩამოტვირთვა</a>
  </div>
  {!pdf&&<p className="muted small-text">Word დოკუმენტის ნახვისთვის ჩამოტვირთეთ ფაილი.</p>}
 </section>;
}
