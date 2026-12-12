import { one, AppError, errorResponse } from "@/lib/gtex-db";
import { getCandidate } from "./candidate-accounts";
import { guestApplication } from "./guest-tracking";
import { guestTrackingEnabled } from "./notifications";

const privateHeaders = {
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff",
  "X-Robots-Tag":"noindex, nofollow",
  "Referrer-Policy":"no-referrer",
  "Cross-Origin-Resource-Policy":"same-origin",
};

export function candidateCVDownload(request:Request, scope:"guest"|"candidate") {
  try {
    const reference=new URL(request.url).searchParams.get("ref")||"";
    const notFound=()=>new AppError(404,"ფაილი ვერ მოიძებნა ან წვდომის ვადა ამოიწურა.");
    if(!/^GTX-[A-F0-9]{10}$/.test(reference))throw notFound();
    let applicationId:string|undefined;
    if(scope==="guest") {
      if(!guestTrackingEnabled())throw notFound();
      const application=guestApplication(request);
      if(!application||application.snapshot.reference!==reference)throw notFound();
      applicationId=one<{id:string}>("SELECT id FROM applications WHERE reference=?",reference)?.id;
    } else {
      const account=getCandidate(request);
      if(!account)throw notFound();
      applicationId=one<{id:string}>("SELECT a.id FROM applications a JOIN candidate_account_applications c ON c.application_id=a.id WHERE a.reference=? AND c.account_id=?",reference,account.id)?.id;
    }
    if(!applicationId)throw notFound();
    const file=one<{original_name:string;content:Uint8Array<ArrayBuffer>}>(
      "SELECT f.original_name,b.content FROM candidate_files f JOIN node_cv_files b ON b.storage_key=f.storage_key WHERE f.application_id=? ORDER BY f.uploaded_at,f.id LIMIT 1",applicationId);
    if(!file)throw notFound();
    const name=encodeURIComponent(file.original_name).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
    return new Response(request.method==="HEAD"?null:file.content,{headers:{
      ...privateHeaders,
      "Content-Type":"application/octet-stream",
      "Content-Disposition":"attachment; filename*=UTF-8''"+name,
      "Content-Length":String(file.content.byteLength),
    }});
  }catch(error){return errorResponse(error);}
}
