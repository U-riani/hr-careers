import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone,filterVacancies,matchingWorksites,preferredWorksites,calculateScore,csvEscape,formatTemplate,locationIncludes,dateText,tbilisiDateKey } from "../lib/gtex-model.ts";
const catalog={
 cities:[{id:"t",name:"თბილისი",active:1},{id:"b",name:"ბათუმი",active:1}],
 locations:[{id:"district",city_id:"t",name:"საბურთალო",parent_id:null},{id:"mall",city_id:"t",name:"სითი მოლი",aliases:"City Mall",parent_id:"district"},{id:"east",city_id:"t",name:"ისთ ფოინთი",parent_id:null},{id:"grand",city_id:"b",name:"გრანდ მოლი",parent_id:null}],
 brands:[{id:"one",name:"Brand One"},{id:"two",name:"Brand Two"}],
 branches:[{id:"a",name:"Brand One Mall",address:"მისამართი",location_id:"mall"},{id:"b",name:"Brand Two East",address:"",location_id:"east"}],
 vacancies:[{id:"cash",title:"მოლარე-კონსულტანტი",summary:"მაღაზია",department:"რითეილი",category:"retail",employment:"full",schedule:"shift",contract:"standard",published_at:"2026-11-29",format:"onsite",worksites:[{id:"w1",city_id:"t",location_id:"mall",brand_id:"one",branch_id:"a"},{id:"w2",city_id:"t",location_id:"east",brand_id:"two",branch_id:"b"},{id:"w3",city_id:"b",location_id:"grand",brand_id:"two",branch_id:"b2"}]},{id:"city_only",title:"ოფისი",summary:"ოფისის ვაკანსია",department:"",category:"office",employment:"full",schedule:"fixed",contract:"standard",published_at:"2026-11-28",format:"onsite",worksites:[{id:"w4",city_id:"t",location_id:null,branch_id:null,brand_id:null}]}],
};
test("normalizes Georgian phone and rejects non-phone inputs",()=>{assert.equal(normalizePhone("599 123 456"),"+995599123456");assert.equal(normalizePhone("00995599123456"),"+995599123456");assert.equal(normalizePhone("not a number"),null);});
test("city filters return unique vacancies, not one card per branch",()=>{assert.deepEqual(filterVacancies(catalog,{city:"t"}).map(v=>v.id),["cash","city_only"]);assert.equal(filterVacancies(catalog,{city:"b"}).length,1);});
test("selected district matches a configured descendant, city-only does not",()=>{assert.equal(locationIncludes(catalog.locations,"district","mall"),true);assert.deepEqual(filterVacancies(catalog,{city:"t",location:"district"}).map(v=>v.id),["cash"]);assert.equal(filterVacancies(catalog,{city:"t",location:"mall",brand:"two"}).length,0);});
test("optional brand filters match the same worksite and aliases work",()=>{assert.equal(filterVacancies(catalog,{city:"t",location:"east",brand:"two"}).length,1);assert.equal(filterVacancies(catalog,{city:"t",keyword:"City Mall"}).length,1);assert.equal(matchingWorksites(catalog,catalog.vacancies[0],{city:"t",location:"mall"}).length,1);});
test("any branch at selected location is eligible without specifying a brand",()=>{assert.equal(preferredWorksites(catalog,catalog.vacancies[0],{city_id:"t",location_id:"mall",preferred_branch_id:null}).length,1);assert.equal(preferredWorksites(catalog,catalog.vacancies[0],{city_id:"t",location_id:"mall",preferred_branch_id:"b"}).length,0);});
const qs=[{id:"1",prompt:"Experience",type:"yesno",desired:"yes",weight:15,attention:0},{id:"2",prompt:"Available",type:"yesno",desired:"yes",weight:65,attention:1}];
test("score is deterministic and CV is optional",()=>{assert.equal(calculateScore(qs,{"1":"yes","2":"yes"},true,false).score,95);assert.equal(calculateScore(qs,{"1":"yes","2":"yes"},true,true).score,100);const mismatch=calculateScore(qs,{"1":"yes","2":"no"},true,false);assert.equal(mismatch.flags,1);assert.equal(mismatch.score,30);});
test("CSV and template escaping",()=>{assert.equal(csvEscape("=1+1"),"'\"'=1+1\"".slice(1));assert.equal(formatTemplate("Hello {name}, {branch}",{name:"N"}),"Hello N, ");});

test("Georgian dates are deterministic with Tbilisi time and explicit calendar formatting",()=>{
 assert.equal(dateText("2026-12-12T10:00:00Z"),"12 დეკ. 2026");
 assert.equal(dateText("2026-12-12T10:00:00Z",true),"12 დეკ. 2026, 14:00");
 assert.equal(dateText("2026-12-11T20:00:00Z",true),"12 დეკ. 2026, 00:00");
 assert.equal(dateText("2026-12-12"),"12 დეკ. 2026");
 assert.equal(dateText("2026-12-12T10:00:00",true),"12 დეკ. 2026, 14:00");
 assert.equal(dateText(null),"—");
 assert.equal(dateText("invalid"),"invalid");
 assert.equal(tbilisiDateKey(new Date("2026-12-31T21:30:00Z")),"2027-01-01");
});
