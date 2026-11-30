"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { fetchPublicLinks, type WebsiteLink } from "@/lib/website-content-api";

// "Important links" to other government websites at the bottom of every public page, managed by the Municipal
// Commissioner (Admin -> Website Content). Hidden while the list is empty.
export function GovernmentLinks() {
  const [links, setLinks] = useState<WebsiteLink[]>([]);

  useEffect(() => {
    fetchPublicLinks()
      .then(setLinks)
      .catch(() => setLinks([]));
  }, []);

  if (links.length === 0) return null;

  return (
    <div className="mx-auto mb-7 max-w-6xl border-b border-white/15 px-6 pb-7">
      <h2 className="mb-3.5 font-mono text-[12px] uppercase tracking-[0.14em] text-nnm-gold">Important links · महत्वपूर्ण लिंक</h2>
      <ul className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((l) => (
          <li key={l.id}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="group inline-flex items-start gap-1.5 hover:text-white">
              <ExternalLink className="mt-[3px] h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
              <span>
                {l.titleHi && <span className="block leading-snug">{l.titleHi}</span>}
                <span className={l.titleHi ? "block text-[12px] leading-snug text-white/60" : "block leading-snug"}>{l.titleEn}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
