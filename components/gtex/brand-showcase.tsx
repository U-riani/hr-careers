"use client";

import { useState, type CSSProperties } from "react";
import type { Brand } from "@/lib/gtex-model";

type BrandArtwork = { image?: string; accent: string; category: string };

// Optimized, locally hosted copies of the artwork on GTEX's official brand
// pages. New directory brands without an image retain a readable text tile.
const brandImages = "/brands/";
const artwork: Record<string, BrandArtwork> = {
  penti: { image: brandImages + "penti.webp", accent: "#b52b58", category: "მოდა და აქსესუარები" },
  matalan: { image: brandImages + "matalan.webp", accent: "#b82839", category: "ოჯახის მოდა" },
  ovs: { image: brandImages + "ovs.webp", accent: "#d9a211", category: "მოდა" },
  terranova: { image: brandImages + "terranova.webp", accent: "#b6322d", category: "ყოველდღიური მოდა" },
  kiabi: { image: brandImages + "kiabi.webp", accent: "#173e71", category: "ოჯახის მოდა" },
  enza: { image: brandImages + "enza.webp", accent: "#3887ad", category: "ავეჯი და ინტერიერი" },
  "english-home": { image: brandImages + "english-home.webp", accent: "#304765", category: "სახლის აქსესუარები" },
  principe: { image: brandImages + "principe.webp", accent: "#302c29", category: "მოდა და აქსესუარები" },
  daiso: { accent: "#ce3455", category: "სახლის ნივთები" },
};

const brandNames: Record<string, string> = {
  penti: "penti",
  matalan: "matalan",
  ovs: "ovs",
  terranova: "terranova",
  kiabi: "kiabi",
  "enza home": "enza",
  "english home": "english-home",
  principe: "principe",
  daiso: "daiso",
};

function BrandTile({ brand }: { brand: Brand }) {
  const art = artwork[brand.id] ?? artwork[brandNames[brand.name.trim().toLowerCase()]] ?? { accent: "#5b6068", category: "GTEX-ის ბრენდი" };
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const loaded = Boolean(art.image && loadedImage === art.image);
  return (
    <li className="brand-tile" style={{ "--brand-tone": art.accent } as CSSProperties}>
      <div className="brand-mark" aria-hidden="true">
        <span className={"brand-mark-fallback" + (loaded ? " is-labelled" : "")}>{brand.name}</span>
        {art.image && (
          <img
            src={art.image}
            alt=""
            decoding="async"
            loading="lazy"
            referrerPolicy="no-referrer"
            className={loaded ? "is-loaded" : undefined}
            onLoad={() => setLoadedImage(art.image!)}
            onError={() => setLoadedImage(null)}
            ref={node => { if (node?.complete && node.naturalWidth) setLoadedImage(art.image!); }}
          />
        )}
      </div>
      <div className="brand-caption">
        <strong>{brand.name}</strong>
        <span>{art.category}</span>
      </div>
    </li>
  );
}

export function BrandShowcase({ brands }: { brands: Brand[] }) {
  if (!brands.length) return null;
  return (
    <section className="brand-showcase" aria-labelledby="brands-heading">
      <div className="brand-showcase-heading">
        <div>
          <span className="eyebrow-mini red-text">ჩვენი ბრენდები</span>
          <h3 id="brands-heading">განსხვავებული ბრენდები. ერთი გუნდი.</h3>
        </div>
        <p>მოდა, ავეჯი და სახლის აქსესუარები — აღმოაჩინე შენი შესაძლებლობები GTEX-ში.</p>
      </div>
      <ul className="brand-grid">
        {brands.map(brand => <BrandTile key={brand.id} brand={brand} />)}
      </ul>
    </section>
  );
}
