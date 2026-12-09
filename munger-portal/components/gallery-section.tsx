"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GalleryGrid } from "@/components/gallery-grid";
import { fetchPublicGallery, type GalleryPhoto } from "@/lib/website-content-api";

const SHOWN = 8;

// The latest event photos on the home page, with a link to the full gallery. Hidden while the gallery is empty.
export function GallerySection() {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);

  useEffect(() => {
    fetchPublicGallery(SHOWN + 1)
      .then(setPhotos)
      .catch(() => setPhotos([]));
  }, []);

  if (photos.length === 0) return null;

  return (
    <section id="gallery" className="bg-paper py-20">
      <div className="mx-auto max-w-6xl px-6">
        <span className="mb-2.5 block font-mono text-[12.5px] uppercase tracking-[0.14em] text-ganga-teal">Photo gallery · फोटो गैलरी</span>
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-semibold text-ink">Important events</h2>
          <Link href="/gallery" className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-nnm-blue hover:underline">
            View all photos <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <GalleryGrid photos={photos.slice(0, SHOWN)} />
      </div>
    </section>
  );
}
