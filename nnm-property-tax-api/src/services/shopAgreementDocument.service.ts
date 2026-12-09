import { pool } from "../config/db";
import { shopAgreementDocumentRepository } from "../repositories/shopAgreementDocument.repository";
import { shopAgreementDocumentRequestRepository } from "../repositories/shopAgreementDocumentRequest.repository";
import { shopRepository } from "../repositories/shop.repository";
import { ApiError } from "../utils/ApiError";
import type { ShopAgreementDocumentMeta, ShopAgreementDocumentRequestMeta } from "../types/shop.types";
import type { AdminRole } from "../types/admin.types";
import { assertUploadSize } from "../utils/uploadLimits";

// The app's JSON body-parser limit is 10MB (see app.ts) - base64
// encoding a PDF grows its size by roughly a third, so 7MB raw stays
// safely under that limit with margin for the rest of the JSON
// payload, without needing to raise the global body-size limit (which
// would apply to every other endpoint too, not just this one).
const MAX_FILE_SIZE_BYTES = 7 * 1024 * 1024;

/**
 * Stall Prabhari: uploads a shop's signed agreement PDF with its agreement number and date. It waits for the Municipal
 * Commissioner, who approves it directly; once approved it is kept for ever - never replaced or changed. A later
 * agreement is uploaded the same way and added alongside the earlier ones (migration 217).
 */
export async function uploadShopAgreementDocument(
  shopNo: string,
  fileData: Buffer,
  fileName: string,
  uploadedBy: string,
  agreementNumber: string,
  agreementDate: string,
): Promise<ShopAgreementDocumentRequestMeta> {
  const shop = await shopRepository.findByShopNo(shopNo);
  if (!shop) throw ApiError.notFound(`Shop not found: ${shopNo}`);

  if (fileData.length === 0) throw ApiError.badRequest("The uploaded file appears to be empty.");
  if (fileData.length > MAX_FILE_SIZE_BYTES) {
    throw ApiError.badRequest(`File is too large - the limit is ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`);
  }
  // %PDF magic bytes - a lightweight check that this is actually a PDF, not just a file renamed with a .pdf extension.
  const isPdf = fileData.length >= 4 && fileData.subarray(0, 4).toString("ascii") === "%PDF";
  if (!isPdf) throw ApiError.badRequest("Only PDF files are accepted.");
  assertUploadSize("application/pdf", fileData.length);

  const number = agreementNumber.trim();
  if (!number) throw ApiError.badRequest("Enter the agreement number.");
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(agreementDate) || Number.isNaN(Date.parse(agreementDate))) throw ApiError.badRequest("Enter the date of the agreement.");
  if (agreementDate > today) throw ApiError.badRequest("The agreement date cannot be in the future.");
  if (agreementDate < "1950-01-01") throw ApiError.badRequest("Check the agreement date.");

  const pending = await shopAgreementDocumentRequestRepository.findPendingByShopNo(shopNo);
  if (pending) {
    throw ApiError.badRequest(
      `An agreement of this shop (No. ${pending.agreement_number ?? "-"}) is already waiting for the Municipal Commissioner's approval - upload the next one after it is decided.`,
    );
  }
  const existing = await shopAgreementDocumentRepository.listMetaByShopNo(shopNo);
  if (existing.some((d) => (d.agreement_number ?? "").trim().toUpperCase() === number.toUpperCase())) {
    throw ApiError.badRequest(`Agreement No. ${number} is already saved for this shop.`);
  }
  return shopAgreementDocumentRequestRepository.create({
    shopNo,
    fileData,
    fileName,
    fileSize: fileData.length,
    isChange: existing.length > 0,
    uploadedBy,
    agreementNumber: number.slice(0, 100),
    agreementDate,
  });
}

export async function getShopAgreementDocumentMeta(shopNo: string): Promise<ShopAgreementDocumentMeta | null> {
  return shopAgreementDocumentRepository.findMetaByShopNo(shopNo);
}

function assertCommissioner(role: AdminRole) {
  if (role !== "commissioner") throw new ApiError(403, "Shop agreements are approved by the Municipal Commissioner.");
}

/** Municipal Commissioner: approves - the agreement is saved for ever, added to the shop's agreements (never replacing one). */
export async function approveShopAgreementDocumentRequest(
  requestId: number,
  admin: { role: AdminRole; username: string; displayName: string },
  notes: string | null,
): Promise<ShopAgreementDocumentRequestMeta> {
  assertCommissioner(admin.role);
  const request = await shopAgreementDocumentRequestRepository.findFullById(requestId);
  if (!request) throw ApiError.notFound("Document request not found");
  if (request.status !== "pending") throw ApiError.badRequest("This request has already been decided.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const finalized = await shopAgreementDocumentRequestRepository.approveFinal(requestId, request.current_stage, client);
    if (!finalized) throw ApiError.badRequest("This request was already decided before your approval could be recorded - please refresh.");
    await shopAgreementDocumentRequestRepository.recordApproval(requestId, "commissioner", admin.username, admin.displayName, notes, client);
    await shopAgreementDocumentRepository.insert(
      {
        shopNo: request.shop_no,
        fileData: request.file_data,
        fileName: request.file_name,
        fileSize: request.file_size,
        uploadedBy: request.uploaded_by,
        uploadedAt: request.uploaded_at,
        agreementNumber: request.agreement_number,
        agreementDate: request.agreement_date_text ?? null,
        approvedBy: admin.displayName,
        requestId: Number(request.id),
      },
      client,
    );
    await client.query("COMMIT");
    return finalized;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function rejectShopAgreementDocumentRequest(
  requestId: number,
  admin: { role: AdminRole; username: string; displayName: string },
  reason: string,
): Promise<ShopAgreementDocumentRequestMeta> {
  assertCommissioner(admin.role);
  const request = await shopAgreementDocumentRequestRepository.findFullById(requestId);
  if (!request) throw ApiError.notFound("Document request not found");
  if (request.status !== "pending") throw ApiError.badRequest("This request has already been decided.");

  const rejected = await shopAgreementDocumentRequestRepository.reject(requestId, request.current_stage, admin.username, admin.role, reason);
  if (!rejected) throw ApiError.badRequest("This request was already decided before your rejection could be recorded - please refresh.");
  return rejected;
}
