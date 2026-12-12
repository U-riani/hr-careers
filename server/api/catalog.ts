import { getCatalog,getSettings,errorResponse } from "@/lib/gtex-db";
import { ensureSeed } from "@/lib/gtex-seed";
export async function GET(){
 try{await ensureSeed();const [catalog,s]=await Promise.all([getCatalog(),getSettings()]);return Response.json({catalog,settings:{recruitment_email:s.recruitment_email,privacy_email:s.privacy_email,privacy_version:s.privacy_version,retention_days:s.retention_days,company_name:s.company_name}},{headers:{"Cache-Control":"no-store"}});}
 catch(e){return errorResponse(e);}
}
