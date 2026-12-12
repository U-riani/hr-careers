import { one, AppError, errorResponse } from "@/lib/gtex-db";
import { profileCV } from "./candidate-workspace";
import { getCandidate } from "./candidate-accounts";
import { guestApplication } from "./guest-tracking";
import { guestTrackingEnabled } from "./notifications";

export type CVScope = "guest"|"candidate"|"profile";
type StoredCV = { original_name:string; mime:string; content:Uint8Array<ArrayBuffer> };

const privateHeaders = {
  "Cache-Control":"private, no-store",
  "X-Content-Type-Options":"nosniff",
  "X-Robots-Tag":"noindex, nofollow",
  "Referrer-Policy":"no-referrer",
  "Cross-Origin-Resource-Policy":"same-origin",
};

export function getAuthorizedCV(request:Request,scope:CVScope):StoredCV {
  const reference=new URL(request.url).searchParams.get("ref")||"";
  const notFound=()=>new AppError(404,"ფაილი ვერ მოიძებნა ან წვდომის ვადა ამოიწურა.");
  if(scope==="profile"){const account=getCandidate(request);const file=account?profileCV(account.id,reference):null;if(!file)throw notFound();return {original_name:file.name,mime:file.mime,content:file.bytes};}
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
  const file=one<StoredCV>(
    "SELECT f.original_name,f.mime,b.content FROM candidate_files f JOIN node_cv_files b ON b.storage_key=f.storage_key WHERE f.application_id=? ORDER BY f.uploaded_at,f.id LIMIT 1",applicationId);
  if(!file)throw notFound();
  return file;
}

export function canPreviewCV(file:StoredCV) {
  return file.mime==="application/pdf" && /\.pdf$/i.test(file.original_name)
    && new TextDecoder().decode(file.content.subarray(0,5))==="%PDF-";
}

export function candidateCVDownload(request:Request,scope:CVScope) {
  try {
    const file=getAuthorizedCV(request,scope);
    const preview=new URL(request.url).searchParams.get("mode")==="preview";
    if(preview&&!canPreviewCV(file))throw new AppError(415,"ამ ფორმატის წინასწარი ნახვა მიუწვდომელია. ჩამოტვირთეთ ფაილი.");
    const name=encodeURIComponent(file.original_name).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
    return new Response(request.method==="HEAD"?null:file.content,{headers:{
      ...privateHeaders,
      "Content-Type":preview?"application/pdf":"application/octet-stream",
      "Content-Disposition":(preview?"inline":"attachment")+"; filename*=UTF-8''"+name,
      "Content-Length":String(file.content.byteLength),
      "Content-Security-Policy":preview?"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'":"default-src 'none'; frame-ancestors 'none'",
      "X-Frame-Options":preview?"SAMEORIGIN":"DENY",
    }});
  }catch(error){return errorResponse(error);}
}
