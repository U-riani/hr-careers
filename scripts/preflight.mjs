// Read-only deployment configuration check. Does not send messages or open the database.
const errors=[],warnings=[];
const required=(key)=>{if(!process.env[key]?.trim())errors.push(key+" is required.");};
const origin=(key)=>{try{const u=new URL(process.env[key]||"");if(u.protocol!=="https:"||u.href!==u.origin+"/"||u.username||u.password||["localhost","127.0.0.1","[::1]"].includes(u.hostname))throw Error();return u.origin;}catch{errors.push(key+" must be the public HTTPS origin.");return "";}}
if(Number(process.versions.node.split(".")[0])<24)errors.push("Node.js 24 or newer required.");
required("GTEX_OWNER_EMAIL");required("GTEX_DATA_DIR");
const publicOrigin=origin("PUBLIC_ORIGIN");
if(process.env.GTEX_ALLOW_REPEAT_TEST_APPLICATIONS==="true"||process.env.GTEX_DISABLE_TEST_RATE_LIMITS==="true")errors.push("Disable local testing exceptions before production.");
if(process.env.GTEX_TEST_PHONE||process.env.GTEX_TEST_EMAIL)warnings.push("Remove local test contacts from production configuration.");
required("GMAIL_USER");required("GMAIL_PASS");
if(!/^[a-fA-F0-9]{64}$/.test(process.env.GTEX_VERIFICATION_SECRET||""))errors.push("GTEX_VERIFICATION_SECRET must contain 64 hexadecimal characters.");
if(process.env.GTEX_GUEST_TRACKING_ENABLED==="true"){
 const track=origin("GTEX_TRACKING_ORIGIN");if(track&&publicOrigin&&track!==publicOrigin)errors.push("Tracking and public origins must match.");
 if(!process.env.GOSMS_API_KEY||!process.env.GOSMS_SENDER)warnings.push("SMS tracking is unavailable until GoSMS is configured.");
}else warnings.push("Guest tracking is disabled.");
if(!process.env.TRUSTED_PROXY_IPS)warnings.push("Confirm the trusted reverse proxy IP configuration.");
for(const warning of warnings)console.warn("WARNING:",warning);
for(const error of errors)console.error("ERROR:",error);
if(errors.length)process.exitCode=1;else console.log("Configuration checks passed. Real delivery, database restoration, security, dependency audit and browser testing remain required.");
