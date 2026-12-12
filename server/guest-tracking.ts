import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AppError, errorResponse, one, rows, run, uid, now, sameOrigin, transaction } from "@/lib/gtex-db";
import { normalizePhone } from "@/lib/gtex-model";
import { enqueueTrackingNotification, processTrackingNotification } from "./tracking-notification-queue";
import { rateLimit } from "./rate-limit";
import { allowTestRateLimitBypass } from "./local-testing";
import { channelReady, guestTrackingEnabled, sendNotification, trackingOrigin, type NotificationChannel } from "./notifications";

const noStore = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
const channelSchema = z.enum(["sms", "email"]);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const secretToken = () => randomBytes(32).toString("base64url");
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const secret = () => {
  const value = process.env.GTEX_VERIFICATION_SECRET || "";
  if (!/^[a-fA-F0-9]{64}$/.test(value)) throw new AppError(503, "ვერიფიკაცია არ არის კონფიგურირებული.");
  return Buffer.from(value, "hex");
};
function codeHash(id: string, code: string) { return createHmac("sha256", secret()).update(id + ":" + code).digest("hex"); }
function destination(channel: NotificationChannel, raw: string) {
  const value = channel === "sms" ? normalizePhone(raw) : raw.trim().toLowerCase();
  if (!value || (channel === "sms" ? !/^\+9955\d{8}$/.test(value) : !z.string().email().max(200).safeParse(value).success)) throw new AppError(400, "შეამოწმეთ საკონტაქტო ინფორმაცია.");
  return value;
}
function enabled() { if (!guestTrackingEnabled()) throw new AppError(404, "სერვისი არ არის ჩართული."); }
export const verificationSchema = z.object({ id: z.string().uuid(), code: z.string().regex(/^\d{6}$/) });
export type Verification = z.infer<typeof verificationSchema>;

export async function requestContactCode(request: Request, ip?: string, purpose: "application"|"candidate-register"|"candidate-reset" = "application") {
  try {
    if(purpose==="application") enabled(); sameOrigin(request); if(purpose==="application") trackingOrigin(); secret();
    const parsed = z.object({ channel: channelSchema, destination: z.string().max(200) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new AppError(400, "შეამოწმეთ საკონტაქტო ინფორმაცია.");
    const { channel } = parsed.data, to = destination(channel, parsed.data.destination);
    if(purpose!=="application"&&channel!=="email")throw new AppError(400,"ელფოსტა სავალდებულოა.");
    if (!channelReady(channel)) throw new AppError(503, "არჩეული არხი ჯერ მიუწვდომელია.");
    if(!allowTestRateLimitBypass(request,channel,to,ip)) {
      rateLimit("guest-code-destination:" + channel + ":" + to, 4);
      rateLimit("guest-code-global", 200);
      if (ip) rateLimit("guest-code-ip:" + ip, 12);
    }
    const id = uid(), code = String(randomInt(0, 1000000)).padStart(6, "0");
    run("DELETE FROM guest_contact_challenges WHERE expires_at<=?", Date.now());
    run("INSERT INTO guest_contact_challenges(id,channel,destination,code_hash,expires_at,purpose) VALUES (?,?,?,?,?,?)", id, channel, to, codeHash(id, code), Date.now()+10*60_000,purpose);
    try { await sendNotification(channel, to, "GTEX — დადასტურების კოდი", (purpose==="candidate-reset"?"GTEX: პაროლის აღდგენის კოდი ":purpose==="candidate-register"?"GTEX: რეგისტრაციის კოდი ":"GTEX: დადასტურების კოდი ") + code + ". მოქმედებს 10 წუთი."); }
    catch { run("DELETE FROM guest_contact_challenges WHERE id=?", id); throw new AppError(502, "კოდი ვერ გაიგზავნა. სცადეთ მოგვიანებით."); }
    return Response.json({ id }, { headers: noStore });
  } catch (error) { return errorResponse(error); }
}

export function checkContact(channel: NotificationChannel, raw: string, proof?: Verification, purpose: "application"|"candidate-register"|"candidate-reset" = "application") {
  const to = destination(channel, raw);
  if (!proof) throw new AppError(400, "დაადასტურეთ არჩეული საკონტაქტო არხი.");
  rateLimit("guest-verify:" + proof.id, 5);
  const row = one<{ code_hash: string }>("SELECT code_hash FROM guest_contact_challenges WHERE id=? AND channel=? AND destination=? AND expires_at>? AND consumed=0 AND purpose=?", proof.id, channel, to, Date.now(),purpose);
  if (!row || !timingSafeEqual(Buffer.from(row.code_hash,"hex"),Buffer.from(codeHash(proof.id,proof.code),"hex"))) throw new AppError(400, "დადასტურების კოდი არასწორია ან ვადა ამოიწურა.");
  return to;
}
export function consumeContact(proof: Verification) {
  const result = run("UPDATE guest_contact_challenges SET consumed=1 WHERE id=? AND consumed=0 AND expires_at>?", proof.id, Date.now());
  if (!result.changes) throw new AppError(409, "დადასტურების კოდი აღარ მოქმედებს.");
}

export async function sendTrackingLink(applicationId: string, channel: NotificationChannel, to: string) {
  const id=transaction(()=>{
    const access=one<{sms_destination:string;email_destination:string}>("SELECT sms_destination,email_destination FROM guest_application_access WHERE application_id=?",applicationId);
    if(!access||!to||to!==(channel==="sms"?access.sms_destination:access.email_destination))return null;
    return enqueueTrackingNotification(applicationId,channel);
  });
  return id?processTrackingNotification(id):false;
}
function cookieName(request: Request) { return new URL(request.url).protocol === "https:" ? "__Host-gtex_guest" : "gtex_guest"; }
function redirect(location: string, cookie?: string) {
  const headers = new Headers({ ...noStore, Location: location });
  if (cookie) headers.set("Set-Cookie",cookie);
  return new Response(null,{status:303,headers});
}
export async function exchangeGuestLink(request: Request, ip?: string) {
  try {
    enabled(); sameOrigin(request);
    if (ip) rateLimit("guest-exchange-ip:"+ip,60);
    const data = await request.formData().catch(()=>null);
    const token = String(data?.get("token")||"");
    if (!tokenPattern.test(token)) return redirect("/track?invalid=1");
    const session = secretToken();
    const accepted = transaction(()=>{
      const row = one<{application_id:string}>("SELECT application_id FROM guest_access_tokens WHERE token_hash=? AND expires_at>?",digest(token),Date.now());
      if (!row) return false;
      run("DELETE FROM guest_access_tokens WHERE token_hash=?",digest(token));
      run("DELETE FROM guest_access_sessions WHERE expires_at<=?",Date.now());
      run("INSERT INTO guest_access_sessions(token_hash,application_id,expires_at) VALUES (?,?,?)",digest(session),row.application_id,Date.now()+60*60_000);
      return true;
    });
    if (!accepted) return redirect("/track?invalid=1");
    const secure = new URL(request.url).protocol==="https:" ? "; Secure" : "";
    return redirect("/track",cookieName(request)+"="+session+"; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600"+secure);
  } catch(error) { return errorResponse(error); }
}
export async function recoverGuestLink(request: Request, ip?: string) {
  try {
    enabled(); sameOrigin(request);
    const form = await request.formData().catch(()=>null);
    const channel = channelSchema.safeParse(form?.get("channel"));
    const ref = String(form?.get("reference")||"").trim().toUpperCase();
    if (!channel.success || !/^GTX-[A-F0-9]{10}$/.test(ref)) return redirect("/track?recovery=invalid-reference");
    let to: string; try { to = destination(channel.data,String(form?.get("destination")||"")); } catch { return redirect("/track?recovery=invalid-contact"); }
    // Detailed match and delivery results are restricted to configured local test contacts.
    const test=allowTestRateLimitBypass(request,channel.data,to,ip);
    const result=(status:string)=>redirect("/track?recovery="+(test?status:"requested"));
    if(!test) {
      try {
        if (ip) rateLimit("guest-recover-ip:"+ip,15);
        rateLimit("guest-recover-destination:"+to,4); rateLimit("guest-recover-global",200);
      } catch(error) {
        if(error instanceof AppError&&error.status===429)return redirect("/track?recovery=limited");
        throw error;
      }
    }
    // Configuration errors are independent of whether an application exists.
    if(!channelReady(channel.data))return redirect("/track?recovery=unavailable");
    try { trackingOrigin(); } catch { return redirect("/track?recovery=unavailable"); }
    const row=one<{application_id:string;sms_destination:string;email_destination:string;is_test:number}>("SELECT g.application_id,g.sms_destination,g.email_destination,a.is_test FROM guest_application_access g JOIN applications a ON a.id=g.application_id WHERE a.reference=?",ref);
    if(!row||(!process.argv.includes("--dev")&&row.is_test===1)||to!==(channel.data==="sms"?row.sms_destination:row.email_destination)){
      if(test)console.info("GTEX tracking recovery",{channel:channel.data,outcome:"no-verified-match"});
      return result("mismatch");
    }
    try {
      const sent=await sendTrackingLink(row.application_id,channel.data,to);
      const active=one("SELECT id FROM tracking_notification_jobs WHERE application_id=? AND channel=? AND status IN ('queued','sending')",row.application_id,channel.data);
      const outcome=sent?"accepted":active?"pending":"failed";
      if(test)console.info("GTEX tracking recovery",{channel:channel.data,outcome});
      return result(outcome);
    } catch {
      console.warn("GTEX tracking recovery failed",{channel:channel.data});
      return result("failed");
    }
  } catch(error) { return errorResponse(error); }
}
export type GuestSnapshot = { reference:string; vacancy:string; full_name:string; phone:string; email:string; applied_at:string; comment:string; linkedin:string; source:string; preferences:{city_name:string;location_name:string;branch_name:string}[]; answers:{prompt:string;answer:string}[]; cv:string };
export function guestApplication(request: Request) {
  const prefix=cookieName(request)+"=";
  const session=request.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length);
  if (!session || !tokenPattern.test(session)) return null;
  const row=one<{snapshot:string;status:string}>("SELECT g.snapshot,a.status FROM guest_access_sessions s JOIN guest_application_access g ON g.application_id=s.application_id JOIN applications a ON a.id=g.application_id WHERE s.token_hash=? AND s.expires_at>?",digest(session),Date.now());
  if (!row) return null;
  return { snapshot:JSON.parse(row.snapshot) as GuestSnapshot,status:row.status };
}

export function logoutGuest(request: Request) {
  try {
    sameOrigin(request);
    const prefix=cookieName(request)+"=";
    const session=request.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length);
    if(session && tokenPattern.test(session)) run("DELETE FROM guest_access_sessions WHERE token_hash=?",digest(session));
    return redirect("/track",cookieName(request)+"=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"+(new URL(request.url).protocol==="https:"?"; Secure":""));
  } catch(error) { return errorResponse(error); }
}
