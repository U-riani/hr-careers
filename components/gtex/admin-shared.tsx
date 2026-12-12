"use client";
import { useEffect,useRef,type ReactNode,type FormEvent } from "react";
import { X,Plus,AlertCircle,CheckCircle2,Loader2 } from "lucide-react";
import { type Catalog,type Application,type Template,type Settings } from "@/lib/gtex-model";
export type RowCount={name:string;count:number};
export type AdminStats={milestones:RowCount[];recruiterWorkload:RowCount[];hires:number;timeToHire:number|null;attendance:{completed:number;no_show:number;cancelled:number};fulfillment:{name:string;openings:number|null;hired:number}[];deliveries:RowCount[];summary:Record<string,number>;pipeline:RowCount[];city:RowCount[];locations:RowCount[];branches:RowCount[];brands:RowCount[];sources:RowCount[];vacancies:RowCount[];interview:{planned:number;invited:number;interviewed:number};firstContact:number|null;fillDays:number|null;active:number;closing:number};
export type AppList={items:Application[];total:number;offset:number;limit:number};
import type { NotificationRule } from "@/lib/notification-rules";
export type Overview={notificationRules:NotificationRule[];recruiters:{id:string;name:string;email:string}[];actor:{name:string;role:string};catalog:Catalog;settings:Settings;templates:Template[];stats:AdminStats;applications:AppList;users:AdminUser[];audit:Record<string,unknown>[];emailConfigured:boolean;smsConfigured?:boolean;recruitmentNotificationsEnabled?:boolean;localTesting?:boolean};
export type AdminUser={id:string;email:string;name:string;role:string;active:number;linked:number;is_owner:boolean;branch_ids:string[]};
export type Perform=(action:string,data:unknown)=>Promise<unknown>;
export async function request<T=unknown>(url:string,options?:RequestInit):Promise<T>{
 const response=await fetch(url,{cache:"no-store",...options});
 let body:any;try{body=await response.json()}catch{throw new Error("სერვერთან დაკავშირება ვერ მოხერხდა.");}
 if(!response.ok)throw new Error(body.error||"მოქმედება ვერ შესრულდა.");
 return body as T;
}
export function Modal({title,subtitle,children,onClose,wide=false}:{title:string;subtitle?:string;children:ReactNode;onClose:()=>void;wide?:boolean}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const focus=document.activeElement as HTMLElement|null;const old=document.body.style.overflow;document.body.style.overflow="hidden";ref.current?.focus();
  const handle=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();if(e.key==="Tab"&&ref.current){const els=Array.from(ref.current.querySelectorAll<HTMLElement>("button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex='0']")).filter(el=>el.offsetParent!==null);if(!els.length)return;const first=els[0],last=els[els.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};
  document.addEventListener("keydown",handle);return()=>{document.removeEventListener("keydown",handle);document.body.style.overflow=old;focus?.focus();};
 },[onClose]);
 return <div className="modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className={"modal "+(wide?"wide":"")} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><div className="modal-header"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button className="icon-button" aria-label="დახურვა" onClick={onClose}><X size={23}/></button></div><div className="modal-body">{children}</div></div></div>;
}
export function TextField({label,value,onChange,required=false,type="text",placeholder="",disabled=false}:{label:string;value:string|number|null|undefined;onChange:(value:string)=>void;required?:boolean;type?:string;placeholder?:string;disabled?:boolean}){return <label className="field"><span>{label}{required&&<b className="required"> *</b>}</span><input type={type} disabled={disabled} required={required} value={value??""} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;}
export function TextArea({label,value,onChange,rows=4,placeholder=""}:{label:string;value:string;onChange:(v:string)=>void;rows?:number;placeholder?:string}){return <label className="field"><span>{label}</span><textarea value={value} onChange={e=>onChange(e.target.value)} rows={rows} placeholder={placeholder}/></label>;}
export function Dropdown({label,value,onChange,options,blank,required=false,disabled=false}:{label:string;value:string;onChange:(v:string)=>void;options:{value:string;label:string}[];blank?:string;required?:boolean;disabled?:boolean}){return <label className="field"><span>{label}{required&&<b className="required"> *</b>}</span><select value={value} onChange={e=>onChange(e.target.value)} required={required} disabled={disabled}>{blank!==undefined&&<option value="">{blank}</option>}{options.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>;}
export const options=(map:Record<string,string>)=>Object.entries(map).map(([value,label])=>({value,label}));
export function Toggle({label,value,onChange,disabled=false}:{label:string;value:number|boolean;onChange:(v:number)=>void;disabled?:boolean}){return <label className="check-label admin-toggle"><input type="checkbox" checked={!!value} disabled={disabled} onChange={e=>onChange(e.target.checked?1:0)}/><span>{label}</span></label>;}
export function Blank({title="ჩანაწერი არ არის",text,children}:{title?:string;text?:string;children?:ReactNode}){return <div className="admin-empty"><div className="empty-icon"><CheckCircle2 size={28}/></div><h3>{title}</h3>{text&&<p>{text}</p>}{children}</div>;}
export function Loading(){return <div className="loading-state"><Loader2 size={28} className="spin"/><span>იტვირთება...</span></div>;}
export function Alert({message,kind="error"}:{message:string;kind?:"error"|"success"}){return message?<div role={kind==="error"?"alert":"status"} className={kind==="error"?"error-alert":"success-alert"}>{kind==="error"?<AlertCircle size={19}/>:<CheckCircle2 size={19}/>} {message}</div>:null;}
export function RowBar({rows,title,empty="ჯერ მონაცემები არ არის",labels}:{rows:RowCount[];title:string;empty?:string;labels?:Record<string,string>}){const max=Math.max(1,...rows.map(x=>x.count));return <section className="admin-card report-card"><h3>{title}</h3>{rows.length?<div className="bar-list">{rows.slice(0,14).map((row,i)=><div className="bar-row" key={row.name+i}><div><span>{labels?.[row.name]||row.name}</span><strong>{row.count}</strong></div><div className="bar-track"><span style={{width:100*row.count/max+"%"}}/></div></div>)}</div>:<p className="muted">{empty}</p>}</section>;}
export function toLocalInput(value?:string|null){if(!value)return "";const date=new Date(value);return Number.isNaN(date.getTime())?"":new Date(date.getTime()+4*3600_000).toISOString().slice(0,16);}
export function fromLocalInput(value:string){return value?new Date(value+(value.length===10?"T00:00:00":"")+ "+04:00").toISOString():null;}
