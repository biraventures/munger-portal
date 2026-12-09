"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, CheckCircle2, Loader2, RefreshCw, SwitchCamera, X, XCircle } from "lucide-react";
import { useAttendanceLang } from "@/lib/attendance-i18n";
import {
  createFaceChallenge,
  fetchEnrolmentPhoto,
  lookAlikeOf,
  removeFaceEnrolment,
  submitFaceEnrol,
  submitFacePunch,
  type FaceChallenge,
  type FaceLookAlike,
  type FacePurpose,
} from "@/lib/face-attendance-api";

const STRINGS = {
  en: {
    titleIn: "Face check - Mark In",
    titleOut: "Face check - Mark Out",
    titleEnrol: "Enrol face",
    starting: "Starting camera...",
    cameraError: "Could not open the camera. Allow camera permission for this site (and for the app).",
    consentText:
      "I have explained to the worker that their face photo will be used only for attendance, kept by Nagar Nigam Munger, and deleted when they leave service, and the worker has agreed.",
    consentNext: "Worker agrees - continue",
    step1: "Step 1 of 2: Ask the worker to look straight at the camera.",
    step2Left: "Step 2 of 2: Ask the worker to turn their head part-way to THEIR LEFT (about a quarter turn - both eyes still visible).",
    step2Right: "Step 2 of 2: Ask the worker to turn their head part-way to THEIR RIGHT (about a quarter turn - both eyes still visible).",
    tip: "Hold the phone straight in front of the face at eye level. Only the worker in the frame, face clearly visible, good light, no cap or mask.",
    capture: "Capture",
    checking: "Checking face...",
    verifiedIn: "Face verified - marked IN",
    verifiedOut: "Face verified - marked OUT",
    enrolled: "Face enrolled",
    notVerified: "Not verified",
    tryAgain: "Try again",
    manual: "Mark manually instead",
    manualHint: "Only if face check is not possible (camera fault, injury, server down). Give the reason - this mark goes to the Sanitation Officer for review.",
    reasonPlaceholder: "Reason for marking without face check",
    submitManual: "Mark manually",
    close: "Close",
    switchCamera: "Switch camera",
    dupThis: "Photo now",
    dupOther: "Already enrolled as",
    dupHelp: "Compare the two photos and choose:",
    dupDifferent: "Different people (look-alikes, brothers...) - enrol anyway",
    dupReason: "Reason (optional) - the enrolment is flagged for review with your name",
    anywayRetake: "Enrol anyway is kept - take the photos again.",
    dupWrong: "Same person - remove the face enrolled for {name} and enrol it here",
    dupWrongConfirm: "Remove the face enrolled for {name} (it is this worker's face) and enrol it for this worker? {name} will have to be enrolled again with their own face.",
    dupCancel: "Same person on the roster twice - cancel and check the roster",
    flagged: "Face enrolled - flagged as a look-alike for review",
    enrolStep: "Ask the worker to look straight at the camera, face inside the oval. Hold the phone still - one tap takes 3 photos.",
    enrolTip: "Face the light (light falling on the face, not behind the worker). Remove cap, mask or dark glasses. Spectacles are fine.",
    tooDark: "The photo is too dark. Move to better light (face towards a window or light) and take it again.",
  },
  hi: {
    titleIn: "चेहरा जाँच - इन मार्क करें",
    titleOut: "चेहरा जाँच - आउट मार्क करें",
    titleEnrol: "चेहरा पंजीकरण",
    starting: "कैमरा शुरू हो रहा है...",
    cameraError: "कैमरा नहीं खुल सका। इस साइट (और ऐप) को कैमरा अनुमति दें।",
    consentText:
      "मैंने कर्मचारी को समझा दिया है कि उसके चेहरे की फ़ोटो केवल हाज़िरी के लिए उपयोग होगी, नगर निगम मुंगेर के पास रहेगी, और सेवा छोड़ने पर हटा दी जाएगी, और कर्मचारी सहमत है।",
    consentNext: "कर्मचारी सहमत है - आगे बढ़ें",
    step1: "चरण 1/2: कर्मचारी को सीधे कैमरे की ओर देखने को कहें।",
    step2Left: "चरण 2/2: कर्मचारी को अपना सिर अपनी बाईं ओर थोड़ा घुमाने को कहें (लगभग चौथाई - दोनों आँखें दिखती रहें)।",
    step2Right: "चरण 2/2: कर्मचारी को अपना सिर अपनी दाईं ओर थोड़ा घुमाने को कहें (लगभग चौथाई - दोनों आँखें दिखती रहें)।",
    tip: "फ़ोन को चेहरे के ठीक सामने आँखों की ऊँचाई पर रखें। फ्रेम में केवल कर्मचारी, चेहरा साफ़ दिखे, अच्छी रोशनी, टोपी या मास्क नहीं।",
    capture: "फ़ोटो लें",
    checking: "चेहरा जाँचा जा रहा है...",
    verifiedIn: "चेहरा सत्यापित - इन मार्क हुआ",
    verifiedOut: "चेहरा सत्यापित - आउट मार्क हुआ",
    enrolled: "चेहरा पंजीकृत हुआ",
    notVerified: "सत्यापित नहीं हुआ",
    tryAgain: "फिर से प्रयास करें",
    manual: "इसके बजाय मैन्युअल मार्क करें",
    manualHint: "केवल तब जब चेहरा जाँच संभव न हो (कैमरा खराब, चोट, सर्वर बंद)। कारण लिखें - यह मार्क स्वच्छता पदाधिकारी के पास समीक्षा के लिए जाएगा।",
    reasonPlaceholder: "चेहरा जाँच के बिना मार्क करने का कारण",
    submitManual: "मैन्युअल मार्क करें",
    close: "बंद करें",
    switchCamera: "कैमरा बदलें",
    dupThis: "अभी की फ़ोटो",
    dupOther: "पहले से पंजीकृत",
    dupHelp: "दोनों फ़ोटो मिलाएँ और चुनें:",
    dupDifferent: "अलग-अलग व्यक्ति (मिलते-जुलते चेहरे, भाई...) - फिर भी पंजीकरण करें",
    dupReason: "कारण (वैकल्पिक) - यह पंजीकरण आपके नाम के साथ समीक्षा के लिए चिह्नित होगा",
    anywayRetake: "'फिर भी पंजीकरण' चुना हुआ है - फोटो दोबारा लें।",
    dupWrong: "एक ही व्यक्ति - {name} के नाम पर पंजीकृत चेहरा हटाएँ और यहाँ पंजीकरण करें",
    dupWrongConfirm: "{name} के नाम पर पंजीकृत चेहरा (जो इस कर्मचारी का है) हटाकर इस कर्मचारी के लिए पंजीकृत करें? {name} का पंजीकरण उनके अपने चेहरे से फिर से करना होगा।",
    dupCancel: "रोस्टर में एक ही व्यक्ति दो बार - रद्द करें और रोस्टर जाँचें",
    flagged: "चेहरा पंजीकृत - समान चेहरे के रूप में समीक्षा हेतु चिह्नित",
    enrolStep: "कर्मचारी को सीधे कैमरे की ओर देखने को कहें, चेहरा अंडाकार घेरे के अंदर रहे। फ़ोन स्थिर रखें - एक बार दबाने पर 3 फ़ोटो लिए जाते हैं।",
    enrolTip: "चेहरा रोशनी की ओर हो (रोशनी चेहरे पर पड़े, कर्मचारी के पीछे नहीं)। टोपी, मास्क या काला चश्मा हटाएँ। साधारण चश्मा चलेगा।",
    tooDark: "फ़ोटो बहुत अँधेरी है। अच्छी रोशनी में जाएँ (चेहरा खिड़की या रोशनी की ओर) और फिर से फ़ोटो लें।",
  },
};

type Step = "consent" | "front" | "turn" | "checking" | "done" | "failed" | "manual" | "duplicate";

export interface FaceCaptureDialogProps {
  staffId: number;
  staffName: string;
  purpose: FacePurpose;
  onClose: () => void;
  /** Called after a successful face punch / enrolment. */
  onDone: () => void;
  /** Punch only: mark by hand with a reason (flagged for review). Omit to hide the option. */
  onManual?: (reason: string) => Promise<void>;
}

/** Longest side 720 px, JPEG - plenty for face matching and small to upload on mobile data. */
function grab(video: HTMLVideoElement): string {
  const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).replace(/^data:image\/jpeg;base64,/, "");
}

/** Average brightness (0-255) of a frame, from a small copy. */
function brightness(b64: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 48;
      c.height = 64;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
      resolve(sum / (d.length / 4));
    };
    img.onerror = () => resolve(255);
    img.src = `data:image/jpeg;base64,${b64}`;
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function FaceCaptureDialog({ staffId, staffName, purpose, onClose, onDone, onManual }: FaceCaptureDialogProps) {
  const { lang } = useAttendanceLang();
  const s = STRINGS[lang];
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [cameraReady, setCameraReady] = useState(false);
  const [challenge, setChallenge] = useState<FaceChallenge | null>(null);
  const [step, setStep] = useState<Step>(purpose === "enrol" ? "consent" : "front");
  const [front, setFront] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // Enrolment: the face looks like a worker already enrolled - the photos are kept to submit again after the choice.
  const [enrolFrames, setEnrolFrames] = useState<string[] | null>(null);
  const [dup, setDup] = useState<(FaceLookAlike & { photo: string | null }) | null>(null);
  const [dupReason, setDupReason] = useState("");
  // "Enrol anyway" chosen on the look-alike screen: kept if the photos have to be taken again.
  const [anyway, setAnyway] = useState<{ staffId: number; reason: string } | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async (mode: "environment" | "user") => {
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    } catch {
      setError(s.cameraError);
    }
  }, [s.cameraError, stopCamera]);

  const newChallenge = useCallback(async () => {
    setChallenge(null);
    setFront(null);
    setMessage(null);
    setError(null);
    try {
      setChallenge(await createFaceChallenge(staffId, purpose));
      setStep(purpose === "enrol" && step === "consent" ? "consent" : "front");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [staffId, purpose, step]);

  useEffect(() => {
    void newChallenge();
    return () => stopCamera();
    // run once on open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step === "front" || step === "turn") {
      if (!streamRef.current) void startCamera(facing);
    } else if (step !== "checking") {
      stopCamera();
    }
  }, [step, facing, startCamera, stopCamera]);

  async function submitEnrol(frames: string[]) {
    try {
      const r = await submitFaceEnrol(challenge!.challengeId, frames, true, anyway ?? undefined);
      setMessage(r.flagged ? s.flagged : s.enrolled);
      setStep("done");
    } catch (err) {
      const d = lookAlikeOf(err);
      if (!d) throw err;
      const photo = await fetchEnrolmentPhoto(d.other.staffId)
        .then((r) => r.photo)
        .catch(() => null);
      setDup({ ...d, photo });
      setMessage(err instanceof Error ? err.message : String(err));
      setStep("duplicate");
    }
  }

  async function capture() {
    const v = videoRef.current;
    if (!v || !challenge || !v.videoWidth) return;
    if (purpose === "enrol") {
      // One step: 3 frames a moment apart - the server keeps every usable one.
      const frames: string[] = [];
      setBusy(true);
      for (let i = 0; i < 3; i++) {
        if (i > 0) await sleep(350);
        if (v.videoWidth) frames.push(grab(v));
      }
      setBusy(false);
      setFront(frames[0]!);
      setEnrolFrames(frames);
      setStep("checking");
      stopCamera();
      try {
        const light = await Promise.all(frames.map(brightness));
        if (Math.max(...light) < 45) {
          setMessage(s.tooDark);
          setStep("failed");
          return;
        }
        await submitEnrol(frames);
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
        setStep("failed");
      }
      return;
    }
    const img = grab(v);
    if (step === "front") {
      setFront(img);
      setStep("turn");
      return;
    }
    setStep("checking");
    stopCamera();
    try {
      const r = await submitFacePunch(challenge.challengeId, front!, img);
      if (r.verified) {
        setMessage(`${purpose === "in" ? s.verifiedIn : s.verifiedOut}${r.inTime ? ` (${r.inTime})` : r.outTime ? ` (${r.outTime})` : ""}`);
        setStep("done");
      } else {
        setMessage(r.reason ?? s.notVerified);
        setStep("failed");
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
      setStep("failed");
    }
  }

  /** After the look-alike choice: submit the same photos again (the server kept the session open). */
  async function resolveDuplicate(how: "different" | "wrong") {
    if (!dup || !challenge || !enrolFrames) return;
    if (how === "wrong" && !window.confirm(s.dupWrongConfirm.replaceAll("{name}", dup.other.name))) return;
    setBusy(true);
    setError(null);
    try {
      if (how === "wrong") await removeFaceEnrolment(dup.other.staffId);
      const choice = how === "different" ? { staffId: dup.other.staffId, reason: dupReason.trim() } : undefined;
      if (choice) setAnyway(choice);
      const r = await submitFaceEnrol(challenge.challengeId, enrolFrames, true, choice);
      setMessage(r.flagged ? s.flagged : s.enrolled);
      setStep("done");
    } catch (err) {
      // e.g. the head-turn check failed: the photos must be taken again (the "enrol anyway" choice is kept).
      const text = err instanceof Error ? err.message : String(err);
      setMessage(how === "different" ? `${text} ${s.anywayRetake}` : text);
      setStep("failed");
    } finally {
      setBusy(false);
    }
  }

  async function retry() {
    setStep("front");
    await newChallenge();
  }

  async function manual() {
    if (!onManual || reason.trim().length < 5) return;
    setBusy(true);
    setError(null);
    try {
      await onManual(reason.trim());
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (step !== "done") return;
    const t = setTimeout(onDone, 1500);
    return () => clearTimeout(t);
  }, [step, onDone]);

  const title = purpose === "enrol" ? s.titleEnrol : purpose === "in" ? s.titleIn : s.titleOut;
  const showVideo = step === "front" || step === "turn";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[100dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            <p className="text-sm text-slate-600">{staffName}</p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label={s.close}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && <p className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {step === "consent" && !error && (
          <div>
            <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{s.consentText}</p>
            <button
              onClick={() => setStep("front")}
              disabled={!challenge}
              className="w-full rounded-md bg-nnm-blue px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {s.consentNext}
            </button>
          </div>
        )}

        <div className={showVideo && !error ? "" : "hidden"}>
          <p className="mb-2 text-sm font-medium text-slate-800">
            {purpose === "enrol" ? s.enrolStep : step === "front" ? s.step1 : challenge?.direction === "left" ? s.step2Left : s.step2Right}
          </p>
          <div className="relative mb-2 overflow-hidden rounded-lg bg-black">
            <video ref={videoRef} autoPlay playsInline muted className="aspect-[3/4] w-full object-cover" />
            {purpose === "enrol" && cameraReady && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-[62%] w-[58%] rounded-[50%] border-4 border-dashed border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]" />
              </div>
            )}
            {!cameraReady && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-white/80">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {s.starting}
              </div>
            )}
            {step === "turn" && challenge && (
              <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
                <span className="flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-sm font-bold text-slate-900 shadow">
                  {/* Rear camera (holder's view): the worker's left is on the right of the screen. No arrow on the
                      front camera, where the worker sees the screen and an arrow would point the "wrong" way. */}
                  {facing === "environment" && (challenge.direction === "left" ? <ArrowRight className="h-5 w-5" /> : <ArrowLeft className="h-5 w-5" />)}
                  {challenge.direction === "left" ? (lang === "hi" ? "बाएँ" : "LEFT") : lang === "hi" ? "दाएँ" : "RIGHT"}
                </span>
              </div>
            )}
          </div>
          <p className="mb-3 text-xs text-slate-500">{purpose === "enrol" ? s.enrolTip : s.tip}</p>
          <div className="flex gap-2">
            <button
              onClick={capture}
              disabled={!cameraReady || !challenge || busy}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-nnm-blue px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} {s.capture}
            </button>
            <button
              onClick={() => {
                const next = facing === "environment" ? "user" : "environment";
                setFacing(next);
                void startCamera(next);
              }}
              className="rounded-md border border-slate-300 px-3 py-2.5 text-slate-600"
              aria-label={s.switchCamera}
              title={s.switchCamera}
            >
              <SwitchCamera className="h-4 w-4" />
            </button>
          </div>
        </div>

        {step === "checking" && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin" /> {s.checking}
          </div>
        )}

        {step === "done" && (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-green-600" />
            <p className="text-sm font-semibold text-green-800">{message}</p>
          </div>
        )}

        {step === "failed" && (
          <div className="py-2">
            <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <b>{s.notVerified}:</b> {message}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={retry} className="inline-flex items-center justify-center gap-1.5 rounded-md bg-nnm-blue px-3 py-2.5 text-sm font-semibold text-white">
                <RefreshCw className="h-4 w-4" /> {s.tryAgain}
              </button>
              {onManual && (
                <button onClick={() => setStep("manual")} className="rounded-md border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700">
                  {s.manual}
                </button>
              )}
            </div>
          </div>
        )}

        {step === "duplicate" && dup && (
          <div>
            <p className="mb-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {message}
            </p>
            <div className="mb-3 grid grid-cols-2 gap-2 text-center text-xs text-slate-600">
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`data:image/jpeg;base64,${front}`} alt={s.dupThis} className="aspect-[3/4] w-full rounded-md object-cover" />
                <figcaption className="mt-1">
                  {s.dupThis}: <b>{staffName}</b>
                </figcaption>
              </figure>
              <figure>
                {dup.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={dup.photo} alt={dup.other.name} className="aspect-[3/4] w-full rounded-md object-cover" />
                ) : (
                  <div className="flex aspect-[3/4] w-full items-center justify-center rounded-md bg-slate-100">-</div>
                )}
                <figcaption className="mt-1">
                  {s.dupOther}: <b>{dup.other.name}</b>
                  {dup.other.ward ? ` (${dup.other.ward})` : ""} - {Math.round(dup.similarity * 100)}%
                </figcaption>
              </figure>
            </div>
            <p className="mb-2 text-xs font-semibold text-slate-700">{s.dupHelp}</p>
            <div className="mb-3 rounded-md border border-slate-200 p-2">
              <textarea
                value={dupReason}
                onChange={(e) => setDupReason(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder={s.dupReason}
                className="mb-2 w-full rounded-md border border-slate-300 p-2 text-sm"
              />
              <button
                onClick={() => resolveDuplicate("different")}
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} {s.dupDifferent}
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => resolveDuplicate("wrong")}
                disabled={busy}
                className="rounded-md border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-60"
              >
                {s.dupWrong.replaceAll("{name}", dup.other.name)}
              </button>
              <button onClick={onClose} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">
                {s.dupCancel}
              </button>
            </div>
          </div>
        )}

        {step === "manual" && onManual && (
          <div>
            <p className="mb-2 text-xs text-slate-600">{s.manualHint}</p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder={s.reasonPlaceholder}
              className="mb-3 w-full rounded-md border border-slate-300 p-2 text-sm"
            />
            <button
              onClick={manual}
              disabled={busy || reason.trim().length < 5}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-600 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} {s.submitManual}
            </button>
          </div>
        )}

        {/* Manual marking also offered up front, when even the photo session could not start. */}
        {error && step !== "manual" && onManual && (
          <button onClick={() => { setError(null); setStep("manual"); }} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700">
            {s.manual}
          </button>
        )}
      </div>
    </div>
  );
}
