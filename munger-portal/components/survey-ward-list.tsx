"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Printer, X } from "lucide-react";

/** The columns left blank on the printed list, for the surveyor to fill in at the house. */
export const SURVEY_BLANK_COLUMNS = ["Present owner & mobile", "Floors & built-up area (sq ft)", "Construction / usage", "Remarks"];

export interface SurveyWardList {
  title: string;
  /** e.g. "Ward 12 · 148 holdings" */
  subtitle: string;
  columns: string[];
  rows: string[][];
  /** File name (without extension) for the Excel download. */
  fileName: string;
}

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Excel (CSV) download of the list, with the blank field columns. */
export function downloadSurveyListCsv(list: SurveyWardList) {
  const header = ["S.No", ...list.columns, ...SURVEY_BLANK_COLUMNS];
  const lines = [header, ...list.rows.map((r, i) => [String(i + 1), ...r, ...SURVEY_BLANK_COLUMNS.map(() => "")])].map((r) =>
    r.map(csvCell).join(","),
  );
  // BOM so Excel opens Hindi names correctly.
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${list.fileName}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * The ward's survey list to print and carry into the field (A4 landscape, header repeated on every page): the holdings
 * in order, with blank columns to note the details at each house and enter them later in one go.
 */
export function SurveyWardListPrint({ list, onClose }: { list: SurveyWardList; onClose: () => void }) {
  const [printedOn] = useState(() => new Date().toLocaleDateString("en-IN"));
  useEffect(() => {
    document.body.classList.add("printing-survey-list");
    return () => document.body.classList.remove("printing-survey-list");
  }, []);

  return createPortal(
    <div className="survey-list-root fixed inset-0 z-50 overflow-auto bg-slate-700/80 p-4 print:static print:overflow-visible print:bg-white print:p-0">
      <div className="no-print mx-auto mb-3 flex max-w-[297mm] flex-wrap items-center justify-between gap-2 rounded-md bg-white px-4 py-2">
        <p className="text-sm text-slate-600">
          {list.title} - {list.subtitle}. Prints on A4 landscape.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-sm font-semibold text-white"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
          <button
            type="button"
            onClick={() => downloadSurveyListCsv(list)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700"
          >
            <Download className="h-4 w-4" /> Excel
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700"
          >
            <X className="h-4 w-4" /> Close
          </button>
        </div>
      </div>
      <div className="survey-list-sheet mx-auto max-w-[297mm] bg-white p-6 text-black print:max-w-none print:p-0">
        <div className="mb-2 flex items-end justify-between border-b-2 border-black pb-1">
          <div>
            <p className="text-base font-bold">नगर निगम, मुंगेर / Munger Municipal Corporation</p>
            <p className="text-sm font-semibold">
              {list.title} - {list.subtitle}
            </p>
          </div>
          <p className="text-right text-[10px]">
            Printed {printedOn}
            <br />
            Surveyor: ____________________ Date of survey: ____________
          </p>
        </div>
        <table className="w-full border-collapse text-[9.5px] leading-tight">
          <thead>
            <tr>
              {["S.No", ...list.columns].map((c) => (
                <th key={c} className="border border-black bg-slate-100 px-1 py-1 text-left font-semibold">
                  {c}
                </th>
              ))}
              {SURVEY_BLANK_COLUMNS.map((c) => (
                <th key={c} className="w-[16%] border border-black bg-slate-100 px-1 py-1 text-left font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.rows.map((r, i) => (
              <tr key={i} className="break-inside-avoid">
                <td className="border border-black px-1 py-2 align-top">{i + 1}</td>
                {r.map((v, j) => (
                  <td key={j} className="border border-black px-1 py-2 align-top">
                    {v}
                  </td>
                ))}
                {SURVEY_BLANK_COLUMNS.map((c) => (
                  <td key={c} className="border border-black px-1 py-2" />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>,
    document.body,
  );
}
