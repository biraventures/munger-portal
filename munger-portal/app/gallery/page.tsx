"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { GalleryGrid } from "@/components/gallery-grid";
import { fetchPublicGallery, type GalleryPhoto } from "@/lib/website-content-api";

export default function GalleryPage() {
  const [photos, setPhotos] = useState<GalleryPhoto[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetchPublicGallery()
      .then(setPhotos)
      .catch(() => setError(true));
  }, []);

  return (
    <div>
      <SiteHeader />
      <main className="min-h-[60vh] bg-paper py-14">
        <div className="mx-auto max-w-6xl px-6">
          <span className="mb-2.5 block font-mono text-[12.5px] uppercase tracking-[0.14em] text-ganga-teal">फोटो गैलरी</span>
          <h1 className="mb-8 font-display text-3xl font-semibold text-ink">Photo Gallery</h1>
          {error ? (
            <p className="text-ink-soft">The gallery could not be loaded. Please try again later.</p>
          ) : !photos ? (
            <p className="flex items-center gap-2 text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </p>
          ) : photos.length === 0 ? (
            <p className="text-ink-soft">No photos yet.</p>
          ) : (
            <GalleryGrid photos={photos} />
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
