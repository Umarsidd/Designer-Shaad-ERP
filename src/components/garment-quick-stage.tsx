"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { DEFAULT_STAGES } from "@/lib/types";

export function GarmentQuickStage({
  garmentId,
  currentStage,
}: {
  garmentId: string;
  currentStage: string;
}) {
  const router = useRouter();
  const [stage, setStage] = useState(
    DEFAULT_STAGES.includes(currentStage as any) ? currentStage : DEFAULT_STAGES[0]
  );
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const currentIdx = DEFAULT_STAGES.indexOf(currentStage as any);
  const nextStage =
    currentIdx >= 0 && currentIdx < DEFAULT_STAGES.length - 1
      ? DEFAULT_STAGES[currentIdx + 1]
      : null;

  async function submitStage(target: string) {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/garments/stage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          garmentId,
          stage: target,
          note,
          isPublic: true,
          notifyCustomer: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error ?? "Failed to update stage");
      } else {
        setStage(target);
        setNote("");
        const wa = data.whatsapp?.status;
        setFeedback(
          `Saved "${target}". ${
            wa === "sent"
              ? "WhatsApp sent!"
              : wa === "not_configured"
              ? "WhatsApp not configured (queued)."
              : wa === "skipped_no_opt_in"
              ? "No WhatsApp opt-in."
              : ""
          }`
        );
        router.refresh();
      }
    } catch {
      setFeedback("Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      {nextStage && (
        <button
          type="button"
          disabled={saving}
          onClick={() => submitStage(nextStage)}
          className="btn btn-gold w-full justify-between px-4 py-2.5 text-xs"
        >
          <span>One-Tap Advance: {nextStage}</span>
          {saving ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />}
        </button>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value)}
          className="field py-2 text-xs"
        >
          {DEFAULT_STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note..."
          className="field py-2 text-xs"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => submitStage(stage)}
          className="btn btn-primary shrink-0 px-4 py-2 text-xs"
        >
          Save
        </button>
      </div>
      {feedback && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 size={13} /> {feedback}
        </p>
      )}
    </div>
  );
}
