import type { Request, Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { ApiError } from "../utils/ApiError";
import {
  createDignitary,
  createGalleryPhoto,
  deleteGalleryPhoto,
  getGalleryPhoto,
  listGallery,
  updateGalleryPhoto,
  createLink,
  deleteDignitary,
  deleteLink,
  getDignitaryPhoto,
  listDignitaries,
  listLinks,
  reorder,
  updateDignitary,
  updateLink,
} from "../services/websiteContent.service";

const idSchema = z.object({ id: z.coerce.number().int().positive() });

const dignitarySchema = z.object({
  nameHi: z.string().max(150).nullish(),
  nameEn: z.string().trim().min(2, "Name (English) is required.").max(150),
  postHi: z.string().max(200).nullish(),
  postEn: z.string().trim().min(2, "Designation (English) is required.").max(200),
  active: z.boolean().default(true),
  photoBase64: z.string().min(1).nullish(),
  removePhoto: z.boolean().optional(),
});

const linkSchema = z.object({
  titleHi: z.string().max(150).nullish(),
  titleEn: z.string().trim().min(2, "Website name (English) is required.").max(150),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((u) => {
      try {
        const p = new URL(u);
        return p.protocol === "https:" || p.protocol === "http:";
      } catch {
        return false;
      }
    }, "Enter the full website address, starting with https://"),
  active: z.boolean().default(true),
});

const gallerySchema = z.object({
  captionHi: z.string().max(300).nullish(),
  captionEn: z.string().trim().min(2, "Caption (English) is required.").max(300),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD for the event date")
    .nullish()
    .or(z.literal("")),
  active: z.boolean().default(true),
  photoBase64: z.string().min(1).nullish(),
});

const reorderSchema = z.object({ ids: z.array(z.coerce.number().int().positive()).max(200) });

function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const fe = r.error.flatten().fieldErrors as Record<string, string[] | undefined>;
    throw ApiError.badRequest(Object.values(fe).flat()[0] || r.error.issues[0]?.message || "Invalid input", fe);
  }
  return r.data;
}

function id(req: Request): number {
  return parse(idSchema, req.params).id;
}

function by(req: Request): string {
  return req.admin!.username;
}

// ------------------------------------------------------------------ public (no login)

/** GET /api/v1/website/dignitaries - active dignitaries with a photo, for the home-page band. */
export const getPublicDignitaries = asyncHandler(async (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({ dignitaries: await listDignitaries(true) });
});

/** GET /api/v1/website/dignitaries/:id/photo */
export const getDignitaryPhotoHandler = asyncHandler(async (req: Request, res: Response) => {
  const photo = await getDignitaryPhoto(id(req));
  if (!photo) throw ApiError.notFound("No photo.");
  res.setHeader("Content-Type", photo.mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=86400"); // the page adds ?v=<version>, so a new photo shows at once
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.status(200).send(photo.data);
});

/** GET /api/v1/website/links - active links to other government websites, for the footer. */
export const getPublicLinks = asyncHandler(async (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({ links: await listLinks(true) });
});

/** GET /api/v1/website/gallery?limit=8 - event photos, newest first. */
export const getPublicGallery = asyncHandler(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit) || undefined;
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({ photos: await listGallery(true, limit) });
});

/** GET /api/v1/website/gallery/:id/photo */
export const getGalleryPhotoHandler = asyncHandler(async (req: Request, res: Response) => {
  const photo = await getGalleryPhoto(id(req), true);
  if (!photo) throw ApiError.notFound("No photo.");
  res.setHeader("Content-Type", photo.mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.status(200).send(photo.data);
});

// ------------------------------------------------------------------ Commissioner

export const getAdminWebsiteContent = asyncHandler(async (_req: Request, res: Response) => {
  const [dignitaries, links, gallery] = await Promise.all([listDignitaries(false), listLinks(false), listGallery(false)]);
  res.status(200).json({ dignitaries, links, gallery });
});

/** GET /api/v1/admin/website-content/gallery/:id/photo - also photos switched off on the website. */
export const getAdminGalleryPhoto = asyncHandler(async (req: Request, res: Response) => {
  const photo = await getGalleryPhoto(id(req), false);
  if (!photo) throw ApiError.notFound("No photo.");
  res.setHeader("Content-Type", photo.mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.status(200).send(photo.data);
});

export const postGalleryPhoto = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ photo: await createGalleryPhoto(parse(gallerySchema, req.body), by(req)) });
});

export const putGalleryPhoto = asyncHandler(async (req: Request, res: Response) => {
  res.status(200).json({ photo: await updateGalleryPhoto(id(req), parse(gallerySchema, req.body), by(req)) });
});

export const removeGalleryPhoto = asyncHandler(async (req: Request, res: Response) => {
  await deleteGalleryPhoto(id(req));
  res.status(200).json({ ok: true });
});

export const postDignitary = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ dignitary: await createDignitary(parse(dignitarySchema, req.body), by(req)) });
});

export const putDignitary = asyncHandler(async (req: Request, res: Response) => {
  res.status(200).json({ dignitary: await updateDignitary(id(req), parse(dignitarySchema, req.body), by(req)) });
});

export const removeDignitary = asyncHandler(async (req: Request, res: Response) => {
  await deleteDignitary(id(req));
  res.status(200).json({ ok: true });
});

export const postLink = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ link: await createLink(parse(linkSchema, req.body), by(req)) });
});

export const putLink = asyncHandler(async (req: Request, res: Response) => {
  res.status(200).json({ link: await updateLink(id(req), parse(linkSchema, req.body), by(req)) });
});

export const removeLink = asyncHandler(async (req: Request, res: Response) => {
  await deleteLink(id(req));
  res.status(200).json({ ok: true });
});

export const postReorderDignitaries = asyncHandler(async (req: Request, res: Response) => {
  await reorder("dignitaries", parse(reorderSchema, req.body).ids);
  res.status(200).json({ ok: true });
});

export const postReorderLinks = asyncHandler(async (req: Request, res: Response) => {
  await reorder("links", parse(reorderSchema, req.body).ids);
  res.status(200).json({ ok: true });
});
