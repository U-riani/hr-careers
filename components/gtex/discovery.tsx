"use client";
import { useMemo,useState,useEffect } from "react";
import { MapPin,Search,Clock3,BriefcaseBusiness,Store,SlidersHorizontal,Building2,CheckCircle2,MapPinned,ChevronDown } from "lucide-react";
import { BrandShowcase } from "@/components/gtex/brand-showcase";
import { type Catalog,type Vacancy,type SearchFilters,CATEGORIES,EMPLOYMENT,SCHEDULES,CONTRACTS,label,filterVacancies,matchingWorksites,siteLabel,locationIncludes,dateText } from "@/lib/gtex-model";
const initialFilters:SearchFilters={city:"",location:"",brand:"",branch:"",category:"",employment:"",schedule:"",contract:"",keyword:"",sort:"newest"};
function paramsFrom(f:SearchFilters){const p=new URLSearchParams();for(const [k,v] of Object.entries(f))if(v&&v!=="newest")p.set(k,v);return p;}
function applyLink(v:Vacancy,f:SearchFilters,path="/apply/"){const p=new URLSearchParams();if(f.city)p.set("city",f.city);if(f.location)p.set("location",f.location);return path+encodeURIComponent(v.slug)+(p.size?"?"+p.toString():"");}
export function SelectField({label:caption,value,onChange,options,blank="ყველა",disabled=false}:{label:string;value:string;onChange:(s:string)=>void;options:{value:string;label:string}[];blank?:string;disabled?:boolean}){return <label className="field"><span>{caption}</span><div className="select-wrap"><select disabled={disabled} value={value} onChange={e=>onChange(e.target.value)}><option value="">{blank}</option>{options.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select><ChevronDown className="select-chevron" size={16}/></div></label>;}
function jobCard({catalog,vacancy,filters}: {catalog:Catalog;vacancy:Vacancy;filters:SearchFilters}){
 const sites=matchingWorksites(catalog,vacancy,filters);
 const matches=sites.length?sites:vacancy.worksites;
 const locs=[...new Set(matches.map(w=>siteLabel(catalog,w)))];
 const brands=[...new Set(matches.map(w=>catalog.brands.find(b=>b.id===w.brand_id)?.name).filter(Boolean))];
 const exactAddresses=[...new Set(matches.map(w=>catalog.branches.find(b=>b.id===w.branch_id)?.address).filter(Boolean))];
 return {matches,locs,brands,exactAddresses};
}
export function VacancyCard({catalog,vacancy:v,filters:f={}}:{catalog:Catalog;vacancy:Vacancy;filters?:SearchFilters}){
 const {matches,locs,brands,exactAddresses}=jobCard({catalog,vacancy:v,filters:f});
 return <article className="vacancy-card">
  <div className="vacancy-card-top"><div className="job-icon"><Store size={23}/></div><div className="job-title-group"><span className="eyebrow-mini">{label(CATEGORIES,v.category)}</span><h3><a href={applyLink(v,f,"/vacancies/")}>{v.title}</a></h3></div><span className="status-tag live"><span className="status-dot"/>აქტიური</span></div>
  <p className="job-summary">{v.summary||v.title}</p>
  <div className="job-location"><MapPin size={19}/><div>{locs.length?<><strong>{locs.slice(0,3).join(" • ")}</strong>{locs.length>3&&<span className="muted"> + კიდევ {locs.length-3} ლოკაცია</span>}</>:<strong>დისტანციური სამუშაო</strong>}
  {exactAddresses.length>0&&locs.length<=1&&<small>{exactAddresses.slice(0,2).join(" • ")}</small>}{matches.length>1&&<small>{matches.length} სამუშაო განთავსება</small>}</div></div>
  <div className="job-meta"><span><BriefcaseBusiness size={16}/>{label(EMPLOYMENT,v.employment)}</span><span><Clock3 size={16}/>{label(SCHEDULES,v.schedule)}</span>{v.duration&&<span>{v.duration}</span>}{!!v.salary_public&&v.salary_min!=null&&<span className="salary">{v.salary_min}{v.salary_max?"–"+v.salary_max:""} ₾</span>}</div>
  {brands.length>0&&<div className="brand-chips">{brands.slice(0,5).map(b=><span key={b}>{b}</span>)}{brands.length>5&&<span>+{brands.length-5}</span>}</div>}
  <div className="card-actions"><span className="muted small-text">{v.closes_at?"ბოლო ვადა: "+dateText(v.closes_at):"განაცხადები მიღების პროცესშია"}</span><a href={applyLink(v,f,"/vacancies/")} className="button secondary">დეტალები</a><a href={applyLink(v,f)} className="button primary">განაცხადის შევსება</a></div>
 </article>;
}
export function Discovery({catalog,initial={},home=false}:{catalog:Catalog;initial?:SearchFilters;home?:boolean}){
 const [filters,setFilters]=useState<SearchFilters>(()=>({...initialFilters,...initial}));
 const [advanced,setAdvanced]=useState(false);
 const result=useMemo(()=>filterVacancies(catalog,filters),[catalog,filters]);
 const city=filters.city||"",location=filters.location||"";
 const set=(key:keyof SearchFilters,value:string)=>setFilters(f=>({...f,[key]:value,...(key==="city"?{location:"",brand:"",branch:""}:key==="location"?{brand:"",branch:""}:key==="brand"?{branch:""}:{})}));
 useEffect(()=>{const p=paramsFrom(filters).toString();if(typeof window!=="undefined")window.history.replaceState(null,"",window.location.pathname+(p?"?"+p:""));},[filters]);
 const cityCount=(id:string)=>filterVacancies(catalog,{city:id}).length;
 const locCount=(id:string)=>filterVacancies(catalog,{city,location:id}).length;
 const chosenCity=catalog.cities.find(c=>c.id===city);
 const cityLocations=catalog.locations.filter(l=>l.city_id===city);
 const baseWorksites=catalog.vacancies.flatMap(v=>matchingWorksites(catalog,v,{city,location}));
 const bIds=new Set(baseWorksites.map(w=>w.brand_id)),branchIds=new Set(baseWorksites.filter(w=>!filters.brand||w.brand_id===filters.brand).map(w=>w.branch_id));
 const option=(map:Record<string,string>)=>Object.entries(map).map(([value,label])=>({value,label}));
 return <section className={"discovery "+(home?"home-discovery":"")} id="vacancies">
  <div className="container"><div className="search-panel">
   <div className="section-kicker"><MapPinned size={20}/><div><h2>სად გსურს მუშაობა?</h2><p>ჯერ აირჩიე ქალაქი, შემდეგ შენთვის მოსახერხებელი ლოკაცია.</p></div></div>
   <div className="city-choices" role="group" aria-label="აირჩიეთ ქალაქი">
    <button className={"city-choice "+(!city?"chosen":"")} onClick={()=>set("city","")} aria-pressed={!city}><MapPin size={19}/><span>ყველა ქალაქი</span><small>{catalog.vacancies.length}</small></button>
    {catalog.cities.map(c=><button className={"city-choice "+(city===c.id?"chosen":"")} key={c.id} onClick={()=>set("city",c.id)} aria-pressed={city===c.id}><MapPin size={19}/><span>{c.name}</span><small>{cityCount(c.id)}</small></button>)}
   </div>
   <div className="location-choices" aria-live="polite"><div className="location-caption"><strong>ლოკაცია {chosenCity?"· "+chosenCity.name:""}</strong><small>{city?"აირჩიე უბანი, მოლი ან ქუჩა":"ქალაქის არჩევის შემდეგ გამოჩნდება მისი ლოკაციები"}</small></div>
    {city?<div className="location-chips" role="group" aria-label="აირჩიეთ ლოკაცია"><button aria-pressed={!location} className={"location-chip "+(!location?"chosen":"")} onClick={()=>set("location","")}>ყველა ლოკაცია <span>{cityCount(city)}</span></button>{cityLocations.map(l=><button key={l.id} aria-pressed={location===l.id} className={"location-chip "+(location===l.id?"chosen":"")} onClick={()=>set("location",l.id)}>{l.name}<span>{locCount(l.id)}</span></button>)}</div>:<div className="location-placeholder"><MapPin size={17}/> აირჩიეთ სასურველი ქალაქი</div>}
   </div>
   <div className="search-row"><label className="search-input"><Search size={22}/><input value={filters.keyword||""} onChange={e=>set("keyword",e.target.value)} placeholder="მოძებნე პოზიცია ან მისამართი" aria-label="მოძებნე პოზიცია ან მისამართი"/></label><button className={"button secondary "+(advanced?"is-active":"")} aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><SlidersHorizontal size={17}/> დამატებითი ფილტრები</button><a href="#results" className="button primary"><Search size={18}/> იპოვე ვაკანსია</a></div>
   {advanced&&<div className="advanced-filters">
    <SelectField label="მიმართულება" value={filters.category||""} options={option(CATEGORIES)} onChange={v=>set("category",v)}/><SelectField label="განაკვეთი" value={filters.employment||""} options={option(EMPLOYMENT)} onChange={v=>set("employment",v)}/>
    <SelectField label="გრაფიკი" value={filters.schedule||""} options={option(SCHEDULES)} onChange={v=>set("schedule",v)}/><SelectField label="ხელშეკრულება" value={filters.contract||""} options={option(CONTRACTS)} onChange={v=>set("contract",v)}/>
    <SelectField label="ბრენდი (არასავალდებულო)" value={filters.brand||""} options={catalog.brands.filter(b=>bIds.has(b.id)).map(b=>({value:b.id,label:b.name}))} onChange={v=>set("brand",v)}/><SelectField label="კონკრეტული ფილიალი" value={filters.branch||""} options={catalog.branches.filter(b=>branchIds.has(b.id)).map(b=>({value:b.id,label:b.name}))} onChange={v=>set("branch",v)}/>
   </div>}
  </div>
  <div id="results" className="results-head"><div><span className="eyebrow-mini red-text">კარიერული შესაძლებლობები</span><h2>აქტიური ვაკანსიები <span className="count-badge">{result.length}</span></h2><p className="muted">{chosenCity?chosenCity.name+(location?" · "+(catalog.locations.find(l=>l.id===location)?.name||""):""):"ყველა ქალაქი"} · {result.length} შედეგი</p></div><label className="sort-control"><span>დალაგება</span><select value={filters.sort||"newest"} onChange={e=>set("sort",e.target.value)}><option value="newest">უახლესი</option><option value="closing">ვადის ამოწურვა</option><option value="city">ქალაქის მიხედვით</option></select></label></div>
  {result.length?<div className="vacancy-grid">{result.map(v=><VacancyCard key={v.id} catalog={catalog} vacancy={v} filters={filters}/>)}</div>:<div className="empty-state"><div className="empty-icon"><MapPin size={32}/></div><h3>ამ ლოკაციაზე ამჟამად აქტიური ვაკანსია არ გვაქვს</h3><p>სცადე სხვა უბანი, ქალაქი ან გაასუფთავე დამატებითი ფილტრები.</p><button className="button secondary" onClick={()=>setFilters({...initialFilters,city:city})}>ყველა ლოკაცია და ფილტრი</button>{city&&<button className="button text-button" onClick={()=>setFilters(initialFilters)}>ყველა ქალაქი</button>}</div>}
  </div>
 </section>;
}
export function Hero(){
 return <section className="hero"><div className="container hero-inner"><div className="hero-copy"><div className="hero-eyebrow"><span className="red-dot"/> კარიერა GTEX-ში</div><h1>იპოვე სამსახური<br/><em>შენთან ახლოს.</em></h1><p>შენი კარიერა GTEX-ში იწყება აქ. აირჩიე შენთვის მოსახერხებელი ქალაქი და ლოკაცია, და შემოუერთდი ჩვენს გუნდს.</p><div className="hero-pills"><span><CheckCircle2 size={19}/>მარტივი განაცხადი</span><span><CheckCircle2 size={19}/>CV არასავალდებულოა</span></div></div><div className="hero-visual" aria-hidden="true"><div className="map-road road-one"/><div className="map-road road-two"/><div className="map-road road-three"/><div className="map-road road-four"/><div className="map-block map-block-one"/><div className="map-block map-block-two"/><div className="map-block map-block-three"/><div className="map-pin main-pin"><MapPin size={42} strokeWidth={2.5}/></div><div className="map-pin pin-two"><Store size={25}/></div><div className="map-pin pin-three"><Building2 size={21}/></div><div className="map-overlay"><div className="map-overlay-icon"><MapPin size={25}/></div><div><small>შენი სასურველი ლოკაცია</small><strong>შენი შესაძლებლობები</strong></div><CheckCircle2 className="map-check" size={25}/></div><span className="visual-label">შენი გზა • შენი კარიერა</span></div></div></section>;
}
export function About({catalog}:{catalog:Catalog}){
 return <section id="about" className="about-section"><div className="container"><div className="about-head"><div><span className="eyebrow-mini red-text">GTEX-ის გუნდი</span><h2>შესაძლებლობები ყველა ნაბიჯზე</h2><p>2007 წლიდან GTEX აერთიანებს საერთაშორისო ბრენდებს ტანსაცმლის, ავეჯისა და სახლის აქსესუარების მიმართულებით და 35-ზე მეტ მაღაზიას საქართველოს სხვადასხვა ქალაქში.</p></div><div className="about-stats"><div><strong>35+</strong><span>მაღაზია</span></div><div><strong>{catalog.cities.length}</strong><span>ქალაქი</span></div><div><strong>2007</strong><span>დაარსების წელი</span></div></div></div><BrandShowcase brands={catalog.brands}/><div className="how-grid"><article><span className="how-icon"><MapPin/></span><div><h3>აირჩიე ლოკაცია</h3><p>იპოვე შენთან ახლოს არსებული შესაძლებლობები.</p></div></article><article><span className="how-icon"><BriefcaseBusiness/></span><div><h3>ნახე ვაკანსია</h3><p>გაეცანი პირობებს და შენთვის საინტერესო პოზიციას.</p></div></article><article><span className="how-icon"><CheckCircle2/></span><div><h3>შეავსე განაცხადი</h3><p>მარტივი ფორმა — CV-ის გარეშეც.</p></div></article></div></div></section>;
}
