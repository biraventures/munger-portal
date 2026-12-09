import type { Request, Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { ApiError } from "../utils/ApiError";
import {
  SURVEY_PHOTO_SLOTS,
  closeDraft,
  deleteDraftPhoto,
  getDraft,
  getDraftPhoto,
  listMyDrafts,
  saveDraftForm,
  saveDraftPhoto,
  startDraft,
} from "../services/surveyDraft.service";

const kindSchema = z.enum(["discrepancy", "resurvey"]);
const idSchema = z.object({ id: z.coerce.number().int().positive() });
const slotParams = z.object({ id: z.coerce.number().int().positive(), slot: z.enum(SURVEY_PHOTO_SLOTS) });

function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, v: unknown): T {
  const r = schema.safeParse(v);
  if (!r.success) throw ApiError.badRequest(r.error.issues[0]?.message || "Invalid input");
  return r.data;
}

/** GET /api/v1/admin/survey-drafts?kind= - the surveyor's own saved, not yet forwarded surveys. */
export const getMyDrafts = asyncHandler(async (req: Request, res: Response) => {
  const kind = req.query.kind ? parse(kindSchema, req.query.kind) : undefined;
  res.status(200).json({ drafts: await listMyDrafts(req.admin!, kind) });
});

/** POST /api/v1/admin/survey-drafts {kind, holdingNo} - picks up the open survey of the holding or starts one. */
export const postStartDraft = asyncHandler(async (req: Request, res: Response) => {
  const b = parse(z.object({ kind: kindSchema, holdingNo: z.string().trim().min(1).max(40) }), req.body);
  res.status(200).json({ draft: await startDraft(req.admin!, b.kind, b.holdingNo) });
});

export const getOneDraft = asyncHandler(async (req: Request, res: Response) => {
  res.status(200).json({ draft: await getDraft(parse(idSchema, req.params).id, req.admin!) });
});

/** PUT /api/v1/admin/survey-drafts/:id {formData, gps?} - saves what is entered so far. */
export const putDraftForm = asyncHandler(async (req: Request, res: Response) => {
  const b = parse(
    z.object({
      formData: z.record(z.unknown()),
      gps: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullish(),
    }),
    req.body,
  );
  res.status(200).json(await saveDraftForm(parse(idSchema, req.params).id, req.admin!, b.formData, b.gps));
});

/** PUT /api/v1/admin/survey-drafts/:id/photos/:slot - saves a photo / document the moment it is taken. */
export const putDraftPhoto = asyncHandler(async (req: Request, res: Response) => {
  const p = parse(slotParams, req.params);
  const b = parse(
    z.object({
      base64: z.string().min(10),
      mime: z.string().min(3).max(60),
      fileName: z.string().max(200).nullish(),
      gpsLat: z.number().min(-90).max(90).nullish(),
      gpsLng: z.number().min(-180).max(180).nullish(),
    }),
    req.body,
  );
  res.status(200).json({ photo: await saveDraftPhoto(p.id, req.admin!, p.slot, b) });
});

export const getDraftPhotoHandler = asyncHandler(async (req: Request, res: Response) => {
  const p = parse(slotParams, req.params);
  const photo = await getDraftPhoto(p.id, req.admin!, p.slot);
  if (!photo) throw ApiError.notFound("No photo.");
  res.setHeader("Content-Type", photo.mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).send(photo.data);
});

export const deleteDraftPhotoHandler = asyncHandler(async (req: Request, res: Response) => {
  const p = parse(slotParams, req.params);
  await deleteDraftPhoto(p.id, req.admin!, p.slot);
  res.status(200).json({ ok: true });
});

/** POST /api/v1/admin/survey-drafts/:id/forwarded - after the survey went through. */
export const postDraftForwarded = asyncHandler(async (req: Request, res: Response) => {
  await closeDraft(parse(idSchema, req.params).id, req.admin!, "forwarded");
  res.status(200).json({ ok: true });
});

/** DELETE /api/v1/admin/survey-drafts/:id - discards a saved survey. */
export const deleteDraftHandler = asyncHandler(async (req: Request, res: Response) => {
  await closeDraft(parse(idSchema, req.params).id, req.admin!, "discarded");
  res.status(200).json({ ok: true });
});
