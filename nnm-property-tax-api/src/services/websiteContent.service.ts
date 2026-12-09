import { pool } from "../config/db";
import { ApiError } from "../utils/ApiError";
import { MAX_PHOTO_BYTES } from "../utils/uploadLimits";

// Home-page content managed by the Municipal Commissioner: dignitaries' photos (in the red strip at the top), the
// gallery of photos of important events, and links to other government websites (footer).

export const MAX_GALLERY_PHOTO_BYTES = 2 * 1024 * 1024; // the page shrinks photos to fit before upload

export interface Dignitary {
  id: number;
  nameHi: string | null;
  nameEn: string;
  postHi: string | null;
  postEn: string;
  hasPhoto: boolean;
  photoVersion: string; // changes whenever the entry changes, so browsers fetch a new photo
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

export interface DignitaryInput {
  nameHi?: string | null;
  nameEn: string;
  postHi?: string | null;
  postEn: string;
  active: boolean;
  photoBase64?: string | null; // a new photo; leave out to keep the current one
  removePhoto?: boolean;
}

export interface LinkInput {
  titleHi?: string | null;
  titleEn: string;
  url: string;
  active: boolean;
}

const DIGNITARY_COLS = `id, name_hi, name_en, post_hi, post_en, photo IS NOT NULL AS has_photo,
  extract(epoch FROM updated_at)::bigint::text AS photo_version, sort_order, active`;

interface DignitaryRow {
  id: number;
  name_hi: string | null;
  name_en: string;
  post_hi: string | null;
  post_en: string;
  has_photo: boolean;
  photo_version: string;
  sort_order: number;
  active: boolean;
}

function toDignitary(r: DignitaryRow): Dignitary {
  return {
    id: r.id,
    nameHi: r.name_hi,
    nameEn: r.name_en,
    postHi: r.post_hi,
    postEn: r.post_en,
    hasPhoto: r.has_photo,
    photoVersion: r.photo_version,
    sortOrder: r.sort_order,
    active: r.active,
  };
}

interface LinkRow {
  id: number;
  title_hi: string | null;
  title_en: string;
  url: string;
  sort_order: number;
  active: boolean;
}

function toLink(r: LinkRow): WebsiteLink {
  return { id: r.id, titleHi: r.title_hi, titleEn: r.title_en, url: r.url, sortOrder: r.sort_order, active: r.active };
}

function decodePhoto(b64: string, maxBytes: number = MAX_PHOTO_BYTES): { mime: string; data: Buffer } {
  const data = Buffer.from(b64, "base64");
  if (data.length === 0) throw ApiError.badRequest("The photo is empty.");
  if (data.length > maxBytes) throw ApiError.badRequest("The photo is too large - choose a smaller image.");
  if (data[0] === 0xff && data[1] === 0xd8) return { mime: "image/jpeg", data };
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", data };
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP")
    return { mime: "image/webp", data };
  throw ApiError.badRequest("The photo must be a JPG, PNG or WEBP image.");
}

function clean(s: string | null | undefined): string | null {
  const t = (s ?? "").trim();
  return t || null;
}

// ------------------------------------------------------------------ dignitaries

/** Everything, for the Commissioner's page; with publicOnly, only active entries that have a photo. */
export async function listDignitaries(publicOnly: boolean): Promise<Dignitary[]> {
  const where = publicOnly ? "WHERE active AND photo IS NOT NULL" : "";
  const { rows } = await pool.query<DignitaryRow>(`SELECT ${DIGNITARY_COLS} FROM website_dignitaries ${where} ORDER BY sort_order, id`);
  return rows.map(toDignitary);
}

export async function getDignitaryPhoto(id: number): Promise<{ mime: string; data: Buffer } | null> {
  const { rows } = await pool.query<{ photo: Buffer | null; photo_mime: string | null }>(
    "SELECT photo, photo_mime FROM website_dignitaries WHERE id = $1",
    [id],
  );
  const r = rows[0];
  return r?.photo ? { mime: r.photo_mime || "image/jpeg", data: r.photo } : null;
}

export async function createDignitary(input: DignitaryInput, by: string): Promise<Dignitary> {
  const photo = input.photoBase64 ? decodePhoto(input.photoBase64) : null;
  const { rows } = await pool.query<DignitaryRow>(
    `INSERT INTO website_dignitaries (name_hi, name_en, post_hi, post_en, photo, photo_mime, active, updated_by, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, (SELECT COALESCE(max(sort_order), 0) + 1 FROM website_dignitaries))
     RETURNING ${DIGNITARY_COLS}`,
    [
      clean(input.nameHi),
      input.nameEn.trim(),
      clean(input.postHi),
      input.postEn.trim(),
      photo?.data ?? null,
      photo?.mime ?? null,
      input.active,
      by,
    ],
  );
  return toDignitary(rows[0]!);
}

export async function updateDignitary(id: number, input: DignitaryInput, by: string): Promise<Dignitary> {
  const photo = input.photoBase64 ? decodePhoto(input.photoBase64) : null;
  const { rows } = await pool.query<DignitaryRow>(
    `UPDATE website_dignitaries
        SET name_hi = $2, name_en = $3, post_hi = $4, post_en = $5, active = $6, updated_by = $7, updated_at = now(),
            photo = CASE WHEN $8::bytea IS NOT NULL THEN $8::bytea WHEN $10 THEN NULL ELSE photo END,
            photo_mime = CASE WHEN $8::bytea IS NOT NULL THEN $9 WHEN $10 THEN NULL ELSE photo_mime END
      WHERE id = $1
      RETURNING ${DIGNITARY_COLS}`,
    [
      id,
      clean(input.nameHi),
      input.nameEn.trim(),
      clean(input.postHi),
      input.postEn.trim(),
      input.active,
      by,
      photo?.data ?? null,
      photo?.mime ?? null,
      Boolean(input.removePhoto),
    ],
  );
  if (!rows[0]) throw ApiError.notFound("This dignitary is no longer on the list.");
  return toDignitary(rows[0]!);
}

export async function deleteDignitary(id: number): Promise<void> {
  await pool.query("DELETE FROM website_dignitaries WHERE id = $1", [id]);
}

// ------------------------------------------------------------------ links

export async function listLinks(publicOnly: boolean): Promise<WebsiteLink[]> {
  const where = publicOnly ? "WHERE active" : "";
  const { rows } = await pool.query<LinkRow>(
    `SELECT id, title_hi, title_en, url, sort_order, active FROM website_links ${where} ORDER BY sort_order, id`,
  );
  return rows.map(toLink);
}

export async function createLink(input: LinkInput, by: string): Promise<WebsiteLink> {
  const { rows } = await pool.query<LinkRow>(
    `INSERT INTO website_links (title_hi, title_en, url, active, updated_by, sort_order)
     VALUES ($1, $2, $3, $4, $5, (SELECT COALESCE(max(sort_order), 0) + 1 FROM website_links))
     RETURNING id, title_hi, title_en, url, sort_order, active`,
    [clean(input.titleHi), input.titleEn.trim(), input.url.trim(), input.active, by],
  );
  return toLink(rows[0]!);
}

export async function updateLink(id: number, input: LinkInput, by: string): Promise<WebsiteLink> {
  const { rows } = await pool.query<LinkRow>(
    `UPDATE website_links SET title_hi = $2, title_en = $3, url = $4, active = $5, updated_by = $6, updated_at = now()
      WHERE id = $1 RETURNING id, title_hi, title_en, url, sort_order, active`,
    [id, clean(input.titleHi), input.titleEn.trim(), input.url.trim(), input.active, by],
  );
  if (!rows[0]) throw ApiError.notFound("This link is no longer on the list.");
  return toLink(rows[0]!);
}

export async function deleteLink(id: number): Promise<void> {
  await pool.query("DELETE FROM website_links WHERE id = $1", [id]);
}

// ------------------------------------------------------------------ gallery

export interface GalleryPhoto {
  id: number;
  captionHi: string | null;
  captionEn: string;
  eventDate: string | null; // YYYY-MM-DD
  photoVersion: string;
  active: boolean;
}

export interface GalleryInput {
  captionHi?: string | null;
  captionEn: string;
  eventDate?: string | null;
  active: boolean;
  photoBase64?: string | null; // required for a new photo; leave out to keep the current one
}

const GALLERY_COLS = `id, caption_hi, caption_en, to_char(event_date, 'YYYY-MM-DD') AS event_date,
  extract(epoch FROM updated_at)::bigint::text AS photo_version, active`;

interface GalleryRow {
  id: number;
  caption_hi: string | null;
  caption_en: string;
  event_date: string | null;
  photo_version: string;
  active: boolean;
}

function toGallery(r: GalleryRow): GalleryPhoto {
  return {
    id: r.id,
    captionHi: r.caption_hi,
    captionEn: r.caption_en,
    eventDate: r.event_date,
    photoVersion: r.photo_version,
    active: r.active,
  };
}

/** Newest event first. publicOnly hides photos the Commissioner has switched off. */
export async function listGallery(publicOnly: boolean, limit?: number): Promise<GalleryPhoto[]> {
  const where = publicOnly ? "WHERE active" : "";
  const lim = limit ? `LIMIT ${Math.min(Math.max(Math.trunc(limit), 1), 500)}` : "";
  const { rows } = await pool.query<GalleryRow>(
    `SELECT ${GALLERY_COLS} FROM website_gallery ${where} ORDER BY event_date DESC NULLS LAST, id DESC ${lim}`,
  );
  return rows.map(toGallery);
}

export async function getGalleryPhoto(id: number, publicOnly: boolean): Promise<{ mime: string; data: Buffer } | null> {
  const { rows } = await pool.query<{ photo: Buffer; photo_mime: string }>(
    `SELECT photo, photo_mime FROM website_gallery WHERE id = $1 ${publicOnly ? "AND active" : ""}`,
    [id],
  );
  return rows[0] ? { mime: rows[0].photo_mime, data: rows[0].photo } : null;
}

export async function createGalleryPhoto(input: GalleryInput, by: string): Promise<GalleryPhoto> {
  if (!input.photoBase64) throw ApiError.badRequest("Choose the photo to add.");
  const photo = decodePhoto(input.photoBase64, MAX_GALLERY_PHOTO_BYTES);
  const { rows } = await pool.query<GalleryRow>(
    `INSERT INTO website_gallery (caption_hi, caption_en, event_date, photo, photo_mime, active, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${GALLERY_COLS}`,
    [clean(input.captionHi), input.captionEn.trim(), clean(input.eventDate), photo.data, photo.mime, input.active, by],
  );
  return toGallery(rows[0]!);
}

export async function updateGalleryPhoto(id: number, input: GalleryInput, by: string): Promise<GalleryPhoto> {
  const photo = input.photoBase64 ? decodePhoto(input.photoBase64, MAX_GALLERY_PHOTO_BYTES) : null;
  const { rows } = await pool.query<GalleryRow>(
    `UPDATE website_gallery
        SET caption_hi = $2, caption_en = $3, event_date = $4, active = $5, updated_by = $6, updated_at = now(),
            photo = COALESCE($7::bytea, photo), photo_mime = COALESCE($8, photo_mime)
      WHERE id = $1 RETURNING ${GALLERY_COLS}`,
    [
      id,
      clean(input.captionHi),
      input.captionEn.trim(),
      clean(input.eventDate),
      input.active,
      by,
      photo?.data ?? null,
      photo?.mime ?? null,
    ],
  );
  if (!rows[0]) throw ApiError.notFound("This photo is no longer in the gallery.");
  return toGallery(rows[0]);
}

export async function deleteGalleryPhoto(id: number): Promise<void> {
  await pool.query("DELETE FROM website_gallery WHERE id = $1", [id]);
}

// ------------------------------------------------------------------ order

/** Puts the rows of one table in the given order (ids not listed keep their place after these). */
export async function reorder(table: "dignitaries" | "links", ids: number[]): Promise<void> {
  const t = table === "dignitaries" ? "website_dignitaries" : "website_links";
  await pool.query(`UPDATE ${t} SET sort_order = o.pos FROM unnest($1::int[]) WITH ORDINALITY AS o(id, pos) WHERE ${t}.id = o.id`, [ids]);
}
