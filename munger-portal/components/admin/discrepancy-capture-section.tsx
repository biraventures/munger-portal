"use client";

import { PhotoSourceButtons, PickedFilePreview } from "@/components/admin/photo-source-buttons";
import { useState } from "react";
import { Camera, CheckCircle2, CreditCard, FileText, Loader2, MapPin, MapPinOff, UserRound } from "lucide-react";
import type { DiscrepancyPhotoNeeds } from "@/lib/discrepancy-photo-rules";
import type { AdminPropertyFormState } from "@/components/admin/property-details-form";
import { FinancialYearSelect } from "@/components/operator/financial-year-select";
import { getCurrentGpsPosition } from "@/lib/geolocation";
import { prepareDocumentFile, shrinkPhotoFile } from "@/lib/upload-limits";

export interface CaptureState {
  gpsLat: number | null;
  gpsLng: number | null;
  photoFile: File | null;
  previousReceiptFile: File | null;
  aadhaarFile: File | null;
  ownerFile: File | null;
}

export function blankCaptureState(): CaptureState {
  return { gpsLat: null, gpsLng: null, photoFile: null, previousReceiptFile: null, aadhaarFile: null, ownerFile: null };
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function PhotoSlot({
  label,
  icon,
  required,
  file,
  onChange,
  document,
}: {
  label: string;
  icon: React.ReactNode;
  /** A document (Aadhaar, receipt, land papers...): may also be attached from the device as a photo or PDF. */
  document?: boolean;
  required?: boolean;
  file: File | null;
  onChange: (file: File | null) => void;
}) {
  const previewUrl = file && file.type !== "application/pdf" ? URL.createObjectURL(file) : null;
  const [pickError, setPickError] = useState<string | null>(null);
  const inputId = `photo-slot-${label.replace(/\s+/g, "-").toLowerCase()}`;

  return (
    <div
      className={`rounded-lg border-2 border-dashed p-4 text-center ${file ? "border-green-300 bg-green-50" : "border-nnm-blue/40 bg-blue-50/50"}`}
    >
      <div className="flex flex-col items-center gap-2">
        {file ? (
          <PickedFilePreview file={file} url={previewUrl} label={label} className="h-24 w-24" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-nnm-blue shadow-sm">{icon}</span>
        )}
        <span className="text-sm font-semibold text-slate-800">
          {label}
          {required && <span className="text-red-500"> *</span>}
        </span>
        <PhotoSourceButtons
          idBase={inputId}
          hasFile={!!file}
          document={document}
          onFile={async (files) => {
            const f = files?.[0];
            setPickError(null);
            try {
              onChange(f ? await (document ? prepareDocumentFile(f) : shrinkPhotoFile(f)) : null);
            } catch (e) {
              setPickError(e instanceof Error ? e.message : "Could not use that file.");
            }
          }}
        />
        {pickError && <span className="text-xs text-red-600">{pickError}</span>}
      </div>
    </div>
  );
}

/** Prominent photo + GPS capture block for a discrepancy submission - this was previously a plain file input and small text note, hard to notice; now large, clearly-labeled buttons with visible captured/not-captured state. */
export function DiscrepancyCaptureSection({
  state,
  onChange,
  hideAadhaar,
  needs,
  onFile,
  oldHolding,
}: {
  state: CaptureState;
  onChange: (next: CaptureState) => void;
  /** Old (MUNG-MIG-) holding survey: a "refused to give" tick under the Aadhaar card and the old receipt, and the
   *  year tax was paid till as on the receipt. The ticks and the year live on the property form. */
  oldHolding?: {
    form: AdminPropertyFormState;
    onFormChange: (next: AdminPropertyFormState) => void;
  };
  /** Owner died or refused Aadhaar: no Aadhaar card photo is taken. */
  hideAadhaar?: boolean;
  /** Which photos the changes make required (lib/discrepancy-photo-rules). */
  needs?: DiscrepancyPhotoNeeds;
  /** Photos already on the request (a resubmission keeps them unless retaken). */
  onFile?: { site: boolean; aadhaar: boolean; owner: boolean; receipt?: boolean };
}) {
  const of = oldHolding?.form;
  const setOf = (patch: Partial<AdminPropertyFormState>) => of && oldHolding.onFormChange({ ...of, ...patch });
  const hasReceipt = !!state.previousReceiptFile || !!onFile?.receipt;
  const siteNeeded = !!needs?.site.length;
  const nameChanged = !!needs?.nameChanged;
  const [capturingGps, setCapturingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  async function handleCaptureGps() {
    setCapturingGps(true);
    setGpsError(null);
    try {
      const gps = await getCurrentGpsPosition();
      if (!gps) {
        setGpsError("Could not get your location - check that location access is allowed for this site.");
        return;
      }
      onChange({ ...state, gpsLat: gps.lat, gpsLng: gps.lng });
    } finally {
      setCapturingGps(false);
    }
  }

  return (
    <div className="rounded-xl border-2 border-nnm-blue bg-white p-6">
      <h2 className="mb-1 text-base font-semibold text-slate-900">Photos &amp; Location</h2>
      {of ? (
        <p className="mb-4 text-sm text-slate-500">
          Attach the owner&apos;s Aadhaar card and the old tax receipt - or tick that the owner refused to give them. With the receipt,
          choose the year tax was paid till as on it; without it, that year stays as it is. Photo of the site is required when the area,
          floor area or solid waste user type changes; the holding owner&apos;s photo when the owner&apos;s name changes.
        </p>
      ) : (
        <p className="mb-4 text-sm text-slate-500">
          Photo of the site is required when the area, floor area or solid waste user type changes (not for road type or usage type); photos
          of the owner&apos;s Aadhaar card and of the holding owner are required when the owner&apos;s name changes. Otherwise photos are
          optional.
        </p>
      )}
      {(siteNeeded || nameChanged) && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {siteNeeded && <>The {needs!.site.join(", ")} changes - a photo of the site is required. </>}
          {nameChanged &&
            (of ? (
              <>The owner&apos;s name changes - a photo of the holding owner is required.</>
            ) : (
              <>The owner&apos;s name changes - photos of the Aadhaar card and of the holding owner are required.</>
            ))}
        </p>
      )}

      <div className="mb-4">
        <button
          type="button"
          onClick={handleCaptureGps}
          disabled={capturingGps}
          className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3.5 text-sm font-semibold shadow-sm disabled:opacity-60 ${
            state.gpsLat !== null ? "bg-green-600 text-white" : "bg-nnm-blue text-white hover:bg-nnm-blue-dark"
          }`}
        >
          {capturingGps ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Getting your location…
            </>
          ) : state.gpsLat !== null ? (
            <>
              <CheckCircle2 className="h-5 w-5" />
              Location Captured ({state.gpsLat.toFixed(5)}, {state.gpsLng?.toFixed(5)}) - Tap to Recapture
            </>
          ) : (
            <>
              <MapPin className="h-5 w-5" />
              Capture Holding&apos;s GPS Location
            </>
          )}
        </button>
        {gpsError && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-red-600">
            <MapPinOff className="h-3.5 w-3.5" />
            {gpsError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PhotoSlot
          label={onFile?.site && !state.photoFile ? "Site Photo (on file)" : "Site Photo"}
          icon={<Camera className="h-5 w-5" />}
          required={siteNeeded}
          file={state.photoFile}
          onChange={(f) => onChange({ ...state, photoFile: f })}
        />
        <div>
          {!of?.receiptRefused && (
            <PhotoSlot
              label={
                onFile?.receipt && !state.previousReceiptFile ? "Previous Year's Tax Receipt (on file)" : "Previous Year's Tax Receipt"
              }
              icon={<FileText className="h-5 w-5" />}
              required={!!of}
              document
              file={state.previousReceiptFile}
              onChange={(f) => onChange({ ...state, previousReceiptFile: f })}
            />
          )}
          {of && (
            <>
              <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4"
                  checked={of.receiptRefused}
                  onChange={(e) => {
                    setOf({ receiptRefused: e.target.checked, taxPaidTillYear: e.target.checked ? "" : of.taxPaidTillYear });
                    if (e.target.checked) onChange({ ...state, previousReceiptFile: null });
                  }}
                />
                <span>
                  Owner refused to give the old receipt
                  {of.receiptRefused && <span className="block text-xs text-slate-500">The year tax was paid till stays as it is.</span>}
                </span>
              </label>
              {!of.receiptRefused && hasReceipt && (
                <label className="mt-2 block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Tax paid till (as on the receipt) <span className="text-red-500">*</span>
                  </span>
                  <FinancialYearSelect
                    value={of.taxPaidTillYear}
                    onChange={(v) => setOf({ taxPaidTillYear: v })}
                    startYear={1990}
                    endYear={new Date().getFullYear()}
                    allowBlank
                    blankLabel="Choose the year"
                  />
                </label>
              )}
            </>
          )}
        </div>
        <div>
          {!hideAadhaar && (
            <PhotoSlot
              label={onFile?.aadhaar && !state.aadhaarFile ? "Owner's Aadhaar Card (on file)" : "Owner's Aadhaar Card"}
              icon={<CreditCard className="h-5 w-5" />}
              required={of ? !of.ownerDeceased : nameChanged}
              document
              file={state.aadhaarFile}
              onChange={(f) => onChange({ ...state, aadhaarFile: f })}
            />
          )}
          {of && !of.ownerDeceased && (
            <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={of.aadhaarRefused}
                onChange={(e) => {
                  setOf({ aadhaarRefused: e.target.checked });
                  if (e.target.checked) onChange({ ...state, aadhaarFile: null });
                }}
              />
              <span>Owner refused to give the Aadhaar card</span>
            </label>
          )}
        </div>
        <PhotoSlot
          label={onFile?.owner && !state.ownerFile ? "Holding Owner's Photo (on file)" : "Holding Owner's Photo"}
          icon={<UserRound className="h-5 w-5" />}
          required={nameChanged}
          file={state.ownerFile}
          onChange={(f) => onChange({ ...state, ownerFile: f })}
        />
      </div>
    </div>
  );
}
