import { pool } from "../config/db";
import { propertyRepository } from "../repositories/property.repository";
import { withEffectivePaidTill } from "./paidYearGuard.service";
import { demandNoticeRepository } from "../repositories/demandNotice.repository";
import { cancellationRequestRepository } from "../repositories/cancellationRequest.repository";
import { calculateTax } from "./taxCalculation.service";
import {
  annualSolidWasteCharge,
  calculateRebateOrLateFee,
  calculateSolidWasteCharge,
  OPTIONAL_USER_CHARGE_ABOVE,
  solidWastePendingPeriod,
  userChargeOptional,
} from "./charges.service";
import { summarizeArrears, computePartPaymentOptions, pendingArrearsPeriod, assertNoMissingTaxYears, type PartPaymentOption } from "./arrears.service";
import { parseYearStartOrNull } from "../utils/assessmentYear";
import { num } from "../utils/num";
import { ApiError } from "../utils/ApiError";
import { assertNotDisputed } from "./propertyDispute.service";
import { assertNoResurveyPending } from "./propertyResurvey.service";
import { assertNoNoticeOnHold, assertNoOnlinePaymentInFlight } from "./noticeHold.service";
import { buildVerificationUrl } from "../utils/verificationSignature";
import type { DemandNoticeResult, DemandNoticeReprintResult, DemandNoticeTotals } from "../types/demandNotice.types";
import type { FrozenFloorBreakdown, TaxCalculationResult } from "../types/property.types";

/**
 * Day/month/year of an instant in India, whatever the server's own timezone - a notice generated just after midnight
 * IST (the monthly refresh runs at 00:10) must carry the Indian date, which on a UTC server is still the previous day.
 */
function istDmy(date: Date): { dd: string; mm: string; yyyy: number } {
  const d = new Date(date.getTime() + 5.5 * 3600 * 1000);
  return { dd: String(d.getUTCDate()).padStart(2, "0"), mm: String(d.getUTCMonth() + 1).padStart(2, "0"), yyyy: d.getUTCFullYear() };
}

function istDateStr(date: Date): string {
  const { dd, mm, yyyy } = istDmy(date);
  return `${dd}-${mm}-${yyyy}`;
}

function formatDocNumber(n: string | number, type: "Payment" | "Demand", date: Date): string {
  const { dd, mm, yyyy } = istDmy(date);
  return `${n}/${type}/${dd}/${mm}/${yyyy}`;
}

/** 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4 -> "4th", 11/12/13 -> "11th"/"12th"/"13th" (the usual exceptions). */
function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Port of generateDemandNotice() / writeDemandNoticeRow_() / computeTotals_()
 * from Code.gs. Same "computed fresh, never trusted from stored columns"
 * principle as search/payment.
 *
 * Penalty and Outstanding Demand are auto-derived from pending years in
 * tax_history_stages (see arrears.service.ts) — NOT manually entered, and
 * NOT part of the current year's own figures. "Outstanding Demand" is the
 * base arrears tax owed; "Penalty" is the late fee accrued on those
 * arrears, computed year-by-year against each year's own fine schedule.
 * `totalFineAmount` below is a DIFFERENT, narrower thing — only the
 * current assessment year's own late fee (if this notice is generated
 * after its due date) — kept separate from the arrears' penalty so the
 * two fine sources stay distinguishable on the notice.
 */
/** What a part payment would cost for each possible number of years (1..all pending arrear years), as of today. */
export async function getPartPaymentOptions(holdingNo: string): Promise<{ paidTillYear: string | null; options: PartPaymentOption[] }> {
  const property = await propertyRepository.findByHoldingNo(holdingNo);
  if (!property) throw ApiError.notFound(`Property not found for Holding No: ${holdingNo}`);
  assertNotDisputed(property);
  assertNoResurveyPending(property);
  const stages = await propertyRepository.findTaxHistoryByHoldingNo(holdingNo);
  return { paidTillYear: property.tax_paid_till_year, options: computePartPaymentOptions(property, stages) };
}

/**
 * `partYears` (optional) makes this a PART-PAYMENT notice: only the first N unpaid years after
 * tax_paid_till_year, with their tax and late fee as of today. Current-year tax and other charges
 * (solid waste, water, ...) are left for the next full notice; paying it advances tax_paid_till_year
 * to the last year covered.
 */
export async function generateDemandNotice(
  holdingNo: string,
  generatedBy: string,
  partYears?: number,
  /** Formatted receipt no. of the part payment this notice follows - makes it the balance notice for the remaining years. */
  followsPartPaymentReceipt?: string,
  /** The solid waste user charge is optional: when the owner does not pay it now, it is left out of this notice and
   *  stays due (its paid-till year does not move), to be charged in full whenever the user charge is next paid. */
  options?: { withoutSolidWaste?: boolean; keepReminderCount?: boolean },
): Promise<DemandNoticeResult> {
  const stored = await propertyRepository.findByHoldingNo(holdingNo);
  if (!stored) {
    throw ApiError.notFound(`Property not found for Holding No: ${holdingNo}`);
  }
  // Billed from the last year actually paid - even if tax_paid_till_year was left behind by a settled payment.
  const property = await withEffectivePaidTill(stored);
  assertNotDisputed(property);
  assertNoResurveyPending(property);
  // A cheque/DD payment awaiting reconciliation freezes the holding - except for the balance notice raised right after a
  // part payment (that one is cancelled automatically if the cheque bounces).
  if (!followsPartPaymentReceipt) {
    await assertNoNoticeOnHold(holdingNo);
    await assertNoOnlinePaymentInFlight(holdingNo);
  }
  const floors = await propertyRepository.findFloorsByHoldingNo(holdingNo);
  const stages = await propertyRepository.findTaxHistoryByHoldingNo(holdingNo);
  // Never bill short: every pending year must have an assessment on file (pre-2011 years need the register ARV).
  assertNoMissingTaxYears(property, stages);

  const calc = calculateTax(property, floors);
  const owedSolidWaste = calculateSolidWasteCharge(property);
  const solidWastePeriod = solidWastePendingPeriod(property);
  const leaveOutSolidWaste = !!options?.withoutSolidWaste && owedSolidWaste > 0;
  if (leaveOutSolidWaste && !userChargeOptional(property)) {
    throw ApiError.badRequest(
      `The solid waste user charge of this holding is ₹${annualSolidWasteCharge(property).toLocaleString("en-IN")} a year - it can be left out only where it is above ₹${OPTIONAL_USER_CHARGE_ABOVE.toLocaleString("en-IN")} a year, so it must be paid with the holding tax.`,
    );
  }
  const solidWasteCharge = leaveOutSolidWaste ? 0 : owedSolidWaste;
  const arrears = summarizeArrears(property, stages);

  let part: PartPaymentOption | null = null;
  if (partYears !== undefined) {
    const options = computePartPaymentOptions(property, stages);
    if (options.length === 0) {
      throw ApiError.badRequest(
        `Part payment is not available for Holding No ${holdingNo}: there are no pending earlier years, or its tax-paid-till year is not recorded.`,
      );
    }
    part = options.find((o) => o.years === partYears) ?? null;
    if (!part) throw ApiError.badRequest(`Choose between 1 and ${options.length} year(s) for part payment of Holding No ${holdingNo}.`);
  }

  const currentYearStartNum = parseYearStartOrNull(property.assessment_year);
  const netCurrentBeforeTiming = num(calc.currentTax) - num(calc.rebate);
  const now = new Date();
  const timing =
    currentYearStartNum !== null
      ? calculateRebateOrLateFee(netCurrentBeforeTiming, currentYearStartNum, now)
      : { rebate: 0, lateFee: 0, net: netCurrentBeforeTiming };

  // Nothing to demand: the current cycle is already paid (tax_paid_till_year
  // has reached the assessment year) and no earlier year is pending. A notice
  // here would be an unsettled demand for money already collected - i.e. the
  // taxpayer would be asked to pay twice.
  const paidTillNum = parseYearStartOrNull(property.tax_paid_till_year);
  const currentCyclePaid = currentYearStartNum !== null && paidTillNum !== null && paidTillNum >= currentYearStartNum;
  // Holding tax all paid but the solid waste user charge still due (the owner left it out earlier): a notice for the
  // user charge alone.
  const solidWasteOnly = !part && currentCyclePaid && arrears.totalPending + arrears.penalty <= 0 && solidWasteCharge > 0;
  if (!part && !solidWasteOnly && currentCyclePaid && arrears.totalPending + arrears.penalty <= 0) {
    throw ApiError.badRequest(
      `No pending demand. All dues of Holding No ${holdingNo} are cleared till ${property.tax_paid_till_year}. A demand notice cannot be generated.`,
    );
  }

  const currentTotal = part || solidWasteOnly ? 0 : timing.net;
  const yearWiseArrears = part ? part.taxAmount : arrears.totalPending;
  const arrearsPenalty = part ? part.penaltyAmount : arrears.penalty;
  const totalFineAmount = part || solidWasteOnly ? 0 : timing.lateFee; // current year's OWN late fee only — arrears' penalty is separate, see header note
  const otherCharges = part
    ? 0
    : solidWasteCharge +
    num(property.penal_charge) +
    num(property.water_charge) +
    num(property.boring_charge) +
    num(property.form_fee) +
    num(property.misc_cost);
  // Rounded up to the next whole rupee - the Nigam collects in whole
  // rupees, not paise, and rounding up (rather than to nearest) means
  // this can never under-collect by a fraction. Only the final total
  // is rounded; the itemized breakdown below keeps full precision for
  // transparency about how that total was reached.
  const grandTotal = part ? part.total : Math.ceil(currentTotal + yearWiseArrears + arrearsPenalty + otherCharges - num(property.misc_rebate));

  // Same reverse-solved-area fallback notice-view.tsx/receipt-view.tsx
  // use for display - frozen here so a reprint shows the identical
  // collapsed-vs-per-floor choice the original document made, not
  // whatever the live property's area looks like later.
  const floorBreakdown: FrozenFloorBreakdown = {
    collapsed: Number(calc.vacant.groundFloorBuiltArea) > Number(property.area_sqft),
    groundFloorBuiltArea: calc.vacant.groundFloorBuiltArea,
    rows: calc.breakdown,
  };

  const demandNoNum = await demandNoticeRepository.getNextDemandNo();
  const demandNo = String(demandNoNum);
  const dateStr = istDateStr(now);
  const formattedDemandNo = formatDocNumber(demandNo, "Demand", now);

  // Any notice(s) for this holding still unsettled (and not already
  // superseded by an even newer one) are what this new notice is
  // reminding about. Normally there's at most one, since generating a
  // reminder immediately supersedes whatever it's reminding about —
  // but this doesn't assume that; it picks up everything currently
  // outstanding, however that came about.
  const previousUnsettled = await demandNoticeRepository.findUnsettledForHolding(holdingNo);
  // keepReminderCount: the same demand re-issued (e.g. without the user charge, at the owner's choice online) - not a reminder.
  // Reminders count only notices actually served (signed receiving copy uploaded): since the dues were last cleared, the
  // next notice is one reminder after the latest-numbered notice that was served; notices never distributed do not
  // count. So until a receiving copy is uploaded the next notice stays the 1st Reminder (Dec 2026: many earlier notices
  // were never distributed).
  const lastServedReminder =
    part || previousUnsettled.length === 0
      ? null
      : (
          await pool.query<{ n: number | null }>(
            `SELECT max(d.reminder_number)::int AS n
               FROM demand_notices d
               JOIN demand_notice_receiving_copies rc ON rc.demand_no = d.demand_no
              WHERE d.holding_no = $1 AND d.settled = FALSE AND d.cancelled = FALSE
                AND d.notice_date > COALESCE((SELECT max(notice_date) FROM demand_notices WHERE holding_no = $1 AND settled = TRUE), '-infinity')`,
            [holdingNo],
          )
        ).rows[0]?.n ?? null;
  const lastReminder = Math.max(0, ...previousUnsettled.map((n) => n.reminder_number));
  const reminderNumber =
    part || previousUnsettled.length === 0 ? 0 : options?.keepReminderCount ? lastReminder : lastServedReminder === null ? 1 : lastServedReminder + 1;
  const previousUnsettledDemandNos = previousUnsettled.length > 0 ? previousUnsettled.map((n) => n.demand_no).join(", ") : null;
  const reminderLabel = reminderNumber > 0 ? `${ordinal(reminderNumber)} Reminder` : null;
  const previousUnsettledDemandNosFormatted = previousUnsettled.map((n) => formatDocNumber(n.demand_no, "Demand", n.notice_date));

  // The stored solid_waste_charge column is a per-year figure (and may be stale); the notice must print the
  // amount actually demanded, the same one included in the "Solid Waste + Other Charges" subtotal.
  const noticeProperty = { ...property, solid_waste_charge: (part ? 0 : solidWasteCharge).toFixed(2) };

  const arrearsPeriod = part ? { fromYear: part.fromYear, toYear: part.toYear, years: part.years } : pendingArrearsPeriod(property, stages);

  const totals: DemandNoticeTotals = {
    currentTaxBase: part || solidWasteOnly ? "0.00" : netCurrentBeforeTiming.toFixed(2),
    // Plinth-area/rain-water rebate - already subtracted into
    // currentTaxBase above; surfaced separately too so the print
    // template can show it as its own line (see migration 089).
    currentTaxAreaRebate: part || solidWasteOnly ? "0.00" : calc.rebate,
    currentTaxAreaRebateReason: part || solidWasteOnly ? "" : calc.rebateReason,
    currentTaxRebate: part || solidWasteOnly ? "0.00" : timing.rebate.toFixed(2),
    penalty: arrearsPenalty.toFixed(2),
    outstandingDemand: yearWiseArrears.toFixed(2),
    yearWiseArrears: yearWiseArrears.toFixed(2),
    arrearsBaseTax: yearWiseArrears.toFixed(2),
    totalFineAmount: totalFineAmount.toFixed(2),
    otherCharges: otherCharges.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
    ...(part ? { partPayment: { years: part.years, fromYear: part.fromYear, toYear: part.toYear } } : {}),
    // The period of arrears being cleared and the current year (and whether it is cleared by THIS notice).
    ...(arrearsPeriod ? { arrearsPeriod } : {}),
    // The user charge is printed ONCE, as the total for the whole unpaid period (annual x years), with that period shown.
    ...(!part && solidWastePeriod && !leaveOutSolidWaste ? { solidWaste: { annual: annualSolidWasteCharge(property).toFixed(2), ...solidWastePeriod } } : {}),
    ...(!part && leaveOutSolidWaste && solidWastePeriod
      ? { solidWasteNotIncluded: { amount: owedSolidWaste.toFixed(2), annual: annualSolidWasteCharge(property).toFixed(2), ...solidWastePeriod } }
      : {}),
    ...(property.assessment_year ? { currentYear: { year: property.assessment_year, included: !part && !solidWasteOnly } } : {}),
    ...(solidWasteOnly ? { solidWasteOnly: true } : {}),
    ...(followsPartPaymentReceipt ? { balanceAfterPartPaymentReceipt: followsPartPaymentReceipt } : {}),
  };

  // The whole period this notice demands: holding tax arrears (or the part-payment years), the current year when it is
  // included, and the unpaid solid waste user charge years. Stored as YYYY-YYYY.
  // (The user charge period is labelled "2024-25", the tax periods "2024-2025" - only the start year is used.)
  const startOf = (label: string | null | undefined) => (label && /^\d{4}-\d{2,4}$/.test(label) ? Number(label.slice(0, 4)) : null);
  const periodStarts = [
    startOf(arrearsPeriod?.fromYear),
    startOf(arrearsPeriod?.toYear),
    !part && currentYearStartNum !== null && !currentCyclePaid ? currentYearStartNum : null,
    !part && !leaveOutSolidWaste ? startOf(solidWastePeriod?.fromYear) : null,
    !part && !leaveOutSolidWaste ? startOf(solidWastePeriod?.toYear) : null,
  ].filter((y): y is number => y !== null);
  const fyLabel = (y: number) => `${y}-${y + 1}`;
  const demandFromYear = periodStarts.length ? fyLabel(Math.min(...periodStarts)) : property.assessment_year;
  const demandUptoYear = part ? part.toYear : periodStarts.length ? fyLabel(Math.max(...periodStarts)) : property.assessment_year;

  await demandNoticeRepository.insertDemandNotice({
    demandFromYear,
    demandUptoYear,
    demandNo,
    holdingNo,
    generatedBy,
    arv: num(calc.arvBuilt),
    vacantArv: num(calc.vacant.arv),
    currentYearTaxNet: currentTotal,
    previousYearsTaxBase: yearWiseArrears,
    totalFineAmount: totalFineAmount + arrearsPenalty,
    otherCharges,
    totalAmountDemanded: grandTotal,
    assessmentYear: property.assessment_year,
    reminderNumber,
    previousUnsettledDemandNos,
    floorBreakdown,
    areaRebate: part || solidWasteOnly ? 0 : num(calc.rebate),
    areaRebateReason: part || solidWasteOnly ? "" : calc.rebateReason,
    partPayment: !!part,
    paidThroughYear: part ? part.toYear : null,
    // Frozen full renderable payload (migration 092) - the exact same
    // property/taxCalc/totals/previousUnsettledDemandNosFormatted this
    // function returns below, serialized verbatim, so a reprint can
    // replay it straight back into notice-view.tsx later with nothing
    // re-derived - see getDemandNoticeForReprint.
    snapshot: {
      property: noticeProperty as unknown as Record<string, unknown>,
      taxCalc: calc,
      totals,
      previousUnsettledDemandNos: previousUnsettledDemandNosFormatted,
    },
  });

  if (previousUnsettled.length > 0) {
    await demandNoticeRepository.markSuperseded(previousUnsettled.map((n) => n.demand_no));
  }

  return {
    demandNo,
    formattedDemandNo,
    date: dateStr,
    generatedBy,
    reminderNumber,
    reminderLabel,
    previousUnsettledDemandNos: previousUnsettledDemandNosFormatted,
    verificationUrl: buildVerificationUrl("demand-notice", demandNo),
    property: noticeProperty as unknown as Record<string, unknown>,
    floors,
    taxCalc: calc,
    totals,
  };
}

/**
 * A historical reprint. Two paths, depending on whether this notice
 * was generated after migration 092 added the full snapshot column:
 *
 * - Snapshot present (generated from now on): the exact property,
 *   taxCalc and totals the original notice was rendered from,
 *   serialized verbatim at generation time - nothing recomputed or
 *   re-derived, so notice-view.tsx renders a reprint that is
 *   word-for-word, line-for-line identical to the document as issued.
 *
 * - Snapshot absent (generated before migration 092 existed): the
 *   full payload was never captured, only the aggregate totals frozen
 *   in this row's own columns (migrations 024/086/089). Best-effort
 *   reconstruction - property/floor detail pulled LIVE (may have
 *   changed since the notice was issued), with the frozen
 *   floor_breakdown (if present) substituted in so the per-floor
 *   table matches what was actually issued as closely as what was
 *   kept allows. The amount figures themselves are still exactly what
 *   was frozen at generation time, never recalculated - only their
 *   breakdown into individual line items (penalty vs. fine, rebate
 *   timing) couldn't be preserved since older rows never stored that
 *   split, so those lines collapse to zero here the same way the
 *   previous reprint template did.
 */
export async function getDemandNoticeForReprint(demandNo: string): Promise<DemandNoticeReprintResult> {
  const notice = await demandNoticeRepository.findByDemandNo(demandNo);
  if (!notice) throw ApiError.notFound(`Demand notice ${demandNo} not found.`);

  const dateStr = istDateStr(notice.notice_date);
  const shared = {
    demandNo: notice.demand_no,
    formattedDemandNo: formatDocNumber(notice.demand_no, "Demand", notice.notice_date),
    date: dateStr,
    generatedBy: notice.generated_by,
    verificationUrl: buildVerificationUrl("demand-notice", notice.demand_no),
    reminderNumber: notice.reminder_number,
    reminderLabel: notice.reminder_number > 0 ? `${ordinal(notice.reminder_number)} Reminder` : null,
    floors: [] as unknown[],
    settled: notice.settled,
    settledReceiptNo: notice.settled_receipt_no,
    superseded: notice.superseded,
    cancelled: notice.cancelled,
    cancelledReason: notice.cancelled_reason,
  };

  if (notice.snapshot) {
    return {
      ...shared,
      previousUnsettledDemandNos: notice.snapshot.previousUnsettledDemandNos,
      property: notice.snapshot.property,
      taxCalc: notice.snapshot.taxCalc,
      totals: notice.snapshot.totals,
    };
  }

  const property = await propertyRepository.findByHoldingNo(notice.holding_no);
  if (!property) throw ApiError.notFound(`Property not found for Holding No: ${notice.holding_no}`);
  const floors = await propertyRepository.findFloorsByHoldingNo(notice.holding_no);
  const liveCalc = calculateTax(property, floors);
  const taxCalc: TaxCalculationResult = notice.floor_breakdown
    ? {
        ...liveCalc,
        breakdown: notice.floor_breakdown.rows,
        vacant: { ...liveCalc.vacant, groundFloorBuiltArea: notice.floor_breakdown.groundFloorBuiltArea },
      }
    : liveCalc;

  // The stored list is a plain comma-joined string of raw (unformatted)
  // demand numbers (see previousUnsettledDemandNos in
  // insertDemandNotice above) - look each one up for its own notice
  // date so it can be formatted the same way the original would have
  // shown it. A number that no longer resolves (very old/cleaned-up
  // data) falls back to showing the raw number rather than dropping it.
  let previousUnsettledDemandNos: string[] = [];
  if (notice.previous_unsettled_demand_nos) {
    const rawNos = notice.previous_unsettled_demand_nos
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const lookups = await Promise.all(rawNos.map((n) => demandNoticeRepository.findByDemandNo(n)));
    previousUnsettledDemandNos = lookups.map((found, i) => (found ? formatDocNumber(found.demand_no, "Demand", found.notice_date) : (rawNos[i] ?? "")));
  }

  return {
    ...shared,
    previousUnsettledDemandNos,
    property: property as unknown as Record<string, unknown>,
    taxCalc,
    totals: {
      currentTaxBase: notice.current_year_tax_net,
      currentTaxAreaRebate: notice.area_rebate ?? "0.00",
      currentTaxAreaRebateReason: notice.area_rebate_reason ?? "",
      // Older rows never stored the rebate/penalty split separately from
      // the aggregate total_fine_amount - best-effort shows nothing for
      // these two rather than a guess that could be wrong.
      currentTaxRebate: "0.00",
      penalty: "0.00",
      outstandingDemand: notice.previous_years_tax_base,
      yearWiseArrears: notice.previous_years_tax_base,
      arrearsBaseTax: notice.previous_years_tax_base,
      totalFineAmount: notice.total_fine_amount,
      otherCharges: notice.other_charges,
      grandTotal: notice.total_amount_demanded,
    },
  };
}

export interface DemandNoticeHistoryEntry {
  demandNo: string;
  formattedDemandNo: string;
  date: string;
  totalAmountDemanded: string;
  settled: boolean;
  assessmentYear: string | null;
  reminderNumber: number;
  reminderLabel: string | null;
  superseded: boolean;
  cancelled: boolean;
  /** Raised for a year already paid - cancelled automatically. */
  wronglyGenerated: boolean;
  /** A cancellation request for this notice is awaiting approval. */
  cancellationPending: boolean;
}

/** Every demand notice ever issued for a holding, most recent first — the read-only document history list, not the payment picker. */
export async function listDemandNoticeHistory(holdingNo: string): Promise<DemandNoticeHistoryEntry[]> {
  const notices = await demandNoticeRepository.findAllForHolding(holdingNo);
  const pending = await cancellationRequestRepository.listPendingTargetsForHolding(holdingNo);
  const pendingNotices = new Set(pending.filter((p) => p.request_type === "demand_notice").map((p) => p.target_id));
  return notices.map((n) => ({
    cancelled: n.cancelled,
    wronglyGenerated: !!n.wrongly_generated,
    cancellationPending: !n.cancelled && pendingNotices.has(n.demand_no),
    demandNo: n.demand_no,
    formattedDemandNo: formatDocNumber(n.demand_no, "Demand", n.notice_date),
    date: istDateStr(n.notice_date),
    totalAmountDemanded: n.total_amount_demanded,
    settled: n.settled,
    assessmentYear: n.assessment_year,
    reminderNumber: n.reminder_number,
    reminderLabel: n.reminder_number > 0 ? `${ordinal(n.reminder_number)} Reminder` : null,
    superseded: n.superseded,
  }));
}

export interface BulkGenerateResult {
  processed: number;
  errors: { holdingNo: string; message: string }[];
  generated: { holdingNo: string; formattedDemandNo: string; grandTotal: string; reminderLabel: string | null }[];
}

/**
 * Port of bulkGenerateMissingDemandNotices() from Code.gs, extended: besides holdings that never had a notice, it also
 * raises a fresh notice for any holding with dues whose live notice was not generated in the current month (the late fee
 * grows each month, so last month's amount is stale). See findHoldingNosNeedingDemandNotice. Unlike the
 * source (which self-limits to ~5 minutes to stay under Apps Script's
 * 6-minute execution cap and expects to be re-run for a large backlog),
 * this runs straight through in one call — Node/Postgres has no
 * equivalent hard limit. For a genuinely large backlog (many thousands
 * of holdings) this could still take a while inside one HTTP request; if
 * that becomes a real problem, the natural fix is moving this to a
 * background job instead of a synchronous endpoint — not done here since
 * it wasn't needed yet.
 *
 * Deliberately does NOT build a printable notice for each one (same
 * rationale as the source) — just logs the demand_notices row. A
 * printable copy for any specific holding is still available afterward
 * via the normal single-holding "Generate Demand Notice" action, using
 * the same demand number already assigned here.
 */
export async function bulkGenerateMissingDemandNotices(generatedBy: string): Promise<BulkGenerateResult> {
  const holdingNos = await demandNoticeRepository.findHoldingNosNeedingDemandNotice();

  const result: BulkGenerateResult = { processed: 0, errors: [], generated: [] };

  for (const holdingNo of holdingNos) {
    try {
      const notice = await generateDemandNotice(holdingNo, generatedBy);
      result.generated.push({ holdingNo, formattedDemandNo: notice.formattedDemandNo, grandTotal: notice.totals.grandTotal, reminderLabel: notice.reminderLabel });
      result.processed++;
    } catch (err) {
      result.errors.push({ holdingNo, message: err instanceof Error ? err.message : String(err) });
    }
  }

  return result;
}

export interface UnsettledDemandNotice {
  demandNo: string;
  formattedDemandNo: string;
  noticeDate: string;
  assessmentYear: string | null;
  totalAmountDemanded: string;
  partPayment: boolean;
  paidThroughYear: string | null;
  /** The solid waste user charge included in this notice (0 when none / left out). */
  solidWasteCharge: string;
  /** Whether the user charge may be left out (only where it is above ₹1,000 a year). */
  userChargeOptional: boolean;
}

/** For the payment counter's demand-notice picker — every notice for this holding not yet paid against. */
export async function listUnsettledDemandNotices(holdingNo: string): Promise<UnsettledDemandNotice[]> {
  const rows = await demandNoticeRepository.findUnsettledForHolding(holdingNo);
  return rows.map((r) => ({
    demandNo: r.demand_no,
    formattedDemandNo: formatDocNumber(r.demand_no, "Demand", r.notice_date),
    noticeDate: istDateStr(r.notice_date),
    assessmentYear: r.assessment_year,
    totalAmountDemanded: r.total_amount_demanded,
    partPayment: r.part_payment,
    paidThroughYear: r.paid_through_year,
    solidWasteCharge: String((r.snapshot?.property as Record<string, unknown> | undefined)?.solid_waste_charge ?? "0"),
    userChargeOptional:
      Number((r.snapshot?.totals as { solidWaste?: { annual?: string } } | undefined)?.solidWaste?.annual ?? 0) > OPTIONAL_USER_CHARGE_ABOVE,
  }));
}

/**
 * Paying the solid waste user charge is optional where it is above ₹1,000 a year: the same demand re-issued without it (not counted as a reminder),
 * for the owner to pay now. The user charge stays due - its paid-till year does not move - until it is paid.
 */
export async function reissueWithoutUserCharge(holdingNo: string, demandNo: string, by: string): Promise<DemandNoticeResult> {
  const notice = await demandNoticeRepository.findByDemandNo(demandNo);
  if (!notice || notice.holding_no !== holdingNo) throw ApiError.notFound(`Demand notice ${demandNo} not found for this holding.`);
  if (notice.settled || notice.cancelled || notice.superseded) throw ApiError.badRequest(`Demand notice ${demandNo} is no longer open.`);
  const printedSw = Number((notice.snapshot?.property as Record<string, unknown> | undefined)?.solid_waste_charge ?? 0);
  if (!(printedSw > 0) || notice.part_payment) throw ApiError.badRequest(`Demand notice ${demandNo} does not include the solid waste user charge.`);
  return generateDemandNotice(holdingNo, by, undefined, undefined, { withoutSolidWaste: true, keepReminderCount: true });
}