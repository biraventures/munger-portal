"use client";

import { useEffect, useState } from "react";
import { dignitaryPhotoUrl, fetchPublicDignitaries, type Dignitary } from "@/lib/website-content-api";

// Photos of the PM, CM, Union MoHUA Minister, State UDHD Minister, ... on the right of the red strip, two to a row.
// The list, its order and the photos are managed by the Municipal Commissioner (Admin -> Website Content).
export function HeroDignitaries() {
  const [list, setList] = useState<Dignitary[]>([]);

  useEffect(() => {
    fetchPublicDignitaries()
      .then(setList)
      .catch(() => setList([]));
  }, []);

  if (list.length === 0) return null;

  return (
    <ul aria-label="Hon'ble dignitaries" className="grid w-full grid-cols-2 gap-x-4 gap-y-6 lg:w-[440px]">
      {list.map((d) => (
        <li key={d.id} className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, which next/image does not optimise */}
          <img
            src={dignitaryPhotoUrl(d)}
            alt={`${d.nameEn}, ${d.postEn}`}
            className="mb-2.5 h-24 w-24 rounded-full border-[3px] border-nnm-gold bg-white/10 object-cover object-top shadow-lg sm:h-28 sm:w-28"
          />
          {d.nameHi && <p className="font-display text-[15px] font-semibold leading-tight text-white">{d.nameHi}</p>}
          <p className="text-[12.5px] font-semibold leading-tight text-white/90">{d.nameEn}</p>
          {d.postHi && <p className="mt-1 text-[11.5px] leading-snug text-white/75">{d.postHi}</p>}
          <p className="mt-0.5 text-[10.5px] leading-snug text-white/60">{d.postEn}</p>
        </li>
      ))}
    </ul>
  );
}
