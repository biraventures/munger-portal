import { pool } from "../config/db";
import type { AdminTokenPayload } from "../types/admin.types";
import { ApiError } from "../utils/ApiError";

// Surveys saved as they go (see migration 205). Storage only: the survey is forwarded through the usual discrepancy /
// resurvey submission, with all its checks, and then marked forwarded here.

export type SurveyDraftKind = "discrepancy" | "resurvey";
export const SURVEY_PHOTO_SLOTS = ["site", "receipt", "aadhaar", "owner", "premises"] as const;
export type SurveyPhotoSlot = (typeof SURVEY_PHOTO_SLOTS)[number];

const MAX_FORM_BYTES = 256 * 1024;
const MAX_PHOTO_BYTES = 6 * 1024 * 1024; // a document may be a PDF; photos are shrunk on the device first
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export interface SurveyDraftPhoto {
  slot: SurveyPhotoSlot;
  mime: string;
  fileName: string | null;
  takenAt: string;
  gpsLat: number | null;
  gpsLng: number | null;
}

export interface SurveyDraft {
  id: number;
  kind: SurveyDraftKind;
  holdingNo: string;
  ownerName: string | null;
  formData: Record<string, unknown>;
  gpsLat: number | null;
  gpsLng: number | null;
  gpsAt: string | null;
  photos: SurveyDraftPhoto[];
  createdAt: string;
  updatedAt: string;
}

interface DraftRow {
  id: number;
  kind: SurveyDraftKind;
  holding_no: string;
  owner_name: string | null;
  form_data: Record<string, unknown>;
  gps_lat: number | null;
  gps_lng: number | null;
  gps_at: Date | null;
  created_by: string;
  status: string;
  created_at: Date;
  updated_at: Date;
  photos: SurveyDraftPhoto[] | null;
}

const SELECT = `
  SELECT d.id, d.kind, d.holding_no, p.owner_name, d.form_data, d.gps_lat, d.gps_lng, d.gps_at, d.created_by, d.status,
         d.created_at, d.updated_at,
         (SELECT json_agg(json_build_object('slot', ph.slot, 'mime', ph.mime, 'fileName', ph.file_name, 'takenAt', ph.taken_at,
                                            'gpsLat', ph.gps_lat, 'gpsLng', ph.gps_lng) ORDER BY ph.slot)
            FROM survey_draft_photos ph WHERE ph.draft_id = d.id) AS photos
    FROM survey_drafts d
    LEFT JOIN properties p ON p.holding_no = d.holding_no`;

function toDraft(r: DraftRow): SurveyDraft {
  return {
    id: r.id,
    kind: r.kind,
    holdingNo: r.holding_no,
    ownerName: r.owner_name,
    formData: r.form_data ?? {},
    gpsLat: r.gps_lat,
    gpsLng: r.gps_lng,
    gpsAt: r.gps_at ? r.gps_at.toISOString() : null,
    photos: r.photos ?? [],
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

/** The surveyor's own open draft, or 404 / 403. */
async function ownOpenDraft(id: number, admin: AdminTokenPayload): Promise<DraftRow> {
  const { rows } = await pool.query<DraftRow>(`${SELECT} WHERE d.id = $1`, [id]);
  const r = rows[0];
  if (!r) throw ApiError.notFound("This saved survey is no longer there.");
  if (r.created_by !== admin.username) throw new ApiError(403, "This survey was started by another officer.");
  if (r.status !== "draft") throw ApiError.badRequest("This survey has already been forwarded or discarded.");
  return r;
}

export async function listMyDrafts(admin: AdminTokenPayload, kind?: SurveyDraftKind): Promise<SurveyDraft[]> {
  const { rows } = await pool.query<DraftRow>(
    `${SELECT} WHERE d.created_by = $1 AND d.status = 'draft' AND ($2::text IS NULL OR d.kind = $2) ORDER BY d.updated_at DESC`,
    [admin.username, kind ?? null],
  );
  return rows.map(toDraft);
}

/** Picks up the surveyor's open survey of this holding, or starts one. */
export async function startDraft(admin: AdminTokenPayload, kind: SurveyDraftKind, holdingNo: string): Promise<SurveyDraft> {
  const hn = holdingNo.trim().toUpperCase();
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO survey_drafts (kind, holding_no, created_by, created_by_role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (created_by, holding_no, kind) WHERE status = 'draft' DO UPDATE SET updated_at = survey_drafts.updated_at
     RETURNING id`,
    [kind, hn, admin.username, admin.role],
  );
  return getDraft(rows[0]!.id, admin);
}

export async function getDraft(id: number, admin: AdminTokenPayload): Promise<SurveyDraft> {
  return toDraft(await ownOpenDraft(id, admin));
}

export async function saveDraftForm(
  id: number,
  admin: AdminTokenPayload,
  formData: Record<string, unknown>,
  gps?: { lat: number; lng: number } | null,
): Promise<{ updatedAt: string }> {
  await ownOpenDraft(id, admin);
  if (Buffer.byteLength(JSON.stringify(formData)) > MAX_FORM_BYTES) throw ApiError.badRequest("The survey details are too large to save.");
  const { rows } = await pool.query<{ updated_at: Date }>(
    `UPDATE survey_drafts
        SET form_data = $2::jsonb, updated_at = now(),
            gps_lat = CASE WHEN $3::double precision IS NULL THEN gps_lat ELSE $3 END,
            gps_lng = CASE WHEN $4::double precision IS NULL THEN gps_lng ELSE $4 END,
            gps_at  = CASE WHEN $3::double precision IS NULL THEN gps_at ELSE now() END
      WHERE id = $1 RETURNING updated_at`,
    [id, JSON.stringify(formData), gps?.lat ?? null, gps?.lng ?? null],
  );
  return { updatedAt: rows[0]!.updated_at.toISOString() };
}

export async function saveDraftPhoto(
  id: number,
  admin: AdminTokenPayload,
  slot: SurveyPhotoSlot,
  input: { base64: string; mime: string; fileName?: string | null; gpsLat?: number | null; gpsLng?: number | null },
): Promise<SurveyDraftPhoto> {
  await ownOpenDraft(id, admin);
  if (!ALLOWED_MIME.has(input.mime)) throw ApiError.badRequest("Only photos (JPG / PNG / WEBP) or a PDF can be attached.");
  const data = Buffer.from(input.base64, "base64");
  if (data.length === 0) throw ApiError.badRequest("The file is empty.");
  if (data.length > MAX_PHOTO_BYTES) throw ApiError.badRequest("The file is too large.");
  const { rows } = await pool.query<{ taken_at: Date }>(
    `INSERT INTO survey_draft_photos (draft_id, slot, data, mime, file_name, gps_lat, gps_lng)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (draft_id, slot) DO UPDATE
        SET data = EXCLUDED.data, mime = EXCLUDED.mime, file_name = EXCLUDED.file_name,
            gps_lat = EXCLUDED.gps_lat, gps_lng = EXCLUDED.gps_lng, taken_at = now()
     RETURNING taken_at`,
    [id, slot, data, input.mime, input.fileName ?? null, input.gpsLat ?? null, input.gpsLng ?? null],
  );
  await pool.query("UPDATE survey_drafts SET updated_at = now() WHERE id = $1", [id]);
  return {
    slot,
    mime: input.mime,
    fileName: input.fileName ?? null,
    takenAt: rows[0]!.taken_at.toISOString(),
    gpsLat: input.gpsLat ?? null,
    gpsLng: input.gpsLng ?? null,
  };
}

export async function getDraftPhoto(
  id: number,
  admin: AdminTokenPayload,
  slot: SurveyPhotoSlot,
): Promise<{ data: Buffer; mime: string } | null> {
  await ownOpenDraft(id, admin);
  const { rows } = await pool.query<{ data: Buffer; mime: string }>(
    "SELECT data, mime FROM survey_draft_photos WHERE draft_id = $1 AND slot = $2",
    [id, slot],
  );
  return rows[0] ?? null;
}

export async function deleteDraftPhoto(id: number, admin: AdminTokenPayload, slot: SurveyPhotoSlot): Promise<void> {
  await ownOpenDraft(id, admin);
  await pool.query("DELETE FROM survey_draft_photos WHERE draft_id = $1 AND slot = $2", [id, slot]);
  await pool.query("UPDATE survey_drafts SET updated_at = now() WHERE id = $1", [id]);
}

/** Forwarded (after the survey went through) or discarded: closed, and its photos are let go. */
export async function closeDraft(id: number, admin: AdminTokenPayload, how: "forwarded" | "discarded"): Promise<void> {
  await ownOpenDraft(id, admin);
  await pool.query("UPDATE survey_drafts SET status = $2, closed_at = now(), updated_at = now() WHERE id = $1", [id, how]);
  await pool.query("DELETE FROM survey_draft_photos WHERE draft_id = $1", [id]);
}
