// Local read-only diagnostics. No messages sent, no secrets, addresses or tokens printed.
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const ref=(process.argv[2]||"").trim().toUpperCase();
const channel=process.argv[3]||"email";
if(!/^GTX-[A-F0-9]{10}$/.test(ref)||!["email","sms"].includes(channel)){
 console.error("Usage: npm run track:check -- GTX-XXXXXXXXXX email");
 process.exitCode=1;
}else{
 const rl=createInterface({input:process.stdin,output:process.stdout});
 let contact;
 try{contact=(await rl.question("Enter the contact used on the tracking form: ")).trim();}finally{rl.close();}
 if(channel==="email")contact=contact.toLowerCase();
 else{contact=contact.replace(/[\s().-]/g,"");if(/^5\d{8}$/.test(contact))contact="+995"+contact;else if(/^995\d{9}$/.test(contact))contact="+"+contact;else if(contact.startsWith("00"))contact="+"+contact.slice(2);}
 const db=new DatabaseSync(resolve(process.env.GTEX_DATA_DIR||"data","gtex.sqlite"),{readOnly:true});
 try{
  const row=db.prepare("SELECT a.id,a.is_test,g.application_id,g.email_destination,g.sms_destination FROM applications a LEFT JOIN guest_application_access g ON g.application_id=a.id WHERE a.reference=?").get(ref);
  console.log("Tracking enabled:",process.env.GTEX_GUEST_TRACKING_ENABLED==="true");
  console.log("Selected provider configured:",channel==="email"?Boolean(process.env.GMAIL_USER?.trim()&&process.env.GMAIL_PASS?.replace(/\s/g,"")):Boolean(process.env.GOSMS_API_KEY?.trim()&&process.env.GOSMS_SENDER?.trim()));
  try{const u=new URL(process.env.GTEX_TRACKING_ORIGIN||process.env.PUBLIC_ORIGIN||"");console.log("Tracking origin valid:",u.href===u.origin+"/"&&(u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname)));}catch{console.log("Tracking origin valid: false");}
  console.log("Application found:",Boolean(row));
  if(row){
   console.log("Tracking record exists:",Boolean(row.application_id));
   console.log("Marked test application:",row.is_test===1);
   console.log("Verified email exists:",Boolean(row.email_destination));
   console.log("Verified SMS exists:",Boolean(row.sms_destination));
   const stored=channel==="email"?row.email_destination:row.sms_destination;
   console.log("Selected contact matches verified destination:",Boolean(stored&&contact===stored));
   console.log("Latest queue jobs:");
   console.table(db.prepare("SELECT status,attempts,created_at,updated_at,next_attempt_at FROM tracking_notification_jobs WHERE application_id=? AND channel=? ORDER BY created_at DESC,rowid DESC LIMIT 5").all(row.id,channel).map(j=>({...j,next_attempt_at:new Date(j.next_attempt_at).toISOString()})));
   console.log("Latest provider attempts:");
   console.table(db.prepare("SELECT status,created_at FROM guest_notification_attempts WHERE application_id=? AND channel=? ORDER BY created_at DESC,rowid DESC LIMIT 5").all(row.id,channel));
  }
 }finally{db.close();}
}
