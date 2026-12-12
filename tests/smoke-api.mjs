// Synthetic local-only end-to-end checks. Never run this on the hosted site.
import assert from "node:assert/strict";
const base=new URL(process.argv[2]);
assert.ok(["localhost","127.0.0.1"].includes(base.hostname),"Local preview only");
const {catalog,settings}=await (await fetch(new URL("/api/catalog",base))).json();
const vacancy=catalog.vacancies.find(v=>v.slug==="cashier-consultant");
assert.ok(vacancy);
const phone="+99550000"+String(crypto.getRandomValues(new Uint32Array(1))[0]%10000).padStart(4,"0");
const make=(token,otherPhone=phone)=>({vacancy_id:vacancy.id,full_name:"სატესტო კანდიდატი CV",phone:otherPhone,email:"",preferences:[{city_id:"tbilisi",location_id:"east-point",preferred_branch_id:null}],answers:Object.fromEntries(vacancy.questions.map(q=>[q.id,"yes"])),comment:"",linkedin:"",source:"website",consent:true,consent_version:settings.privacy_version,token,website:""});
async function submit(payload,cv){const body=new FormData();body.append("payload",JSON.stringify(payload));if(cv)body.append("cv",cv);const res=await fetch(new URL("/api/apply",base),{method:"POST",body});return {status:res.status,body:await res.json()};}
const token=crypto.randomUUID();
const doc="%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n";
const file=new File([doc],"test-cv.pdf",{type:"application/pdf"});
const created=await submit(make(token),file);
assert.equal(created.status,201,JSON.stringify(created.body));
assert.match(created.body.reference,/^GTX-[A-F0-9]{10}$/);
const retry=await submit(make(token));assert.equal(retry.status,200);assert.equal(retry.body.reference,created.body.reference);
const duplicate=await submit(make(crypto.randomUUID()));assert.equal(duplicate.status,409);
const invalid=await submit(make(crypto.randomUUID(),"+995500010002"),new File(["not a PDF"],"fake.pdf",{type:"application/pdf"}));assert.equal(invalid.status,400);
const denied=await fetch(new URL("/api/admin?view=overview",base));assert.equal(denied.status,403);
console.log("PASS: actual CV upload, idempotent retry, duplicate rejection, invalid CV rejection, unauthenticated admin access denied.");
