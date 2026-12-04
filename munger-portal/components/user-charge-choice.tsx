"use client";

/**
 * "Include the solid waste user charge" - ticked by default. Paying the user charge is optional: unticked, it is left
 * out of this payment and stays due as arrears (all unpaid years are charged the next time the user charge is paid).
 */
export function UserChargeChoice({
  amount,
  include,
  onChange,
  hindi = false,
}: {
  amount: number;
  include: boolean;
  onChange: (include: boolean) => void;
  hindi?: boolean;
}) {
  if (!(amount > 0)) return null;
  return (
    <label className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={include} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <b>Include the solid waste user charge</b> (₹{amount.toLocaleString("en-IN")}) - optional
        {hindi && <span className="block">ठोस अपशिष्ट उपयोगकर्ता शुल्क शामिल करें (वैकल्पिक)</span>}
        <span className="block text-xs text-slate-500">
          {include
            ? "Untick to pay without it now."
            : "Not paid now - it stays due as arrears and all unpaid years are charged the next time the user charge is paid."}
        </span>
      </span>
    </label>
  );
}
