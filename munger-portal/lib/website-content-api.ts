import { getAdminToken } from "./admin-auth";
import { blobToBase64, shrinkPhoto } from "./upload-limits";

// Home-page content managed by the Municipal Commissioner: dignitaries' photos, the event photo gallery and the links
// to other government websites. Reading is public; changing needs the Commissioner's login.

export const API_BASE_URL = process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";
const GALLERY_MAX_BYTES = 2 * 1024 * 1024;

export interface Dignitary {
  id: number;
  nameHi: string | null;
  nameEn: string;
  postHi: string | null;
  postEn: string;
  hasPhoto: boolean;
  photoVersion: string;
  sortOrder: number;
  active: boolean;
}

export interface WebsiteLink {
  id: number;
  titleHi: string | null;
  titleEn: string;
  url: string;
  sortOrder: number;
  active: boolean;
}

export interface GalleryPhoto {
  id: number;
  captionHi: string | null;
  captionEn: string;
  eventDate: string | null;
  photoVersion: string;
  active: boolean;
}

export const dignitaryPhotoUrl = (d: Pick<Dignitary, "id" | "photoVersion">) =>
  `${API_BASE_URL}/website/dignitaries/${d.id}/photo?v=${d.photoVersion}`;
export const galleryPhotoUrl = (p: Pick<GalleryPhoto, "id" | "photoVersion">) =>
  `${API_BASE_URL}/website/gallery/${p.id}/photo?v=${p.photoVersion}`;

export function formatEventDate(d: string | null): string {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y!, m! - 1, day).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// ------------------------------------------------------------------ public

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`);
  if (!res.ok) throw new Error("Could not load.");
  return res.json();
}

export const fetchPublicDignitaries = async () => (await getJson<{ dignitaries: Dignitary[] }>("/website/dignitaries")).dignitaries;
export const fetchPublicLinks = async () => (await getJson<{ links: WebsiteLink[] }>("/website/links")).links;
export const fetchPublicGallery = async (limit?: number) =>
  (await getJson<{ photos: GalleryPhoto[] }>(`/website/gallery${limit ? `?limit=${limit}` : ""}`)).photos;

// ------------------------------------------------------------------ Commissioner

function headers(): HeadersInit {
  return { "Content-Type": "application/json", Authorization: `Bearer ${getAdminToken() ?? ""}` };
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/admin/website-content${path}`, {
    method,
    headers: headers(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
  return data as T;
}

export const fetchWebsiteContent = () => send<{ dignitaries: Dignitary[]; links: WebsiteLink[]; gallery: GalleryPhoto[] }>("GET", "");

export interface DignitaryForm {
  nameHi: string;
  nameEn: string;
  postHi: string;
  postEn: string;
  active: boolean;
  photo: File | null;
  removePhoto: boolean;
}

async function dignitaryBody(f: DignitaryForm) {
  return {
    nameHi: f.nameHi,
    nameEn: f.nameEn,
    postHi: f.postHi,
    postEn: f.postEn,
    active: f.active,
    photoBase64: f.photo ? await blobToBase64(await shrinkPhoto(f.photo)) : null,
    removePhoto: f.removePhoto,
  };
}

export const saveDignitary = async (id: number | null, f: DignitaryForm) =>
  (await send<{ dignitary: Dignitary }>(id ? "PUT" : "POST", id ? `/dignitaries/${id}` : "/dignitaries", await dignitaryBody(f))).dignitary;
export const deleteDignitary = (id: number) => send("DELETE", `/dignitaries/${id}`);
export const reorderDignitaries = (ids: number[]) => send("POST", "/dignitaries/reorder", { ids });

export interface LinkForm {
  titleHi: string;
  titleEn: string;
  url: string;
  active: boolean;
}

export const saveLink = async (id: number | null, f: LinkForm) =>
  (await send<{ link: WebsiteLink }>(id ? "PUT" : "POST", id ? `/links/${id}` : "/links", f)).link;
export const deleteLink = (id: number) => send("DELETE", `/links/${id}`);
export const reorderLinks = (ids: number[]) => send("POST", "/links/reorder", { ids });

export interface GalleryForm {
  captionHi: string;
  captionEn: string;
  eventDate: string;
  active: boolean;
  photo: File | null;
}

export const saveGalleryPhoto = async (id: number | null, f: GalleryForm) =>
  (
    await send<{ photo: GalleryPhoto }>(id ? "PUT" : "POST", id ? `/gallery/${id}` : "/gallery", {
      captionHi: f.captionHi,
      captionEn: f.captionEn,
      eventDate: f.eventDate || null,
      active: f.active,
      photoBase64: f.photo ? await blobToBase64(await shrinkPhoto(f.photo, GALLERY_MAX_BYTES)) : null,
    })
  ).photo;
export const deleteGalleryPhoto = (id: number) => send("DELETE", `/gallery/${id}`);

/** A gallery photo for the Commissioner's page, including ones switched off on the website. */
export async function fetchAdminGalleryPhoto(id: number): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/admin/website-content/gallery/${id}/photo`, { headers: headers() });
  if (!res.ok) throw new Error("Could not load the photo.");
  return URL.createObjectURL(await res.blob());
}
