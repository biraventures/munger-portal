"use client";

import { UserChargePaidTill } from "@/components/operator/user-charge-paid-till";
import {
  FloorChangeBox,
  blankFloorChange,
  floorChangeFromSaved,
  floorChangePayload,
  floorRowExtras,
  withSources,
  type FloorChangeState,
} from "@/components/floor-change-box";

import { Plus } from "lucide-react";
import { FinancialYearSelect } from "@/components/operator/financial-year-select";
import { FloorRow, makeBlankFloor, type FloorFormState } from "@/components/operator/floor-row";

const inputClass =
  "w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-nnm-blue focus:ring-offset-1";
const labelClass = "mb-1.5 block text-sm font-medium text-slate-700";

export interface AdminPropertyFormState {
  ownerName: string;
  mobileNo: string;
  aadhaarNumber: string;
  /** The original owner has died: no Aadhaar number is required. */
  ownerDeceased: boolean;
  /** The owner does not agree to give Aadhaar details: no Aadhaar number is required. */
  aadhaarRefused: boolean;
  /** Old holding survey: the owner refused to give the old tax receipt (tax paid till stays as it is). */
  receiptRefused: boolean;
  /** Old holding survey: the year tax was paid till, as on the old receipt ("" = not stated). */
  taxPaidTillYear: string;
  areaSqft: string;
  address: string;
  ward: string;
  assessmentYear: string;
  roadType: "PMR" | "MR" | "OR";
  holdingCreationYear: string;
  solidWasteChargeType: string;
  solidWastePaidTillYear: string;
  isBwg: boolean;
  isSlum: boolean;
  floors: FloorFormState[];
  /** How a floor change applies (from a year / correction) - see FloorChangeBox. */
  floorChange: FloorChangeState;
}

export function blankAdminPropertyForm(): AdminPropertyFormState {
  return {
    ownerName: "",
    mobileNo: "",
    aadhaarNumber: "",
    ownerDeceased: false,
    aadhaarRefused: false,
    receiptRefused: false,
    taxPaidTillYear: "",
    areaSqft: "",
    address: "",
    ward: "",
    assessmentYear: currentAssessmentYear(),
    roadType: "MR",
    holdingCreationYear: "",
    solidWasteChargeType: "",
    solidWastePaidTillYear: "",
    isBwg: false,
    isSlum: false,
    floors: [makeBlankFloor(0)],
    floorChange: blankFloorChange(),
  };
}

export function propertyFormToPayload(form: AdminPropertyFormState): Record<string, unknown> {
  return {
    ownerName: form.ownerName.trim(),
    mobileNo: form.mobileNo.trim() || null,
    aadhaarNumber: form.ownerDeceased || form.aadhaarRefused ? null : form.aadhaarNumber.trim() || null,
    ...(form.ownerDeceased ? { ownerDeceased: true } : {}),
    ...(form.aadhaarRefused && !form.ownerDeceased ? { aadhaarRefused: true } : {}),
    // Tax paid till: set on a survey only where the record has none (or from the old receipt on an old holding survey);
    // the server keeps it only then.
    ...(form.receiptRefused ? { receiptRefused: true } : {}),
    ...(form.taxPaidTillYear ? { taxPaidTillYear: form.taxPaidTillYear } : {}),
    areaSqft: Number(form.areaSqft) || 0,
    address: form.address.trim(),
    ward: form.ward.trim() || null,
    assessmentYear: form.assessmentYear.trim(),
    roadType: form.roadType,
    holdingCreationYear: form.holdingCreationYear.trim(),
    solidWasteChargeType: form.solidWasteChargeType || null,
    solidWastePaidTillYear: form.solidWastePaidTillYear || null,
    isBwg: form.isBwg,
    isSlum: form.isSlum,
    // Floor-by-floor change statements (ignored by the server when the floors are not changed).
    ...(form.floorChange &&
    (form.floorChange.reason.trim() || Object.keys(form.floorChange.removed).length || form.floors.some((f) => f.changeKind))
      ? { floorChange: floorChangePayload(form.floorChange) }
      : {}),
    floors: form.floors.map((f) => ({
      floorLabel: f.floorLabel,
      buildupSqft: Number(f.buildupSqft) || 0,
      constType: f.constType,
      usageType: f.usageType,
      occupancy: f.occupancy,
      yearBuilt: f.yearBuilt.trim() || null,
      closingYear: f.closingYear.trim() || null,
      ...floorRowExtras(f),
    })),
  };
}

/** Prefills from the shape GET /properties/:holdingNo returns (see AdminFullPropertyResult in lib/admin-api.ts). */
/** Same as propertyFormFromExisting, but for data already in the PropertySaveInput shape (camelCase) - e.g. a discrepancy request's proposed_data, which was built by propertyFormToPayload in the first place. */
export function propertyFormFromProposedData(data: Record<string, unknown>): AdminPropertyFormState {
  const floors = (data.floors as Record<string, unknown>[] | undefined) ?? [];
  return {
    ownerName: String(data.ownerName ?? ""),
    mobileNo: String(data.mobileNo ?? ""),
    aadhaarNumber: String(data.aadhaarNumber ?? ""),
    ownerDeceased: data.ownerDeceased === true,
    aadhaarRefused: data.aadhaarRefused === true,
    receiptRefused: data.receiptRefused === true,
    taxPaidTillYear: String(data.taxPaidTillYear ?? ""),
    areaSqft: String(data.areaSqft ?? ""),
    address: String(data.address ?? ""),
    ward: String(data.ward ?? ""),
    assessmentYear: String(data.assessmentYear ?? ""),
    roadType: (data.roadType as "PMR" | "MR" | "OR") ?? "MR",
    holdingCreationYear: String(data.holdingCreationYear ?? ""),
    solidWasteChargeType: String(data.solidWasteChargeType ?? ""),
    solidWastePaidTillYear: String(data.solidWastePaidTillYear ?? ""),
    isBwg: Boolean(data.isBwg),
    isSlum: Boolean(data.isSlum),
    floorChange: floorChangeFromSaved(data.floorChange),
    floors:
      floors.length > 0
        ? floors.map((f, i) => ({
            key: `proposed-${i}`,
            floorLabel: String(f.floorLabel ?? ""),
            buildupSqft: String(f.buildupSqft ?? ""),
            constType: (f.constType as "RCC" | "Asbestos" | "Other") ?? "RCC",
            usageType: String(f.usageType ?? ""),
            occupancy: (f.occupancy as "self" | "rented") ?? "self",
            yearBuilt: String(f.yearBuilt ?? ""),
            closingYear: String(f.closingYear ?? ""),
            // The floor-by-floor statements saved on the request.
            source: (f.source as FloorFormState["source"]) ?? null,
            changeKind: ((f.change as { kind?: string } | null)?.kind as FloorFormState["changeKind"]) ?? "",
            changeYear: String((f.change as { effectiveYear?: string | null } | null)?.effectiveYear ?? ""),
          }))
        : [makeBlankFloor(0)],
  };
}

// Values from old uploads can be stored loosely ("rcc", "Self", "2015-16", an Aadhaar with spaces or "NA"); the form
// takes them in the form the server accepts, so a dropdown never shows one value while holding another.
function cleanAadhaar(v: unknown): string {
  const digits = String(v ?? "").replace(/[\s-]/g, "");
  return /^\d{12}$/.test(digits) ? digits : "";
}
function cleanYear(v: unknown): string {
  const t = String(v ?? "").trim();
  const short = /^(\d{4})\s*[-/]\s*(\d{2})$/.exec(t);
  if (short) return `${short[1]}-${short[1]!.slice(0, 2)}${short[2]}`;
  const long = /^(\d{4})\s*[-/]\s*(\d{4})$/.exec(t);
  return long ? `${long[1]}-${long[2]}` : t;
}
function cleanRoadType(v: unknown): "PMR" | "MR" | "OR" {
  const t = String(v ?? "")
    .trim()
    .toUpperCase();
  return t === "PMR" || t === "OR" ? t : "MR";
}
function cleanConstType(v: unknown): "RCC" | "Asbestos" | "Other" {
  const t = String(v ?? "")
    .trim()
    .toLowerCase();
  return t === "rcc" ? "RCC" : t === "asbestos" ? "Asbestos" : t === "other" ? "Other" : "RCC";
}
function cleanOccupancy(v: unknown): "self" | "rented" {
  return String(v ?? "")
    .trim()
    .toLowerCase() === "rented"
    ? "rented"
    : "self";
}

export function propertyFormFromExisting(property: Record<string, unknown>, floors: Record<string, unknown>[]): AdminPropertyFormState {
  return {
    ownerName: String(property.owner_name ?? ""),
    mobileNo: String(property.mobile_no ?? ""),
    aadhaarNumber: cleanAadhaar(property.aadhaar_number),
    ownerDeceased: false,
    aadhaarRefused: false,
    receiptRefused: false,
    taxPaidTillYear: "",
    areaSqft: String(property.area_sqft ?? ""),
    address: String(property.address ?? ""),
    ward: String(property.ward ?? ""),
    // A survey assesses the holding afresh: this year.
    assessmentYear: currentAssessmentYear(),
    roadType: cleanRoadType(property.road_type),
    holdingCreationYear: cleanYear(property.holding_creation_year),
    solidWasteChargeType: String(property.solid_waste_charge_type ?? ""),
    solidWastePaidTillYear: cleanYear(property.solid_waste_paid_till_year),
    isBwg: Boolean(property.is_bwg),
    isSlum: Boolean(property.is_slum),
    floorChange: blankFloorChange(),
    // Each recorded floor remembers itself (`source`), for floor-by-floor change statements.
    floors:
      floors.length > 0
        ? withSources(
            floors.map((f, i) => ({
              key: `existing-${i}`,
              floorLabel: String(f.floor_label ?? ""),
              buildupSqft: String(f.buildup_sqft ?? ""),
              constType: cleanConstType(f.const_type),
              usageType: String(f.usage_type ?? ""),
              occupancy: cleanOccupancy(f.occupancy),
              yearBuilt: cleanYear(f.year_built),
              closingYear: cleanYear(f.closing_year),
            })),
          )
        : [makeBlankFloor(0)],
  };
}

/** The financial year (April-March) we are in, e.g. "2026-2027" - the default assessment year. */
export function currentAssessmentYear(): string {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  const start = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${start}-${start + 1}`;
}
const CURRENT_START_YEAR = Number(currentAssessmentYear().slice(0, 4));

export function AdminPropertyDetailsForm({
  form,
  onChange,
  usageTypes,
  solidWasteChargeTypes,
  originalFloors,
  premisesPhoto,
  onPremisesPhoto,
  taxPaidTill,
}: {
  form: AdminPropertyFormState;
  onChange: (next: AdminPropertyFormState) => void;
  usageTypes: string[];
  solidWasteChargeTypes: string[];
  /** The holding's floors as recorded - when given, a floor change asks how it applies (FloorChangeBox). */
  originalFloors?: FloorFormState[];
  /** When given, the premises photo is picked here (change requests); otherwise the holding photo taken on the report serves. */
  premisesPhoto?: File | null;
  onPremisesPhoto?: (f: File | null) => void;
  /** Surveys: the year tax was paid till as on record is shown; it can be chosen only when the record has none (or, on
   *  an old holding survey, from the old receipt). */
  taxPaidTill?: { recorded: string | null; editable: boolean; hint?: string };
}) {
  function updateField<K extends keyof AdminPropertyFormState>(key: K, value: AdminPropertyFormState[K]) {
    onChange({ ...form, [key]: value });
  }

  function updateFloor(index: number, next: FloorFormState) {
    const floors = form.floors.slice();
    floors[index] = next;
    onChange({ ...form, floors });
  }

  function addFloor() {
    onChange({ ...form, floors: [...form.floors, makeBlankFloor(form.floors.length)] });
  }

  function removeFloor(index: number) {
    onChange({ ...form, floors: form.floors.filter((_, i) => i !== index) });
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Owner name</label>
          <input value={form.ownerName} onChange={(e) => updateField("ownerName", e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Total area (sq ft)</label>
          <input
            type="number"
            min="0"
            value={form.areaSqft}
            onChange={(e) => updateField("areaSqft", e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Mobile number</label>
          <input value={form.mobileNo} onChange={(e) => updateField("mobileNo", e.target.value)} maxLength={15} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Aadhaar number</label>
          <input
            value={form.ownerDeceased || form.aadhaarRefused ? "" : form.aadhaarNumber}
            onChange={(e) => updateField("aadhaarNumber", e.target.value.replace(/\D/g, ""))}
            maxLength={12}
            disabled={form.ownerDeceased || form.aadhaarRefused}
            placeholder={
              form.ownerDeceased
                ? "Not required - original owner has died"
                : form.aadhaarRefused
                  ? "Not required - owner did not agree to give Aadhaar"
                  : "12-digit number"
            }
            className={`${inputClass} disabled:bg-slate-100`}
          />
          <label className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={form.ownerDeceased}
              onChange={(e) =>
                onChange({ ...form, ownerDeceased: e.target.checked, aadhaarRefused: e.target.checked ? false : form.aadhaarRefused })
              }
              className="h-3.5 w-3.5"
            />
            Original owner has died (Aadhaar not required)
          </label>
          <label className="mt-1 flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={form.aadhaarRefused}
              onChange={(e) =>
                onChange({ ...form, aadhaarRefused: e.target.checked, ownerDeceased: e.target.checked ? false : form.ownerDeceased })
              }
              className="h-3.5 w-3.5"
            />
            Owner does not agree to give Aadhaar details (Aadhaar not required)
          </label>
        </div>
      </div>

      <div>
        <label className={labelClass}>Address</label>
        <input value={form.address} onChange={(e) => updateField("address", e.target.value)} className={inputClass} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className={labelClass}>Ward</label>
          <input value={form.ward} onChange={(e) => updateField("ward", e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Assessment year</label>
          <FinancialYearSelect
            value={form.assessmentYear}
            onChange={(v) => updateField("assessmentYear", v)}
            startYear={1990}
            endYear={CURRENT_START_YEAR}
          />
        </div>
        <div>
          <label className={labelClass}>Road type</label>
          <select
            value={form.roadType}
            onChange={(e) => updateField("roadType", e.target.value as "PMR" | "MR" | "OR")}
            className={inputClass}
          >
            <option value="PMR">Principal Main Road (PMR)</option>
            <option value="MR">Main Road (MR)</option>
            <option value="OR">Other Road (OR)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Holding creation year</label>
          <FinancialYearSelect
            value={form.holdingCreationYear}
            onChange={(v) => updateField("holdingCreationYear", v)}
            startYear={1900}
            endYear={CURRENT_START_YEAR}
            allowBlank
            blankLabel="Choose the year"
          />
        </div>
        {taxPaidTill && (
          <div>
            <label className={labelClass}>Tax paid till</label>
            {taxPaidTill.editable || !taxPaidTill.recorded ? (
              <FinancialYearSelect
                value={form.taxPaidTillYear}
                onChange={(v) => updateField("taxPaidTillYear", v)}
                startYear={1990}
                endYear={CURRENT_START_YEAR}
                allowBlank
                blankLabel={taxPaidTill.recorded ? `${taxPaidTill.recorded} (as on record)` : "Not known / nothing paid"}
              />
            ) : (
              <p className="rounded-md border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-700">
                {taxPaidTill.recorded} (as on record)
              </p>
            )}
            {taxPaidTill.hint && <p className="mt-1 text-xs text-slate-500">{taxPaidTill.hint}</p>}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-800">Solid waste user charge</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Charge type</label>
            <select
              value={form.solidWasteChargeType}
              onChange={(e) => updateField("solidWasteChargeType", e.target.value)}
              className={inputClass}
            >
              <option value="">-</option>
              {solidWasteChargeTypes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <UserChargePaidTill value={form.solidWastePaidTillYear} onChange={(v) => updateField("solidWastePaidTillYear", v)} />
          <label className="flex items-start gap-2 text-sm text-slate-700 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.isBwg}
              onChange={(e) => updateField("isBwg", e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300"
            />
            <span>
              Registered as a Bulk Waste Generator (BWG) on the SPCB website
              <span className="block text-xs text-slate-400">
                The owner manages their own waste, so no solid waste user charge is added to the amount payable.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.isSlum}
              onChange={(e) => updateField("isSlum", e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300"
            />
            <span>
              Holding is in a slum area
              <span className="block text-xs text-slate-400">
                The 100% tax relief for holdings below 250 sq ft is given only to slum-area holdings. Leave unchecked for all others.
              </span>
            </span>
          </label>
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-800">Floors</h3>
          <button
            type="button"
            onClick={addFloor}
            className="inline-flex items-center gap-1 text-xs font-semibold text-nnm-blue hover:underline"
          >
            <Plus className="h-3.5 w-3.5" />
            Add floor
          </button>
        </div>
        <div className="space-y-3">
          {form.floors.map((floor, i) => (
            <FloorRow
              key={floor.key}
              floor={floor}
              usageTypes={usageTypes}
              onChange={(next) => updateFloor(i, next)}
              onRemove={() => removeFloor(i)}
              removable={form.floors.length > 1}
            />
          ))}
        </div>
      </div>
      {originalFloors && (
        <FloorChangeBox
          original={originalFloors}
          current={form.floors}
          onFloorsChange={(rows) => onChange({ ...form, floors: rows })}
          creationYear={form.holdingCreationYear}
          value={form.floorChange ?? blankFloorChange()}
          onChange={(v) => onChange({ ...form, floorChange: v })}
          photo={premisesPhoto}
          onPhoto={onPremisesPhoto}
          photoNote="The holding photo taken with this report is the photo of the premises."
        />
      )}
    </div>
  );
}
