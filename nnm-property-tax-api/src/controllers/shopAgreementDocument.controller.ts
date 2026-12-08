import type { Request, Response } from "express";
import { z } from "zod";
import { uploadShopAgreementDocument, getShopAgreementDocumentMeta, approveShopAgreementDocumentRequest, rejectShopAgreementDocumentRequest } from "../services/shopAgreementDocument.service";
import { shopAgreementDocumentRepository } from "../repositories/shopAgreementDocument.repository";
import { shopAgreementDocumentRequestRepository } from "../repositories/shopAgreementDocumentRequest.repository";
import { asyncHandler } from "../middleware/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { pool } from "../config/db";

const shopNoParamSchema = z.object({ shopNo: z.string().trim().min(1).max(32) });
const uploadBodySchema = z.object({
  fileName: z.string().trim().min(1),
  // Base64-encoded PDF bytes - this app has no multipart/file-upload
  // middleware set up, so the file travels as a string in the normal
  // JSON body, same as the CSV bulk-upload endpoints elsewhere.
  fileDataBase64: z.string().min(1),
  agreementNumber: z.string().trim().min(1, "Enter the agreement number.").max(100),
  agreementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date of the agreement."),
});

/**
 * POST /api/v1/shops/:shopNo/agreement-document - operator or admin
 * (see requireOperatorOrAdmin on the route) - the operator processing
 * the signed agreement at the counter is the natural person to
 * upload its scan, though a shop-relevant admin can too. Does NOT
 * replace the shop's live document - queues it as a pending request
 * that must clear the 3-stage review (Stall Prabhari -> City Manager
 * -> Deputy Municipal Commissioner) first. See
 * shopAgreementDocument.service.ts.
 */
export const postUploadShopAgreementDocument = asyncHandler(async (req: Request, res: Response) => {
  const paramsParsed = shopNoParamSchema.safeParse(req.params);
  if (!paramsParsed.success) throw ApiError.badRequest("Invalid shop number");
  const bodyParsed = uploadBodySchema.safeParse(req.body);
  if (!bodyParsed.success) throw ApiError.badRequest("Invalid input", bodyParsed.error.flatten().fieldErrors);

  let fileData: Buffer;
  try {
    fileData = Buffer.from(bodyParsed.data.fileDataBase64, "base64");
  } catch {
    throw ApiError.badRequest("Could not decode the uploaded file.");
  }

  // Agreements are uploaded by the Stall Prabhari (Dec 2026) and approved directly by the Municipal Commissioner.
  if (req.admin?.role !== "stall_prabhari") throw new ApiError(403, "Shop agreements are uploaded by the Stall Prabhari.");
  const request = await uploadShopAgreementDocument(
    paramsParsed.data.shopNo,
    fileData,
    bodyParsed.data.fileName,
    req.admin.displayName,
    bodyParsed.data.agreementNumber,
    bodyParsed.data.agreementDate,
  );
  res.status(200).json({ request });
});

/** GET /api/v1/shops/:shopNo/agreement-document - metadata only (no PDF bytes), for showing upload info on the shop detail page. This is the live, approved document only - see the /pending-request endpoint for a request still in review. */
export const getShopAgreementDocumentMetaHandler = asyncHandler(async (req: Request, res: Response) => {
  const parsed = shopNoParamSchema.safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid shop number");
  const meta = await getShopAgreementDocumentMeta(parsed.data.shopNo);
  res.status(200).json({ document: meta });
});

/** GET /api/v1/shops/:shopNo/agreement-documents - every agreement of the shop (latest first), metadata only. */
export const listShopAgreementDocumentsHandler = asyncHandler(async (req: Request, res: Response) => {
  const parsed = shopNoParamSchema.safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid shop number");
  res.status(200).json({ documents: await shopAgreementDocumentRepository.listMetaByShopNo(parsed.data.shopNo) });
});

/** GET /api/v1/shops/:shopNo/agreement-documents/:id/file - one of the shop's agreements. */
export const getShopAgreementDocumentFileById = asyncHandler(async (req: Request, res: Response) => {
  const parsed = z.object({ shopNo: z.string().trim().min(1).max(32), id: z.coerce.number().int().positive() }).safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid document");
  const doc = await shopAgreementDocumentRepository.findFullById(parsed.data.shopNo, parsed.data.id);
  if (!doc) throw ApiError.notFound("Agreement document not found.");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${doc.file_name.replace(/"/g, "")}"`);
  res.status(200).send(doc.file_data);
});

/** GET /api/v1/admin/shops/:shopNo/agreement-document/file - the actual PDF bytes of the live, approved document, served inline for viewing/downloading. */
export const getShopAgreementDocumentFile = asyncHandler(async (req: Request, res: Response) => {
  const parsed = shopNoParamSchema.safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid shop number");
  const doc = await shopAgreementDocumentRepository.findFullByShopNo(parsed.data.shopNo);
  if (!doc) throw ApiError.notFound("No agreement document has been uploaded for this shop.");

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${doc.file_name.replace(/"/g, "")}"`);
  res.status(200).send(doc.file_data);
});

/** GET /api/v1/shops/:shopNo/agreement-document/pending-request - metadata for the shop's document currently awaiting review, if any. */
export const getShopAgreementDocumentPendingRequest = asyncHandler(async (req: Request, res: Response) => {
  const parsed = shopNoParamSchema.safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid shop number");
  const request = await shopAgreementDocumentRequestRepository.findPendingByShopNo(parsed.data.shopNo);
  res.status(200).json({ request });
});

/** GET /api/v1/shops/:shopNo/agreement-document/pending-request/file - the PDF still in review (so the uploader and
 *  officers can see what was uploaded before it is approved). */
export const getShopAgreementDocumentPendingFile = asyncHandler(async (req: Request, res: Response) => {
  const parsed = shopNoParamSchema.safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid shop number");
  const meta = await shopAgreementDocumentRequestRepository.findPendingByShopNo(parsed.data.shopNo);
  const request = meta ? await shopAgreementDocumentRequestRepository.findFullById(Number(meta.id)) : null;
  if (!request) throw ApiError.notFound("No agreement document is awaiting approval for this shop.");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${request.file_name.replace(/"/g, "")}"`);
  res.status(200).send(request.file_data);
});

/** GET /api/v1/admin/shop-agreement-document-requests - the reviewer's queue: every pending request currently sitting at the calling admin's own stage. */
export const listShopAgreementDocumentRequestsHandler = asyncHandler(async (req: Request, res: Response) => {
  // The Municipal Commissioner approves every agreement; the Stall Prabhari sees what is waiting.
  const role = req.admin!.role;
  if (role !== "commissioner" && role !== "stall_prabhari") {
    res.status(200).json({ requests: [] });
    return;
  }
  const requests = await shopAgreementDocumentRequestRepository.listPendingForStage("commissioner");
  res.status(200).json({ requests });
});

/** GET /api/v1/admin/shop-agreement-document-requests/:id/file - the PDF bytes of a request still under review, for the reviewer to actually look at before deciding. */
export const getShopAgreementDocumentRequestFile = asyncHandler(async (req: Request, res: Response) => {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid request id");
  const request = await shopAgreementDocumentRequestRepository.findFullById(parsed.data.id);
  if (!request) throw ApiError.notFound("Document request not found");

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${request.file_name.replace(/"/g, "")}"`);
  res.status(200).send(request.file_data);
});

const decisionBodySchema = z.object({ notes: z.string().trim().max(2000).nullish() });

/** POST /api/v1/admin/shop-agreement-document-requests/:id/approve */
export const approveShopAgreementDocumentRequestHandler = asyncHandler(async (req: Request, res: Response) => {
  const paramsParsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(req.params);
  if (!paramsParsed.success) throw ApiError.badRequest("Invalid request id");
  const bodyParsed = decisionBodySchema.safeParse(req.body);
  if (!bodyParsed.success) throw ApiError.badRequest("Invalid input", bodyParsed.error.flatten().fieldErrors);

  const request = await approveShopAgreementDocumentRequest(paramsParsed.data.id, req.admin!, bodyParsed.data.notes ?? null);
  res.status(200).json({ request });
});

const rejectBodySchema = z.object({ reason: z.string().trim().min(1, "A reason is required to reject a document.").max(2000) });

/** POST /api/v1/admin/shop-agreement-document-requests/:id/reject */
export const rejectShopAgreementDocumentRequestHandler = asyncHandler(async (req: Request, res: Response) => {
  const paramsParsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(req.params);
  if (!paramsParsed.success) throw ApiError.badRequest("Invalid request id");
  const bodyParsed = rejectBodySchema.safeParse(req.body);
  if (!bodyParsed.success) throw ApiError.badRequest("Invalid input", bodyParsed.error.flatten().fieldErrors);

  const request = await rejectShopAgreementDocumentRequest(paramsParsed.data.id, req.admin!, bodyParsed.data.reason);
  res.status(200).json({ request });
});

/**
 * GET /api/v1/admin/shop-agreement-documents?q= - every shop's agreement PDF in one register, for the Commissioner, City
 * Manager and Deputy Commissioner to look at: the approved (live) copy and any upload still in review (at whichever
 * stage), view only. The files open through the existing /shops/:shopNo/agreement-document[/pending-request]/file routes.
 */
export const listAllShopAgreementDocumentsHandler = asyncHandler(async (req: Request, res: Response) => {
  const q = z.string().trim().max(64).optional().catch(undefined).parse(req.query.q) || null;
  const { rows } = await pool.query(
    `SELECT s.shop_no, s.market_name,
            d.id AS approved_id, d.file_name AS approved_file_name, d.file_size AS approved_file_size, d.uploaded_by AS approved_uploaded_by,
            d.uploaded_at AS approved_uploaded_at, d.agreement_number AS approved_agreement_number,
            to_char(d.agreement_date, 'YYYY-MM-DD') AS approved_agreement_date, d.approved_by,
            (SELECT count(*)::int FROM shop_agreement_documents x WHERE x.shop_no = s.shop_no) AS agreement_count,
            r.file_name AS pending_file_name, r.file_size AS pending_file_size, r.uploaded_by AS pending_uploaded_by, r.uploaded_at AS pending_uploaded_at,
            r.current_stage AS pending_stage, r.agreement_number AS pending_agreement_number, to_char(r.agreement_date, 'YYYY-MM-DD') AS pending_agreement_date
       FROM shops s
       LEFT JOIN LATERAL (SELECT * FROM shop_agreement_documents d WHERE d.shop_no = s.shop_no
                           ORDER BY d.agreement_date DESC NULLS LAST, d.id DESC LIMIT 1) d ON TRUE
       LEFT JOIN shop_agreement_document_requests r ON r.shop_no = s.shop_no AND r.status = 'pending'
      WHERE (d.id IS NOT NULL OR r.id IS NOT NULL)
        AND ($1::text IS NULL OR s.shop_no ILIKE '%' || $1 || '%' OR COALESCE(s.market_name, '') ILIKE '%' || $1 || '%')
      ORDER BY GREATEST(d.uploaded_at, r.uploaded_at) DESC NULLS LAST
      LIMIT 500`,
    [q],
  );
  res.status(200).json({ documents: rows });
});
