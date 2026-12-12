// Test-only transport; loaded explicitly by the isolated smoke test.
import nodemailer from "nodemailer";
import { appendFileSync } from "node:fs";
const inbox=process.env.GTEX_TEST_INBOX;
if(!inbox||process.env.GOSMS_API_KEY!=="synthetic-test-key"||process.env.GMAIL_PASS!=="synthetic-test-password") throw new Error("Unsafe mock configuration");
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
  const url=new URL(typeof input==="string"||input instanceof URL?input:input.url);
  if(url.hostname==="127.0.0.1"||url.hostname==="localhost")return originalFetch(input,init);
  if(url.href==="https://api.gosms.ge/api/sendsms"){
    if(!(init.body instanceof URLSearchParams))throw new Error("Expected form-encoded GoSMS payload");
    const data=Object.fromEntries(init.body);
    if(data.api_key!=="synthetic-test-key"||data.from!=="TEST"||!/^9955\d{8}$/.test(data.to))throw new Error("Unexpected GoSMS payload");
    appendFileSync(inbox,JSON.stringify({channel:"sms",to:data.to,text:data.text})+"\n");
    return Response.json({success:true,messageId:123});
  }
  throw new Error("Unexpected outbound test request");
};

nodemailer.createTransport = options => {
  if(options.host!=="smtp.gmail.com" || options.port!==465 || options.secure!==true ||
     options.tls?.rejectUnauthorized!==true || options.auth?.user!=="sender@example.test" ||
     options.auth?.pass!=="synthetic-test-password") throw new Error("Unexpected SMTP configuration");
  return {
    async sendMail(message) {
      appendFileSync(inbox,JSON.stringify({channel:"email",to:message.to.address,text:message.text})+"\n");
      return {messageId:"synthetic-email",accepted:[message.to.address]};
    },
    close() {},
  };
};
