import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AppError, errorResponse, getSettings, now, one, rows, run, sameOrigin, transaction, uid } from "@/lib/gtex-db";
import { normalizePhone } from "@/lib/gtex-model";
import { hashPassword } from "./identity";
import { checkContact, consumeContact, verificationSchema, type GuestSnapshot } from "./guest-tracking";
import { rateLimit } from "./rate-limit";
import { candidateStatus, type CandidateProfile, type CandidateApplication } from "@/web/candidate-types";

const privateHeaders = {"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"};
const seconds=8*60*60;
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
const dummySalt=randomBytes(16), dummyHash=randomBytes(64);
const emailSchema=z.string().trim().email().max(200).transform(x=>x.toLowerCase());
const nameSchema=z.string().trim().min(2).max(100);
const phoneSchema=z.string().trim().max(30).transform(x=>x?normalizePhone(x):"").refine(x=>x!==null,"Invalid phone");
const passwordSchema=z.string().min(14).refine(x=>Buffer.byteLength(x)<=256);
const accountFields="a.id,a.full_name,a.email,a.phone";
function cookie(request:Request) {
 const secure=new URL(request.url).protocol==="https:";
 return {name:secure?"__Host-gtex_candidate":"gtex_candidate",flags:"Path=/; HttpOnly; SameSite=Lax"+(secure?"; Secure":"")};
}
function sessionHash(request:Request) {
 const prefix=cookie(request).name+"=";
 const value=request.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length);
 return value&&/^[A-Za-z0-9_-]{43}$/.test(value)?digest(value):null;
}
export function getCandidate(request:Request) {
 const hash=sessionHash(request);
 return hash?one<CandidateProfile&{id:string}>("SELECT "+accountFields+" FROM candidate_account_sessions s JOIN candidate_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?",hash,Date.now()):null;
}
export function candidateProfile(account:CandidateProfile) {return {full_name:account.full_name,email:account.email,phone:account.phone};}
export function candidateApplications(id:string):CandidateApplication[] {
 return rows<{id:string;snapshot:string;status:string}>("SELECT a.id,c.snapshot,a.status FROM candidate_account_applications c JOIN applications a ON a.id=c.application_id WHERE c.account_id=? ORDER BY a.applied_at DESC",id).map(row=>{
 const timeline=rows<{to_status:string;created_at:string}>("SELECT to_status,created_at FROM application_status_history WHERE application_id=? ORDER BY created_at,rowid",row.id).map(h=>({status:candidateStatus(h.to_status),at:h.created_at})).filter((h,i,all)=>i===0||all[i-1].status!==h.status);
 const interviews=rows<{id:string;date_time:string;location:string;status:string;candidate_response:string}>("SELECT id,date_time,location,status,candidate_response FROM interviews WHERE application_id=? AND status IN ('planned','cancelled') ORDER BY date_time",row.id);
 return {snapshot:JSON.parse(row.snapshot) as GuestSnapshot,status:candidateStatus(row.status),timeline,interviews,canWithdraw:!["hired","rejected","withdrawn"].includes(row.status)};
 });
}
function session(request:Request,id:string) {
 const token=randomBytes(32).toString("base64url"),previous=sessionHash(request);
 run("DELETE FROM candidate_account_sessions WHERE expires_at<=?",Date.now());
 if(previous)run("DELETE FROM candidate_account_sessions WHERE token_hash=?",previous);
 run("INSERT INTO candidate_account_sessions(token_hash,account_id,expires_at) VALUES (?,?,?)",digest(token),id,Date.now()+seconds*1000);
 const c=cookie(request);
 return c.name+"="+token+"; Max-Age="+seconds+"; "+c.flags;
}
function result(cookieValue?:string) {
 const headers=new Headers(privateHeaders);
 if(cookieValue)headers.set("Set-Cookie",cookieValue);
 return Response.json({ok:true},{headers});
}
const invalid=()=>new AppError(400,"შეამოწმეთ შეყვანილი მონაცემები.");
export async function candidateRegister(request:Request,ip?:string) {
 try {
  sameOrigin(request);
  if(ip)rateLimit("candidate-register-ip:"+ip,15);
  const parsed=z.object({email:emailSchema,full_name:nameSchema,phone:phoneSchema,password:passwordSchema,confirm:z.string(),consent:z.literal(true),consent_version:z.string(),proof:verificationSchema}).safeParse(await request.json().catch(()=>null));
  if(!parsed.success||parsed.data.password!==parsed.data.confirm)throw invalid();
  const d=parsed.data;
  if(d.consent_version!==getSettings().privacy_version)throw new AppError(409,"განაახლეთ გვერდი და გაეცანით კონფიდენციალურობის პირობებს.");
  checkContact("email",d.email,d.proof,"candidate-register");
  const salt=randomBytes(16),hash=await hashPassword(d.password,salt);
  return transaction(()=>{
   consumeContact(d.proof);
   if(one("SELECT 1 FROM candidate_accounts WHERE email=?",d.email))throw new AppError(409,"ანგარიში ვერ შეიქმნა. სცადეთ შესვლა ან პაროლის აღდგენა.");
   const id=uid(),stamp=now();
   run("INSERT INTO candidate_accounts(id,email,full_name,phone,salt,password_hash,created_at,updated_at,consent_version) VALUES (?,?,?,?,?,?,?,?,?)",id,d.email,d.full_name,d.phone||"",salt,hash,stamp,stamp,d.consent_version);
   return result(session(request,id));
  });
 }catch(error){return errorResponse(error);}
}
export async function candidateLogin(request:Request,ip?:string) {
 try {
  sameOrigin(request);
  const parsed=z.object({email:emailSchema,password:z.string().min(1).refine(x=>Buffer.byteLength(x)<=256)}).safeParse(await request.json().catch(()=>null));
  if(!parsed.success)throw invalid();
  const {email,password}=parsed.data;
  if(ip)rateLimit("candidate-login-ip:"+ip,30);
  rateLimit("candidate-login-email:"+email,10);
  const a=one<{id:string;salt:Uint8Array;password_hash:Uint8Array}>("SELECT id,salt,password_hash FROM candidate_accounts WHERE email=?",email);
  const hash=await hashPassword(password,a?.salt||dummySalt);
  if(!timingSafeEqual(hash,a?.password_hash||dummyHash)||!a)throw new AppError(401,"ელფოსტა ან პაროლი არასწორია.");
  return transaction(()=>{
   if(!one("SELECT 1 FROM candidate_accounts WHERE id=? AND password_hash=?",a.id,hash))throw new AppError(401,"ხელახლა შედით ანგარიშში.");
   return result(session(request,a.id));
  });
 }catch(error){return errorResponse(error);}
}
export function candidateLogout(request:Request) {
 try {
  sameOrigin(request);const hash=sessionHash(request);if(hash)run("DELETE FROM candidate_account_sessions WHERE token_hash=?",hash);
  const c=cookie(request);
  return new Response(null,{status:303,headers:{...privateHeaders,Location:"/","Set-Cookie":c.name+"=; Max-Age=0; "+c.flags}});
 }catch(error){return errorResponse(error);}
}
export async function candidateUpdate(request:Request) {
 try {
  sameOrigin(request);const a=getCandidate(request);if(!a)throw new AppError(401,"გთხოვთ, შეხვიდეთ ანგარიშში.");
  const parsed=z.object({full_name:nameSchema,phone:phoneSchema}).safeParse(await request.json().catch(()=>null));
  if(!parsed.success)throw invalid();
  run("UPDATE candidate_accounts SET full_name=?,phone=?,updated_at=? WHERE id=?",parsed.data.full_name,parsed.data.phone||"",now(),a.id);
  return result();
 }catch(error){return errorResponse(error);}
}
export async function candidateReset(request:Request,ip?:string) {
 try {
  sameOrigin(request);if(ip)rateLimit("candidate-reset-ip:"+ip,15);
  const parsed=z.object({email:emailSchema,password:passwordSchema,confirm:z.string(),proof:verificationSchema}).safeParse(await request.json().catch(()=>null));
  if(!parsed.success||parsed.data.password!==parsed.data.confirm)throw invalid();
  const d=parsed.data;checkContact("email",d.email,d.proof,"candidate-reset");
  const salt=randomBytes(16),hash=await hashPassword(d.password,salt);
  return transaction(()=>{
   consumeContact(d.proof);
   const a=one<{id:string}>("SELECT id FROM candidate_accounts WHERE email=?",d.email);
   if(a){run("UPDATE candidate_accounts SET salt=?,password_hash=?,updated_at=? WHERE id=?",salt,hash,now(),a.id);run("DELETE FROM candidate_account_sessions WHERE account_id=?",a.id);}
   return result();
  });
 }catch(error){return errorResponse(error);}
}

export async function candidateChangePassword(request:Request,ip?:string){
 try{
  sameOrigin(request);const account=getCandidate(request);if(!account)throw new AppError(401,"გთხოვთ, შეხვიდეთ ანგარიშში.");
  if(ip)rateLimit("candidate-change-password-ip:"+ip,15);
  rateLimit("candidate-change-password-account:"+account.id,5);
  const parsed=z.object({current:z.string().min(1).refine(x=>Buffer.byteLength(x)<=256),password:passwordSchema,confirm:z.string()}).safeParse(await request.json().catch(()=>null));
  if(!parsed.success||parsed.data.password!==parsed.data.confirm)throw invalid();
  const stored=one<{salt:Uint8Array;password_hash:Uint8Array}>("SELECT salt,password_hash FROM candidate_accounts WHERE id=?",account.id);
  if(!stored||!timingSafeEqual(await hashPassword(parsed.data.current,stored.salt),stored.password_hash))throw new AppError(401,"მიმდინარე პაროლი არასწორია.");
  const salt=randomBytes(16),hash=await hashPassword(parsed.data.password,salt);
  return transaction(()=>{
   if(getCandidate(request)?.id!==account.id||!one("SELECT id FROM candidate_accounts WHERE id=? AND password_hash=?",account.id,stored.password_hash))throw new AppError(401,"ხელახლა შედით ანგარიშში.");
   run("UPDATE candidate_accounts SET salt=?,password_hash=?,updated_at=? WHERE id=?",salt,hash,now(),account.id);
   run("DELETE FROM candidate_account_sessions WHERE account_id=?",account.id);
   return result(session(request,account.id));
  });
 }catch(error){return errorResponse(error);}
}
