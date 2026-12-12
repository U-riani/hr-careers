import { AppError } from "@/lib/gtex-db";

export type NotificationChannel = "sms" | "email";
export const guestTrackingEnabled = () => process.env.GTEX_GUEST_TRACKING_ENABLED === "true";
export function channelReady(channel: NotificationChannel) {
  return channel === "sms"
    ? Boolean(process.env.GOSMS_API_KEY && process.env.GOSMS_SENDER)
    : Boolean(process.env.GMAIL_ADDRESS && process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN);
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: process.env.GOSMS_API_KEY, from: process.env.GOSMS_SENDER, to: to.slice(1), text }),
    });
    const result = await response.json() as { success?: boolean; messageId?: number };
    if (!response.ok || result.success !== true || !result.messageId) throw new Error("SMS provider rejected");
    return String(result.messageId);
  }
  const from = process.env.GMAIL_ADDRESS!;
  if (![from,to].every(value => /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value))) throw new Error("Invalid email address");
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", signal: AbortSignal.timeout(12000),
    body: new URLSearchParams({ client_id: process.env.GMAIL_CLIENT_ID!, client_secret: process.env.GMAIL_CLIENT_SECRET!, refresh_token: process.env.GMAIL_REFRESH_TOKEN!, grant_type: "refresh_token" }),
  });
  const token = await tokenResponse.json() as { access_token?: string };
  if (!tokenResponse.ok || !token.access_token) throw new Error("Gmail authorization failed");
  const encodedSubject = "=?UTF-8?B?" + Buffer.from(subject).toString("base64") + "?=";
  const encodedBody = Buffer.from(text).toString("base64").match(/.{1,76}/g)?.join("\r\n") || "";
  const mime = ["From: GTEX Careers <" + from + ">", "To: " + to, "Subject: " + encodedSubject, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", encodedBody].join("\r\n");
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST", signal: AbortSignal.timeout(12000),
    headers: { Authorization: "Bearer " + token.access_token, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(mime).toString("base64url") }),
  });
  const result = await response.json() as { id?: string };
  if (!response.ok || !result.id) throw new Error("Gmail provider rejected");
  return result.id;
}
