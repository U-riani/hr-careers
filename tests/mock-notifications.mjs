// Test-only transport; loaded explicitly by the isolated smoke test.
import { appendFileSync } from "node:fs";
const inbox=process.env.GTEX_TEST_INBOX;
if(!inbox||process.env.GOSMS_API_KEY!=="synthetic-test-key"||process.env.GMAIL_REFRESH_TOKEN!=="synthetic-test-token") throw new Error("Unsafe mock configuration");
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
  const url=new URL(typeof input==="string"||input instanceof URL?input:input.url);
  if(url.hostname==="127.0.0.1"||url.hostname==="localhost")return originalFetch(input,init);
  if(url.href==="https://api.gosms.ge/api/sendsms"){
    const data=JSON.parse(init.body);
    appendFileSync(inbox,JSON.stringify({channel:"sms",to:data.to,text:data.text})+"\n");
    return Response.json({success:true,messageId:123});
  }
  if(url.href==="https://oauth2.googleapis.com/token")return Response.json({access_token:"synthetic"});
  if(url.href==="https://gmail.googleapis.com/gmail/v1/users/me/messages/send"){
    const mime=Buffer.from(JSON.parse(init.body).raw,"base64url").toString();
    const body=mime.split("\r\n\r\n")[1];
    appendFileSync(inbox,JSON.stringify({channel:"email",text:Buffer.from(body,"base64").toString()})+"\n");
    return Response.json({id:"synthetic-email"});
  }
  throw new Error("Unexpected outbound test request");
};
