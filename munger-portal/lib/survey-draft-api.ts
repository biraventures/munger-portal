"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getAdminToken } from "./admin-auth";

// Surveys saved as they go: whatever the surveyor enters - photos and GPS on the spot, measurements later in the
// office - is saved to the server at once and picked up again from any device with the same login. When complete, the
// survey is forwarded through the usual submission.

const API_BASE_URL = process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";

export type SurveyDraftKind = "discrepancy" | "resurvey";
export type SurveyPhotoSlot = "site" | "receipt" | "aadhaar" | "owner" | "premises";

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

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/admin/survey-drafts${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAdminToken() ?? ""}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not save the survey.");
  return data as T;
}

export const listSurveyDrafts = async (kind: SurveyDraftKind) => (await call<{ drafts: SurveyDraft[] }>("GET", `?kind=${kind}`)).drafts;
export const discardSurveyDraft = (id: number) => call("DELETE", `/${id}`);

function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * One survey of one holding, saved as it goes. `start` picks up the officer's saved survey of the holding (or starts
 * one); `saveForm` saves the details shortly after each change; `savePhoto` saves a photo the moment it is taken.
 */
export function useSurveyDraft(kind: SurveyDraftKind) {
  const [draft, setDraft] = useState<SurveyDraft | null>(null);
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ formData: Record<string, unknown>; gps?: { lat: number; lng: number } | null } | null>(null);
  const draftRef = useRef<SurveyDraft | null>(null);
  draftRef.current = draft;

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const d = draftRef.current;
    const job = pending.current;
    if (!d || !job) return;
    pending.current = null;
    setState("saving");
    try {
      const r = await call<{ updatedAt: string }>("PUT", `/${d.id}`, job);
      setSavedAt(r.updatedAt);
      setState("saved");
      setError(null);
    } catch (e) {
      pending.current = pending.current ?? job; // try again with the next change / flush
      setState("error");
      setError(e instanceof Error ? e.message : "Could not save.");
    }
  }, []);

  // Anything not yet saved goes before the page is left.
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      void flush();
    };
  }, [flush]);

  const start = useCallback(
    async (holdingNo: string) => {
      const d = (await call<{ draft: SurveyDraft }>("POST", "", { kind, holdingNo })).draft;
      setDraft(d);
      setSavedAt(Object.keys(d.formData).length ? d.updatedAt : null);
      setState("idle");
      setError(null);
      return d;
    },
    [kind],
  );

  const saveForm = useCallback(
    (formData: Record<string, unknown>, gps?: { lat: number; lng: number } | null) => {
      pending.current = { formData, gps: gps ?? pending.current?.gps ?? null };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), gps ? 0 : 1200);
    },
    [flush],
  );

  const savePhoto = useCallback(async (slot: SurveyPhotoSlot, file: File | null, gps?: { lat: number | null; lng: number | null }) => {
    const d = draftRef.current;
    if (!d) return;
    setState("saving");
    try {
      if (file) {
        await call("PUT", `/${d.id}/photos/${slot}`, {
          base64: await toBase64(file),
          mime: file.type || "image/jpeg",
          fileName: file.name,
          gpsLat: gps?.lat ?? null,
          gpsLng: gps?.lng ?? null,
        });
      } else {
        await call("DELETE", `/${d.id}/photos/${slot}`);
      }
      setSavedAt(new Date().toISOString());
      setState("saved");
      setError(null);
    } catch (e) {
      setState("error");
      setError(e instanceof Error ? e.message : "Could not save the photo.");
    }
  }, []);

  /** A saved photo, as a file for the form. */
  const loadPhoto = useCallback(async (d: SurveyDraft, slot: SurveyPhotoSlot): Promise<File | null> => {
    const meta = d.photos.find((p) => p.slot === slot);
    if (!meta) return null;
    const res = await fetch(`${API_BASE_URL}/admin/survey-drafts/${d.id}/photos/${slot}`, {
      headers: { Authorization: `Bearer ${getAdminToken() ?? ""}` },
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return new File([blob], meta.fileName || `${slot}.${meta.mime === "application/pdf" ? "pdf" : "jpg"}`, { type: meta.mime });
  }, []);

  const markForwarded = useCallback(async () => {
    const d = draftRef.current;
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    if (d) await call("POST", `/${d.id}/forwarded`).catch(() => undefined);
    setDraft(null);
    setSavedAt(null);
    setState("idle");
  }, []);

  const reset = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    setDraft(null);
    setSavedAt(null);
    setState("idle");
    setError(null);
  }, []);

  return { draft, state, error, savedAt, start, saveForm, savePhoto, loadPhoto, markForwarded, reset, flush };
}
