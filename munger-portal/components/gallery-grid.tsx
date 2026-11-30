"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatEventDate, galleryPhotoUrl, type GalleryPhoto } from "@/lib/website-content-api";

// Grid of event photos; a click opens the photo large, with arrows (and the keyboard) to move through them.
export function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : photos[open];

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, photos.length]);

  return (
    <>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group block w-full overflow-hidden rounded-[10px] border border-line bg-card text-left"
            >
              <span className="block aspect-[4/3] overflow-hidden bg-paper-dim">
                {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
                <img
                  src={galleryPhotoUrl(p)}
                  alt={p.captionEn}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </span>
              <span className="block px-3 py-2.5">
                <span className="line-clamp-2 block text-[13.5px] font-semibold leading-snug text-ink">{p.captionHi || p.captionEn}</span>
                {p.captionHi && <span className="line-clamp-1 block text-[12px] text-ink-soft">{p.captionEn}</span>}
                {p.eventDate && <span className="mt-1 block font-mono text-[11px] text-ink-soft/80">{formatEventDate(p.eventDate)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {current && open !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setOpen(null)}
        >
          <button
            type="button"
            aria-label="Close"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setOpen(null)}
          >
            <X className="h-6 w-6" />
          </button>
          {photos.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              className="absolute left-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:left-6"
              onClick={(e) => {
                e.stopPropagation();
                setOpen((open - 1 + photos.length) % photos.length);
              }}
            >
              <ChevronLeft className="h-7 w-7" />
            </button>
          )}
          <figure className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
            <img src={galleryPhotoUrl(current)} alt={current.captionEn} className="mx-auto max-h-[78vh] w-auto rounded-md object-contain" />
            <figcaption className="mt-3 text-center text-white">
              <span className="block text-[15px] font-semibold">{current.captionHi || current.captionEn}</span>
              {current.captionHi && <span className="block text-[13px] text-white/75">{current.captionEn}</span>}
              {current.eventDate && (
                <span className="mt-1 block font-mono text-[12px] text-white/60">{formatEventDate(current.eventDate)}</span>
              )}
            </figcaption>
          </figure>
          {photos.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              className="absolute right-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:right-6"
              onClick={(e) => {
                e.stopPropagation();
                setOpen((open + 1) % photos.length);
              }}
            >
              <ChevronRight className="h-7 w-7" />
            </button>
          )}
        </div>
      )}
    </>
  );
}
