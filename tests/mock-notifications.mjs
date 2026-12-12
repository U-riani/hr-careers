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
    const data=JSON.parse(init.body);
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
