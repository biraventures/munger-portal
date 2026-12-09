"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  ImageIcon,
  Images,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { useAdminGuard } from "@/lib/use-admin-guard";
import {
  deleteDignitary,
  deleteGalleryPhoto,
  deleteLink,
  dignitaryPhotoUrl,
  fetchAdminGalleryPhoto,
  fetchWebsiteContent,
  formatEventDate,
  reorderDignitaries,
  reorderLinks,
  saveDignitary,
  saveGalleryPhoto,
  saveLink,
  type Dignitary,
  type DignitaryForm,
  type GalleryForm,
  type GalleryPhoto,
  type LinkForm,
  type WebsiteLink,
} from "@/lib/website-content-api";

type Tab = "dignitaries" | "gallery" | "links";

const inputClass = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-semibold text-slate-600";
const btnPrimary =
  "inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50";
const btnGhost =
  "inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40";

function errText(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

function move<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

export default function WebsiteContentPage() {
  const admin = useAdminGuard();
  const [tab, setTab] = useState<Tab>("dignitaries");
  const [dignitaries, setDignitaries] = useState<Dignitary[] | null>(null);
  const [links, setLinks] = useState<WebsiteLink[] | null>(null);
  const [gallery, setGallery] = useState<GalleryPhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!admin) return;
    fetchWebsiteContent()
      .then((c) => {
        setDignitaries(c.dignitaries);
        setLinks(c.links);
        setGallery(c.gallery);
      })
      .catch((e) => setError(errText(e)));
  }, [admin]);

  if (!admin) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;

  if (admin.role !== "commissioner") {
    return (
      <div className="min-h-screen bg-slate-50">
        <AdminHeader admin={admin} />
        <main className="mx-auto max-w-3xl px-6 py-10 text-sm text-slate-600">
          Only the Municipal Commissioner can change the website content.
        </main>
      </div>
    );
  }

  const tabs: { key: Tab; label: string; icon: typeof Users }[] = [
    { key: "dignitaries", label: "Dignitaries", icon: Users },
    { key: "gallery", label: "Photo Gallery", icon: Images },
    { key: "links", label: "Important Links", icon: Link2 },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="mb-1 text-2xl font-semibold text-slate-900">Website Content</h1>
        <p className="mb-6 text-sm text-slate-500">
          What you save here shows on the public website within a few minutes:{" "}
          <a href="/" target="_blank" className="text-slate-700 underline">
            open the website
          </a>
          .
        </p>

        <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === t.key ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"}`}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="mb-5 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        {!dignitaries || !links || !gallery ? (
          !error && (
            <p className="flex items-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </p>
          )
        ) : tab === "dignitaries" ? (
          <DignitariesTab list={dignitaries} setList={setDignitaries} />
        ) : tab === "gallery" ? (
          <GalleryTab list={gallery} setList={setGallery} />
        ) : (
          <LinksTab list={links} setList={setLinks} />
        )}
      </main>
    </div>
  );
}

// ------------------------------------------------------------------ dignitaries

const EMPTY_DIGNITARY: DignitaryForm = { nameHi: "", nameEn: "", postHi: "", postEn: "", active: true, photo: null, removePhoto: false };

function DignitariesTab({ list, setList }: { list: Dignitary[]; setList: (l: Dignitary[]) => void }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<DignitaryForm>(EMPTY_DIGNITARY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  function start(d: Dignitary | null) {
    setErr(null);
    setPreview(d?.hasPhoto ? dignitaryPhotoUrl(d) : null);
    setEditing(d ? d.id : "new");
    setForm(
      d
        ? {
            nameHi: d.nameHi ?? "",
            nameEn: d.nameEn,
            postHi: d.postHi ?? "",
            postEn: d.postEn,
            active: d.active,
            photo: null,
            removePhoto: false,
          }
        : EMPTY_DIGNITARY,
    );
  }

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const id = editing === "new" ? null : editing;
      const saved = await saveDignitary(id, form);
      setList(id ? list.map((d) => (d.id === id ? saved : d)) : [...list, saved]);
      setEditing(null);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(d: Dignitary) {
    if (!window.confirm(`Remove ${d.nameEn} from the website?`)) return;
    try {
      await deleteDignitary(d.id);
      setList(list.filter((x) => x.id !== d.id));
    } catch (e) {
      setErr(errText(e));
    }
  }

  async function reorder(i: number, dir: -1 | 1) {
    const next = move(list, i, dir);
    setList(next);
    try {
      await reorderDignitaries(next.map((d) => d.id));
    } catch (e) {
      setErr(errText(e));
    }
  }

  return (
    <section>
      <p className="mb-4 text-sm text-slate-600">
        Shown on the right of the red strip at the top of the home page, two to a row, in this order (for example PM, CM, then Union MoHUA
        Minister, State UDHD Minister). Only entries that are switched on and have a photo appear.
      </p>
      {err && <p className="mb-3 text-sm text-red-600">{err}</p>}

      {editing !== null && (
        <div className="mb-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-900">{editing === "new" ? "Add a dignitary" : "Edit dignitary"}</h2>
          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-amber-400 bg-slate-100">
                {preview && !form.removePhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local preview / API photo
                  <img src={preview} alt="" className="h-full w-full object-cover object-top" />
                ) : (
                  <ImageIcon className="h-8 w-8 text-slate-300" />
                )}
              </div>
              <label className={`${btnGhost} cursor-pointer`}>
                Choose photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setForm({ ...form, photo: f, removePhoto: false });
                    if (f) setPreview(URL.createObjectURL(f));
                  }}
                />
              </label>
              {preview && !form.removePhoto && editing !== "new" && !form.photo && (
                <button
                  type="button"
                  className="text-xs text-red-600 hover:underline"
                  onClick={() => setForm({ ...form, removePhoto: true })}
                >
                  Remove photo
                </button>
              )}
              <p className="text-center text-[11px] text-slate-400">A clear portrait; face near the top.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Name (Hindi)</label>
                <input
                  className={inputClass}
                  value={form.nameHi}
                  onChange={(e) => setForm({ ...form, nameHi: e.target.value })}
                  placeholder="श्री ..."
                />
              </div>
              <div>
                <label className={labelClass}>Name (English) *</label>
                <input
                  className={inputClass}
                  value={form.nameEn}
                  onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                  placeholder="Shri ..."
                />
              </div>
              <div>
                <label className={labelClass}>Designation (Hindi)</label>
                <input
                  className={inputClass}
                  value={form.postHi}
                  onChange={(e) => setForm({ ...form, postHi: e.target.value })}
                  placeholder="माननीय मुख्यमंत्री, बिहार सरकार"
                />
              </div>
              <div>
                <label className={labelClass}>Designation (English) *</label>
                <input
                  className={inputClass}
                  value={form.postEn}
                  onChange={(e) => setForm({ ...form, postEn: e.target.value })}
                  placeholder="Hon'ble Chief Minister, Government of Bihar"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Show on the
                website
              </label>
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" className={btnPrimary} disabled={busy} onClick={save}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </button>
            <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {list.map((d, i) => (
          <li key={d.id} className="flex items-center gap-4 p-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-amber-400 bg-slate-100">
              {d.hasPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element -- served by the API
                <img src={dignitaryPhotoUrl(d)} alt="" className="h-full w-full object-cover object-top" />
              ) : (
                <ImageIcon className="h-5 w-5 text-slate-300" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900">
                {d.nameEn} {d.nameHi && <span className="font-normal text-slate-500">· {d.nameHi}</span>}
              </p>
              <p className="text-sm text-slate-500">{d.postEn}</p>
              <p className="mt-1 text-xs">
                {!d.active ? (
                  <span className="text-slate-400">Hidden from the website</span>
                ) : !d.hasPhoto ? (
                  <span className="text-amber-600">Add a photo to show this on the website</span>
                ) : (
                  <span className="text-green-700">Shown on the website</span>
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button type="button" aria-label="Move up" className={btnGhost} disabled={i === 0} onClick={() => reorder(i, -1)}>
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Move down"
                className={btnGhost}
                disabled={i === list.length - 1}
                onClick={() => reorder(i, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button type="button" className={btnGhost} onClick={() => start(d)}>
                <Pencil className="h-4 w-4" /> Edit
              </button>
              <button type="button" aria-label="Remove" className={`${btnGhost} text-red-600`} onClick={() => remove(d)}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
        {list.length === 0 && <li className="p-4 text-sm text-slate-500">No dignitaries yet.</li>}
      </ul>
      <button type="button" className={`${btnPrimary} mt-4`} onClick={() => start(null)}>
        <Plus className="h-4 w-4" /> Add dignitary
      </button>
    </section>
  );
}

// ------------------------------------------------------------------ gallery

const EMPTY_GALLERY: GalleryForm = { captionHi: "", captionEn: "", eventDate: "", active: true, photo: null };

function AdminGalleryThumb({ id, version, className }: { id: number; version: string; className: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    fetchAdminGalleryPhoto(id)
      .then((x) => {
        u = x;
        setUrl(x);
      })
      .catch(() => setUrl(null));
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [id, version]);
  // eslint-disable-next-line @next/next/no-img-element -- object URL from an authenticated fetch
  return url ? <img src={url} alt="" className={className} /> : <div className={`${className} bg-slate-100`} />;
}

function GalleryTab({ list, setList }: { list: GalleryPhoto[]; setList: (l: GalleryPhoto[]) => void }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<GalleryForm>(EMPTY_GALLERY);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function start(p: GalleryPhoto | null) {
    setErr(null);
    setPreview(null);
    setEditing(p ? p.id : "new");
    setForm(
      p
        ? { captionHi: p.captionHi ?? "", captionEn: p.captionEn, eventDate: p.eventDate ?? "", active: p.active, photo: null }
        : EMPTY_GALLERY,
    );
  }

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const id = editing === "new" ? null : editing;
      const saved = await saveGalleryPhoto(id, form);
      const next = id ? list.map((p) => (p.id === id ? saved : p)) : [saved, ...list];
      next.sort((a, b) => (b.eventDate ?? "").localeCompare(a.eventDate ?? "") || b.id - a.id);
      setList(next);
      setEditing(null);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: GalleryPhoto) {
    if (!window.confirm(`Delete the photo "${p.captionEn}" from the gallery?`)) return;
    try {
      await deleteGalleryPhoto(p.id);
      setList(list.filter((x) => x.id !== p.id));
    } catch (e) {
      setErr(errText(e));
    }
  }

  return (
    <section>
      <p className="mb-4 text-sm text-slate-600">
        Photos of important events. The latest 8 show on the home page; all of them are on the{" "}
        <a href="/gallery" target="_blank" className="underline">
          Gallery page
        </a>
        , newest event first. Large photos are reduced automatically.
      </p>
      {err && <p className="mb-3 text-sm text-red-600">{err}</p>}

      {editing !== null && (
        <div className="mb-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-900">{editing === "new" ? "Add a photo" : "Edit photo"}</h2>
          <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
            <div className="flex flex-col items-center gap-2">
              <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local preview
                  <img src={preview} alt="" className="h-full w-full object-cover" />
                ) : editing !== "new" ? (
                  <AdminGalleryThumb
                    id={editing}
                    version={list.find((p) => p.id === editing)?.photoVersion ?? ""}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageIcon className="h-8 w-8 text-slate-300" />
                )}
              </div>
              <label className={`${btnGhost} cursor-pointer`}>
                {editing === "new" ? "Choose photo *" : "Replace photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setForm({ ...form, photo: f });
                    if (f) setPreview(URL.createObjectURL(f));
                  }}
                />
              </label>
            </div>
            <div className="grid content-start gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass}>Caption (Hindi)</label>
                <input className={inputClass} value={form.captionHi} onChange={(e) => setForm({ ...form, captionHi: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Caption (English) *</label>
                <input className={inputClass} value={form.captionEn} onChange={(e) => setForm({ ...form, captionEn: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Date of the event</label>
                <input
                  type="date"
                  className={inputClass}
                  value={form.eventDate}
                  onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Show on the
                website
              </label>
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" className={btnPrimary} disabled={busy || (editing === "new" && !form.photo)} onClick={save}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </button>
            <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <button type="button" className={`${btnPrimary} mb-4`} onClick={() => start(null)}>
        <Plus className="h-4 w-4" /> Add photo
      </button>
      {list.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No photos yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((p) => (
            <li
              key={p.id}
              className={`overflow-hidden rounded-lg border bg-white ${p.active ? "border-slate-200" : "border-dashed border-slate-300 opacity-60"}`}
            >
              <AdminGalleryThumb id={p.id} version={p.photoVersion} className="aspect-[4/3] w-full object-cover" />
              <div className="p-3">
                <p className="line-clamp-2 text-sm font-semibold text-slate-900">{p.captionEn}</p>
                <p className="text-xs text-slate-500">
                  {p.eventDate ? formatEventDate(p.eventDate) : "No date"}
                  {!p.active && " · hidden"}
                </p>
                <div className="mt-2 flex gap-1">
                  <button type="button" className={btnGhost} onClick={() => start(p)}>
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  <button type="button" aria-label="Delete" className={`${btnGhost} text-red-600`} onClick={() => remove(p)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ links

const EMPTY_LINK: LinkForm = { titleHi: "", titleEn: "", url: "https://", active: true };

function LinksTab({ list, setList }: { list: WebsiteLink[]; setList: (l: WebsiteLink[]) => void }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<LinkForm>(EMPTY_LINK);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function start(l: WebsiteLink | null) {
    setErr(null);
    setEditing(l ? l.id : "new");
    setForm(l ? { titleHi: l.titleHi ?? "", titleEn: l.titleEn, url: l.url, active: l.active } : EMPTY_LINK);
  }

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const id = editing === "new" ? null : editing;
      const saved = await saveLink(id, form);
      setList(id ? list.map((l) => (l.id === id ? saved : l)) : [...list, saved]);
      setEditing(null);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(l: WebsiteLink) {
    if (!window.confirm(`Remove the link "${l.titleEn}"?`)) return;
    try {
      await deleteLink(l.id);
      setList(list.filter((x) => x.id !== l.id));
    } catch (e) {
      setErr(errText(e));
    }
  }

  async function reorder(i: number, dir: -1 | 1) {
    const next = move(list, i, dir);
    setList(next);
    try {
      await reorderLinks(next.map((l) => l.id));
    } catch (e) {
      setErr(errText(e));
    }
  }

  return (
    <section>
      <p className="mb-4 text-sm text-slate-600">
        Links to other government websites, shown under &quot;Important links&quot; at the bottom of every public page.
      </p>
      {err && <p className="mb-3 text-sm text-red-600">{err}</p>}

      {editing !== null && (
        <div className="mb-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-900">{editing === "new" ? "Add a link" : "Edit link"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Website name (Hindi)</label>
              <input className={inputClass} value={form.titleHi} onChange={(e) => setForm({ ...form, titleHi: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Website name (English) *</label>
              <input className={inputClass} value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Website address *</label>
              <input
                className={inputClass}
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Show on the
              website
            </label>
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" className={btnPrimary} disabled={busy} onClick={save}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </button>
            <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {list.map((l, i) => (
          <li key={l.id} className={`flex items-center gap-4 p-4 ${l.active ? "" : "opacity-60"}`}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900">
                {l.titleEn} {l.titleHi && <span className="font-normal text-slate-500">· {l.titleHi}</span>}
              </p>
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 break-all text-sm text-slate-500 hover:underline"
              >
                {l.url} <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
              {!l.active && <p className="text-xs text-slate-400">Hidden from the website</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button type="button" aria-label="Move up" className={btnGhost} disabled={i === 0} onClick={() => reorder(i, -1)}>
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Move down"
                className={btnGhost}
                disabled={i === list.length - 1}
                onClick={() => reorder(i, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button type="button" className={btnGhost} onClick={() => start(l)}>
                <Pencil className="h-4 w-4" /> Edit
              </button>
              <button type="button" aria-label="Remove" className={`${btnGhost} text-red-600`} onClick={() => remove(l)}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
        {list.length === 0 && <li className="p-4 text-sm text-slate-500">No links yet.</li>}
      </ul>
      <button type="button" className={`${btnPrimary} mt-4`} onClick={() => start(null)}>
        <Plus className="h-4 w-4" /> Add link
      </button>
    </section>
  );
}
