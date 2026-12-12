import { normalizePhone } from "@/lib/gtex-model";

// Never enable repeat submissions for a public/proxied or production server.
export function allowTestApplication(request:Request,phone:string,clientIp?:string) {
  const allowed=normalizePhone(process.env.GTEX_TEST_PHONE || "");
  return process.argv.includes("--dev")
    && process.env.GTEX_ALLOW_REPEAT_TEST_APPLICATIONS==="true"
    && ["127.0.0.1","localhost","::1"].includes(process.env.HOST || "127.0.0.1")
    && !process.env.PUBLIC_ORIGIN
    && !process.env.TRUSTED_PROXY_IPS
    && ["127.0.0.1","::1"].includes(clientIp || "")
    && ["127.0.0.1","localhost","[::1]"].includes(new URL(request.url).hostname)
    && Boolean(allowed && allowed===phone);
}

export function allowTestRateLimitBypass(request:Request,channel:"sms"|"email",destination:string,clientIp?:string) {
 const allowed=channel==="sms"?normalizePhone(process.env.GTEX_TEST_PHONE||""):process.env.GTEX_TEST_EMAIL?.trim().toLowerCase();
 const actual=channel==="sms"?normalizePhone(destination):destination.trim().toLowerCase();
 return process.env.GTEX_DISABLE_TEST_RATE_LIMITS==="true"
   && process.argv.includes("--dev")
   && ["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1")
   && !process.env.PUBLIC_ORIGIN && !process.env.TRUSTED_PROXY_IPS
   && ["127.0.0.1","::1"].includes(clientIp||"")
   && ["127.0.0.1","localhost","[::1]"].includes(new URL(request.url).hostname)
   && Boolean(allowed&&actual===allowed);
}
