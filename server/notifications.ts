import nodemailer from "nodemailer";
import { AppError } from "@/lib/gtex-db";

export type NotificationChannel = "sms" | "email";
export const guestTrackingEnabled = () => process.env.GTEX_GUEST_TRACKING_ENABLED === "true";
export function channelReady(channel: NotificationChannel) {
  return channel === "sms"
    ? Boolean(process.env.GOSMS_API_KEY?.trim() && process.env.GOSMS_SENDER?.trim())
    : Boolean(process.env.GMAIL_USER?.trim() && process.env.GMAIL_PASS?.replace(/\s/g, ""));
}
export function trackingOrigin() {
  const raw = process.env.GTEX_TRACKING_ORIGIN || process.env.PUBLIC_ORIGIN || "";
  try {
    const url = new URL(raw);
    if (url.href !== url.origin + "/" || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname)))) throw new Error();
    return url.origin;
  } catch { throw new AppError(503, "განაცხადის ბმულის მისამართი არ არის კონფიგურირებული."); }
}

export async function sendNotification(channel: NotificationChannel, to: string, subject: string, text: string) {
  if (!channelReady(channel)) throw new AppError(503, "შეტყობინების არხი არ არის კონფიგურირებული.");
  if (channel === "sms") {
    if (!/^\+9955\d{8}$/.test(to)) throw new Error("Invalid SMS destination");
    const response = await fetch("https://api.gosms.ge/api/sendsms", {
      method: "POST", signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({ api_key: process.env.GOSMS_API_KEY!.trim(), from: process.env.GOSMS_SENDER!.trim(), to: to.slice(1), text }),
    });
    const result = await response.json().catch(()=>null) as { success?: boolean; messageId?: number|string; errorCode?: number|string } | null;
    if (!response.ok || result?.success !== true || !result.messageId) {
      const code=Number(result?.errorCode);
      console.warn("GoSMS send failed", {httpStatus:response.status,errorCode:Number.isInteger(code)&&code>=100&&code<=113?code:"unknown"});
      throw new Error("SMS provider rejected");
    }
    console.info("GoSMS accepted message", {messageId:String(result.messageId)});
    return String(result.messageId);
  }
  const from = process.env.GMAIL_USER!.trim();
  const pass = process.env.GMAIL_PASS!.replace(/\s/g, "");
  if (![from,to].every(value => /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value))) throw new Error("Invalid email address");
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true,
    auth: { user: from, pass },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  try {
    const result = await transport.sendMail({
      from: { name: "GTEX Careers", address: from },
      to: { address: to, name: "" }, subject, text,
      signal: AbortSignal.timeout(20000),
      disableFileAccess: true, disableUrlAccess: true,
    });
    if (!result.messageId || !result.accepted.length) throw new Error("Gmail SMTP rejected message");
    console.info("Gmail SMTP accepted message");
    return result.messageId;
  } catch(error) {
    const e=error as {code?:unknown;responseCode?:unknown};
    const code=typeof e?.code==="string"&&["EAUTH","ECONNECTION","ETIMEDOUT","ESOCKET","EENVELOPE","EMESSAGE","EDNS","EPROTOCOL"].includes(e.code)?e.code:"unknown";
    const responseCode=typeof e?.responseCode==="number"&&Number.isInteger(e.responseCode)&&e.responseCode>=400&&e.responseCode<=599?e.responseCode:undefined;
    console.warn("Gmail SMTP send failed",{code,responseCode});
    throw error;
  } finally { transport.close(); }
}
