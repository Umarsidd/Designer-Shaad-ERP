"use client";

import { useState, useRef } from "react";
import { Mic, MicOff, CheckCircle2, Sparkles, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { DEFAULT_STAGES } from "@/lib/types";

type Candidate = {
  orderId: string;
  orderNumber: string;
  customerName: string;
  garmentId: string;
  garmentName: string;
  currentStage: string;
  matchesGarment: boolean;
};

export function VoiceStageCommand() {
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedGarmentId, setSelectedGarmentId] = useState<string>("");
  const [targetStage, setTargetStage] = useState<string>("");
  const [committing, setCommitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  function startListening() {
    setError(null);
    setSuccessMsg(null);
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice recognition is not supported in this browser. Type your command below.");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "hi-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e: any) => {
      const text = Array.from(e.results)
        .map((r: any) => r[0].transcript)
        .join(" ");
      setTranscript(text);
    };
    rec.onerror = (e: any) => {
      setListening(false);
      if (e.error !== "no-speech") setError(`Microphone error: ${e.error}`);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  async function parseCommand() {
    if (!transcript.trim()) return;
    setLoading(true);
    setError(null);
    setCandidates([]);
    try {
      const res = await fetch("/api/voice/stage-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to parse voice command");
      } else {
        setCandidates(data.candidates ?? []);
        setSelectedGarmentId(data.candidates?.[0]?.garmentId ?? "");
        setTargetStage(data.parsed?.targetStage ?? "");
        if (!data.candidates?.length) {
          setError("No matching order or garment found. Please specify the Order ID.");
        }
      }
    } catch {
      setError("Network error while parsing command");
    } finally {
      setLoading(false);
    }
  }

  async function confirmUpdate() {
    if (!selectedGarmentId || !targetStage) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await fetch("/api/garments/stage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          garmentId: selectedGarmentId,
          stage: targetStage,
          note: `Voice update: ${transcript}`,
          isPublic: true,
          notifyCustomer: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update stage");
      } else {
        const waStatus = data.whatsapp?.status;
        setSuccessMsg(
          `Stage updated to "${targetStage}". ${
            waStatus === "sent"
              ? "WhatsApp notification sent."
              : waStatus === "not_configured"
              ? "WhatsApp not configured (saved in queue)."
              : waStatus === "skipped_no_opt_in"
              ? "Customer opt-in not active."
              : ""
          }`
        );
        setCandidates([]);
        setTranscript("");
        router.refresh();
      }
    } catch {
      setError("Network error while updating stage");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <div className="panel border-champagne-200 bg-gradient-to-br from-white via-ivory-50 to-champagne-50 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-champagne-100 text-champagne-700">
            <Sparkles size={16} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-wine-900">Quick Voice Stage Update</h3>
            <p className="text-xs text-stone-500">
              Speak e.g. &ldquo;Order DS-2026-000001 ka blouse stitching complete, finishing mein bhejo&rdquo;
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={listening ? stopListening : startListening}
          className={`btn text-xs ${
            listening
              ? "animate-pulse bg-rose-600 text-white"
              : "btn-secondary border-wine-200 text-wine-800"
          }`}
        >
          {listening ? <MicOff size={15} /> : <Mic size={15} />}
          {listening ? "Stop Mic" : "Speak Stage"}
        </button>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Voice transcript appears here (or type command)..."
          className="field text-sm"
        />
        <button
          type="button"
          onClick={parseCommand}
          disabled={loading || !transcript.trim()}
          className="btn btn-primary shrink-0 text-xs disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : null}
          Find &amp; Confirm
        </button>
      </div>

      {error && <p className="mt-2 text-xs font-medium text-rose-700">{error}</p>}
      {successMsg && (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 size={14} /> {successMsg}
        </p>
      )}

      {candidates.length > 0 && (
        <div className="mt-4 rounded-xl border border-wine-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-wine-700">
              Confirm Target Garment &amp; Stage
            </p>
            <button
              type="button"
              onClick={() => setCandidates([])}
              className="text-stone-400 hover:text-stone-700"
            >
              <X size={15} />
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-stone-700">
              Order &amp; Garment
              <select
                value={selectedGarmentId}
                onChange={(e) => setSelectedGarmentId(e.target.value)}
                className="field mt-1 text-xs"
              >
                {candidates.map((c) => (
                  <option key={c.garmentId} value={c.garmentId}>
                    {c.orderNumber} · {c.garmentName} ({c.customerName}) — Now: {c.currentStage}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-stone-700">
              New Production Stage
              <select
                value={targetStage}
                onChange={(e) => setTargetStage(e.target.value)}
                className="field mt-1 text-xs"
              >
                <option value="" disabled>
                  Select stage
                </option>
                {DEFAULT_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCandidates([])}
              className="btn btn-secondary px-3 py-1.5 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedGarmentId || !targetStage || committing}
              onClick={confirmUpdate}
              className="btn btn-primary px-4 py-1.5 text-xs disabled:opacity-50"
            >
              {committing ? "Updating..." : "Confirm & Notify Customer"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
