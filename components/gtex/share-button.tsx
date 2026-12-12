"use client";
import { useState } from "react";
import { Share2,Check } from "lucide-react";
export function ShareButton(){const [copied,setCopied]=useState(false);async function share(){try{if(navigator.share){await navigator.share({title:document.title,url:window.location.href});return;}await navigator.clipboard.writeText(window.location.href);setCopied(true);setTimeout(()=>setCopied(false),2500);}catch{setCopied(false);}}return <button className="button secondary" onClick={share}>{copied?<Check size={17}/>:<Share2 size={17}/>} {copied?"ბმული დაკოპირდა":"გაზიარება"}</button>;}
