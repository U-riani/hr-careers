import { AppError } from "@/lib/gtex-db";
export async function validateCV(file:File){
 const ext=file.name.toLowerCase().split(".").pop();
 const expected:Record<string,string>={pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
 if(!ext||!expected[ext]||file.size>5*1024*1024||file.size<=0)throw new AppError(400,"CV უნდა იყოს PDF, DOC ან DOCX, მაქსიმუმ 5 MB.");
 if(file.type&&file.type!==expected[ext]&&file.type!=="application/octet-stream"&&!(ext==="docx"&&file.type==="application/zip"))throw new AppError(400,"ფაილის ტიპი არ შეესაბამება ფორმატს.");
 const bytes=new Uint8Array(await file.arrayBuffer());
 const valid=ext==="pdf"?new TextDecoder().decode(bytes.slice(0,5))==="%PDF-":ext==="doc"?[208,207,17,224,161,177,26,225].every((n,i)=>bytes[i]===n):bytes[0]===80&&bytes[1]===75&&new TextDecoder().decode(bytes).includes("word/");
 if(!valid)throw new AppError(400,"ფაილის შიგთავსი არ შეესაბამება მითითებულ ფორმატს.");
 const name=file.name.replace(/[^\p{L}\p{N} ._()-]/gu,"_").slice(-150);
 return {bytes,mime:expected[ext],name};
}
