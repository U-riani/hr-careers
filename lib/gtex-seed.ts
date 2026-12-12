import { batch, one, statement, now } from "./gtex-db";

const cities=[["tbilisi","თბილისი"],["rustavi","რუსთავი"],["gori","გორი"],["kutaisi","ქუთაისი"],["batumi","ბათუმი"]];
const locations=[
 ["gldani","tbilisi","გლდანი","district","Gldani"],
 ["dighomi","tbilisi","დიღომი","district","Dighomi"],
 ["saburtalo","tbilisi","საბურთალო","district","Saburtalo"],
 ["tbilisi-mall","tbilisi","თბილისი მოლი","mall","Tbilisi Mall"],
 ["city-mall","tbilisi","სითი მოლი","mall","City Mall, სიტი მოლი"],
 ["tsintsadze","tbilisi","ცინცაძე (აქსისი)","street","Tsintsadze, Axis, ცინცაძის ქუჩა"],
 ["pekini","tbilisi","პეკინის გამზირი","street","Pekini, პეკინი"],
 ["chavchavadze","tbilisi","ჭავჭავაძე","street","Chavchavadze, ჭავჭავაძის გამზირი"],
 ["central","tbilisi","თბილისი ცენტრალი","mall","Central, Tbilisi Central, ცენტრალი"],
 ["marjanishvili","tbilisi","მარჯანიშვილი","district","Marjanishvili"],
 ["varketili","tbilisi","ვარკეთილი","district","Varketili"],
 ["east-point","tbilisi","ისთ ფოინთი","mall","East Point, ისთ ფოინთ"],
 ["rustavi-mall","rustavi","რუსთავი მოლი","mall","Rustavi Mall"],
 ["grand-mall","batumi","გრანდ მოლი","mall","Grand Mall"],
 ["metro-city","batumi","მეტრო სითი","mall","Metro City"],
];
const brands=[["penti","Penti"],["matalan","Matalan"],["ovs","OVS"],["terranova","Terranova"],["kiabi","KIABI"],["enza","Enza Home"],["english-home","English Home"],["principe","Principe"]];
const branches=[
 ["penti-axis","tbilisi","tsintsadze","penti","Penti — აქსისი","ცინცაძის ქ. 12, სავაჭრო ცენტრი „აქსისი“"],
 ["penti-pekini","tbilisi","pekini","penti","Penti — პეკინი","პეკინის გამზ. 2"],
 ["ovs-pekini","tbilisi","pekini","ovs","OVS — პეკინი","პეკინის გამზ. 10"],
 ["ovs-tbilisi-mall","tbilisi","tbilisi-mall","ovs","OVS — თბილისი მოლი",""],
 ["ovs-city-mall","tbilisi","city-mall","ovs","OVS — სითი მოლი",""],
 ["terranova-central","tbilisi","central","terranova","Terranova — თბილისი ცენტრალი",""],
 ["english-east","tbilisi","east-point","english-home","English Home — ისთ ფოინთი",""],
 ["kiabi-east","tbilisi","east-point","kiabi","KIABI — ისთ ფოინთი",""],
 ["enza-east","tbilisi","east-point","enza","Enza Home — ისთ ფოინთი",""],
 ["penti-rustavi","rustavi","rustavi-mall","penti","Penti — რუსთავი მოლი",""],
 ["ovs-grand","batumi","grand-mall","ovs","OVS — გრანდ მოლი",""],
 ["enza-grand","batumi","grand-mall","enza","Enza Home — გრანდ მოლი",""],
 ["penti-metro","batumi","metro-city","penti","Penti — მეტრო სითი",""],
];
const questions=[
 ["q-sales","გაქვთ მომხმარებელთა მომსახურების ან გაყიდვების გამოცდილება?",15,0,0],
 ["q-cash","გიმუშავიათ სალარო პროგრამასთან?",15,0,0],
 ["q-shift","შეგიძლიათ ცვლებში მუშაობა?",20,1,1],
 ["q-weekend","შეგიძლიათ შაბათ-კვირას მუშაობა გრაფიკის შესაბამისად?",15,1,1],
 ["q-location","შეგიძლიათ თქვენ მიერ არჩეულ სამუშაო ლოკაციაზე გრაფიკის შესაბამისად დროულად გამოცხადება?",15,1,1],
] as const;
export async function ensureSeed(){
 if(await one("SELECT value FROM settings WHERE key = ?","seed_initialized"))return;
 const date=now(),vacancy="seed-cashier";
 const settings={
  company_name:"შპს GTEX",recruitment_email:"vacancy@gtex.ge",privacy_email:"vacancy@gtex.ge",whatsapp_number:"",
  sender_name:"GTEX HR",signature:"GTEX-ის HR გუნდი",retention_days:"365",retention_auto:"0",privacy_version:"2026-11-29-v1",
 };
 await batch([
 ...cities.map(([id,name],i)=>statement("INSERT OR IGNORE INTO cities(id,name,sort_order) VALUES (?,?,?)",id,name,i)),
 ...locations.map(([id,city,name,type,aliases],i)=>statement("INSERT OR IGNORE INTO locations(id,city_id,name,type,aliases,sort_order) VALUES (?,?,?,?,?,?)",id,city,name,type,aliases,i)),
 ...brands.map(([id,name])=>statement("INSERT OR IGNORE INTO brands(id,name) VALUES (?,?)",id,name)),
 ...branches.map(([id,city,location,brand,name,address])=>statement("INSERT OR IGNORE INTO branches(id,city_id,location_id,brand_id,name,address) VALUES (?,?,?,?,?,?)",id,city,location,brand,name,address)),
 statement("INSERT OR IGNORE INTO vacancies(id,slug,title,summary,introduction,duties,requirements,skills,benefits,category,department,employment,schedule,contract,duration,format,status,published_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
 vacancy,"cashier-consultant","მოლარე-კონსულტანტი","შემოუერთდი GTEX-ის გუნდს და აირჩიე შენთვის მოსახერხებელი სამუშაო ლოკაცია.","GTEX 2007 წლიდან აერთიანებს საერთაშორისო ბრენდებს ტანსაცმლის, ავეჯისა და სახლის აქსესუარების მიმართულებით. კომპანიას აქვს 35-ზე მეტი მაღაზია საქართველოს სხვადასხვა ქალაქში.",
 "მომხმარებელთა მომსახურება და საქონლის შეძენასთან დაკავშირებული ანგარიშსწორება კომპანიის სტანდარტების შესაბამისად.\nსალაროს პროცედურებისა და თანმდევი დოკუმენტაციის სიზუსტის დაცვა.\nკოლექციის მიღებაში, საქონლის ინვენტარიზაციასა და სხვაობების გამოვლენაში მონაწილეობა.\nმომხმარებლის კონსულტირება და პროდუქციის შესახებ სრული ინფორმაციის მიწოდება.",
 "მსგავს პოზიციაზე მუშაობის გამოცდილება სასურველია.\nუცხო ენის საკომუნიკაციო დონეზე ცოდნა სასურველია.",
 "ეფექტური კომუნიკაცია.\nგუნდური მუშაობა.\nპასუხისმგებლობის მაღალი გრძნობა.",
 "","retail","საცალო ვაჭრობა","full","shift","standard","კვირაში 5 დღე","onsite","active","2026-11-29T00:00:00.000Z",date,date),
 ...branches.map(([id,city,location,brand])=>statement("INSERT OR IGNORE INTO vacancy_locations(id,vacancy_id,city_id,location_id,branch_id,brand_id) VALUES (?,?,?,?,?,?)","work-"+id,vacancy,city,location,id,brand)),
 ...questions.map(([id,prompt,weight,required,attention],i)=>statement("INSERT OR IGNORE INTO screening_questions(id,vacancy_id,prompt,type,desired,weight,required,attention,sort_order) VALUES (?,?,?,'yesno','yes',?,?,?,?)",id,vacancy,prompt,weight,required,attention,i)),
 statement("INSERT OR IGNORE INTO message_templates(id,channel,name,subject,body) VALUES (?,?,?,?,?)","email-interview","email","ინტერვიუზე მოწვევა","GTEX | ინტერვიუზე მოწვევა — {position}","გამარჯობა, {name}!\n\nმადლობა GTEX-ში დაინტერესებისთვის. გიწვევთ გასაუბრებაზე პოზიციაზე: {position}.\nთარიღი და დრო: {interview_date}\nლოკაცია: {address}\nსაკონტაქტო პირი: {contact}\n\n{signature}"),
 statement("INSERT OR IGNORE INTO message_templates(id,channel,name,subject,body) VALUES (?,?,?,?,?)","whatsapp-interview","whatsapp","ინტერვიუზე მოწვევა","","გამარჯობა, {name}! GTEX-იდან გიკავშირდებით. გიწვევთ გასაუბრებაზე: {position}. თარიღი/დრო: {interview_date}. მისამართი: {address}. საკონტაქტო პირი: {contact}. {signature}"),
 ...Object.entries(settings).map(([key,value])=>statement("INSERT OR IGNORE INTO settings(key,value) VALUES (?,?)",key,value)),
 statement("INSERT OR IGNORE INTO settings(key,value) VALUES ('seed_initialized','1')"),
 ]);
}
