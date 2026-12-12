import { LockKeyhole,Mail,MapPin } from "lucide-react";
export function Logo({small=false}:{small?:boolean}){return <a className={"gtex-logo "+(small?"small":"")} href="/" aria-label="GTEX მთავარი გვერდი"><img src="/gtex-logo.png" alt="GTEX" width={150} height={49}/><span>კარიერა</span></a>;}
export function PublicHeader({active=""}:{active?:string}){
 return <header className="site-header"><div className="container header-inner"><Logo/><nav aria-label="მთავარი მენიუ" className="main-nav"><a className={active==="home"?"selected":""} href="/">მთავარი</a><a className={active==="vacancies"?"selected":""} href="/vacancies">ვაკანსიები</a><a href="/#about">ჩვენ შესახებ</a></nav><a className="hr-link" href="/admin"><LockKeyhole size={16}/> HR სივრცე</a></div></header>;
}
export function Footer({email="vacancy@gtex.ge"}:{email?:string}){
 return <footer className="site-footer"><div className="container footer-content"><div><Logo small/><p>შენი კარიერა GTEX-ში იწყება აქ.</p></div><div className="footer-links"><a href="/vacancies">ყველა ვაკანსია</a><a href="/privacy">მონაცემთა დაცვა</a><a href="/admin">HR სივრცე</a></div><div className="footer-contact"><span><Mail size={17}/><a href={"mailto:"+email}>{email}</a></span><span><MapPin size={17}/>საქართველო</span></div></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} GTEX</span><span>კარიერული შესაძლებლობები</span></div></footer>;
}
export function PublicFrame({children,active,email}:{children:React.ReactNode;active?:string;email?:string}){
 return <><a className="skip-link" href="#main">მთავარ შინაარსზე გადასვლა</a><PublicHeader active={active}/><main id="main">{children}</main><Footer email={email}/></>;
}
