import fs from "node:fs";
import path from "node:path";
import Image from "next/image";
import { LEADERS } from "@/lib/leaders";

const EXTENSIONS = ["webp", "jpg", "jpeg", "png"];
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

// The photo file for a leader, looked up when the page is built; null when it has not been added yet.
function photoFile(name: string): string | null {
  const dir = path.join(process.cwd(), "public", "leaders");
  const ext = EXTENSIONS.find((e) => fs.existsSync(path.join(dir, `${name}.${e}`)));
  return ext ? `${name}.${ext}` : null;
}

// Band at the very top of the home page with the photos of the PM, the CM and the UDHD Minister (as on UPYOG Bihar).
export function LeadersBand() {
  const shown = LEADERS.map((l) => ({ ...l, file: photoFile(l.photo) })).filter((l) => l.file);
  if (shown.length === 0) return null;

  return (
    <section aria-label="Hon'ble leaders" className="border-b border-line bg-white">
      <ul
        className="mx-auto grid max-w-6xl gap-2 px-4 py-3 sm:px-6"
        style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
      >
        {shown.map((l) => (
          <li key={l.photo} className="flex flex-col items-center gap-2 text-center sm:flex-row sm:justify-center sm:text-left">
            <Image
              src={`${BASE_PATH}/leaders/${l.file}`}
              alt={`${l.nameEn}, ${l.postEn}`}
              width={72}
              height={72}
              className="h-14 w-14 shrink-0 rounded-full border-2 border-nnm-gold object-cover object-top sm:h-[72px] sm:w-[72px]"
              priority
            />
            <div className="min-w-0 leading-tight">
              <p className="font-display text-[13px] font-semibold text-ink sm:text-[15px]">{l.nameHi}</p>
              <p className="text-[11px] font-semibold text-ink-soft sm:text-[12.5px]">{l.nameEn}</p>
              <p className="mt-0.5 hidden text-[11.5px] text-ink-soft sm:block">{l.postHi}</p>
              <p className="mt-0.5 text-[10px] text-ink-soft/80 sm:text-[11px]">{l.postEn}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
