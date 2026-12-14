"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Mic,
  MicOff,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  RotateCcw,
  Loader2,
  ExternalLink,
  Save,
} from "lucide-react";
import type { VoiceExtractedOrder, VoiceExtractedGarment } from "@/lib/types";

const EMPTY_GARMENT: VoiceExtractedGarment = {
  garment_name: "",
  category: "Custom",
  quantity: 1,
  colour: "",
  fabric_details: "",
  design_instructions: "",
  measurements: {},
  item_price: null,
};

const EMPTY_ORDER: VoiceExtractedOrder = {
  customer_name: "",
  mobile: "",
  whatsapp: "",
  preferred_language: "Hinglish",
  order_type: "Custom Made",
  garments: [{ ...EMPTY_GARMENT }],
  expected_delivery: "",
  urgency: "Normal",
  total_amount: null,
  discount_amount: null,
  advance_paid: null,
  payment_mode: "",
  balance_due: null,
  material_checklist: {
    fabric_source: "",
    lining: false,
    buttons: false,
    zip: false,
    thread: false,
    embroidery: false,
    notes: "",
  },
  notes: "",
  uncertain_fields: [],
  follow_up_questions: [],
};

const SAMPLE_TRANSCRIPT =
  "Naya order banao. Customer ka naam Ayesha Khan hai, mobile 9876543210. Ek bridal blouse aur ek lehenga stitch karna hai. Blouse ka colour maroon, sweetheart neck aur heavy handwork. Delivery 22 December shaam tak chahiye. Total 18,000 rupaye, 5,000 advance UPI se mil gaye. Baaki delivery par. Customer ka fabric hai.";

export default function VoiceBookingPage() {
  const [lang, setLang] = useState<"hi-IN" | "en-IN">("hi-IN");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [draftId, setDraftId] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saved">("idle");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [order, setOrder] = useState<VoiceExtractedOrder>(EMPTY_ORDER);
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [confirmAdvancePaid, setConfirmAdvancePaid] = useState(false);
  const [bookedResult, setBookedResult] = useState<{
    id: string;
    order_number: string;
    tracking_id: string;
    whatsapp?: { status?: string; error?: string };
  } | null>(null);

  const recognitionRef = useRef<any>(null);

  // Restore local draft on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("ds_voice_booking_draft");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.transcript) setTranscript(parsed.transcript);
        if (parsed.order) setOrder(parsed.order);
        if (parsed.draftId) setDraftId(parsed.draftId);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Autosave draft locally
  useEffect(() => {
    if (!transcript && !order.customer_name) return;
    try {
      localStorage.setItem(
        "ds_voice_booking_draft",
        JSON.stringify({ transcript, order, draftId })
      );
      setAutosaveStatus("saved");
    } catch {
      // ignore
    }
  }, [transcript, order, draftId]);

  function startMic(append = false) {
    setError(null);
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        "Live browser speech recognition is not available here. Please type/paste the spoken text or use Chrome/Edge."
      );
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = true;

    const baseText = append && transcript ? transcript + " " : "";
    rec.onresult = (e: any) => {
      const spoken = Array.from(e.results)
        .map((r: any) => r[0].transcript)
        .join(" ");
      setTranscript(baseText + spoken);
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

  function stopMic() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  async function runExtraction(textOverride?: string) {
    const textToParse = (textOverride ?? transcript).trim();
    if (!textToParse) {
      setError("Please speak or enter booking details first.");
      return;
    }
    if (listening) stopMic();
    setExtracting(true);
    setError(null);
    try {
      const res = await fetch("/api/voice/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: textToParse, language: lang, draftId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Extraction failed");
      } else {
        setOrder({
          ...EMPTY_ORDER,
          ...data.extracted,
          garments: data.extracted?.garments?.length
            ? data.extracted.garments
            : [{ ...EMPTY_GARMENT }],
        });
        if (data.draftId) setDraftId(data.draftId);
      }
    } catch {
      setError("Network error while extracting booking details.");
    } finally {
      setExtracting(false);
    }
  }

  function updateGarment(idx: number, patch: Partial<VoiceExtractedGarment>) {
    setOrder((prev) => ({
      ...prev,
      garments: prev.garments.map((g, i) => (i === idx ? { ...g, ...patch } : g)),
    }));
  }

  function resetAll() {
    setTranscript("");
    setOrder(EMPTY_ORDER);
    setDraftId(null);
    setBookedResult(null);
    setError(null);
    setConfirmAdvancePaid(false);
    localStorage.removeItem("ds_voice_booking_draft");
  }

  async function handleConfirmAndSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/voice/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order,
          transcript,
          draftId,
          whatsappOptIn,
          confirmAdvancePaid,
          sendBookingWhatsApp: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save order");
      } else {
        setBookedResult(data);
        localStorage.removeItem("ds_voice_booking_draft");
      }
    } catch {
      setError("Network error while saving order");
    } finally {
      setSaving(false);
    }
  }

  const computedBalance = Math.max(
    0,
    (Number(order.total_amount) || 0) -
      (Number(order.discount_amount) || 0) -
      (confirmAdvancePaid ? Number(order.advance_paid) || 0 : 0)
  );

  if (bookedResult) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="panel border-emerald-200 bg-white p-8 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 size={34} />
          </div>
          <p className="mt-4 text-xs font-bold uppercase tracking-[.2em] text-champagne-700">
            ORDER CONFIRMED &amp; SAVED
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-wine-900">
            {bookedResult.order_number}
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Booking for <b>{order.customer_name}</b> has been saved to the studio database.
          </p>

          <div className="mt-5 rounded-xl bg-ivory-100 p-4 text-left text-xs text-stone-700">
            <p>
              <b>WhatsApp Confirmation:</b>{" "}
              {bookedResult.whatsapp?.status === "sent"
                ? "Sent automatically via WhatsApp Business API."
                : bookedResult.whatsapp?.status === "not_configured"
                ? "WhatsApp not configured — queued in notification log."
                : bookedResult.whatsapp?.status === "skipped_no_opt_in"
                ? "Skipped (customer opt-in not enabled)."
                : "Logged."}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href={`/orders/${bookedResult.id}`} className="btn btn-primary">
              Open Order &amp; Camera
            </Link>
            <Link
              href={`/track/${bookedResult.tracking_id}`}
              target="_blank"
              className="btn btn-secondary"
            >
              Customer Tracking Page <ExternalLink size={15} />
            </Link>
            <button type="button" onClick={resetAll} className="btn btn-gold">
              <Mic size={16} /> Book Another Order
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
            ONE-TAP VOICE BOOKING
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-wine-900">
            Speak to Create Order
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {autosaveStatus === "saved" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <Save size={13} /> Draft autosaved
            </span>
          )}
          <button type="button" onClick={resetAll} className="btn btn-secondary text-xs">
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {/* Microphone Capture Panel */}
      <section className="panel overflow-hidden border-wine-200 bg-gradient-to-br from-wine-900 via-wine-800 to-wine-700 p-6 text-white sm:p-8">
        <div className="flex flex-col items-center gap-6 md:flex-row md:justify-between">
          <div className="text-center md:text-left">
            <div className="inline-flex rounded-xl bg-white/10 p-1 text-xs">
              <button
                type="button"
                onClick={() => setLang("hi-IN")}
                className={`rounded-lg px-3 py-1.5 font-semibold ${
                  lang === "hi-IN" ? "bg-champagne-500 text-white" : "text-rose-100"
                }`}
              >
                Hindi / Hinglish
              </button>
              <button
                type="button"
                onClick={() => setLang("en-IN")}
                className={`rounded-lg px-3 py-1.5 font-semibold ${
                  lang === "en-IN" ? "bg-champagne-500 text-white" : "text-rose-100"
                }`}
              >
                English (IN)
              </button>
            </div>
            <h2 className="mt-3 font-serif text-2xl font-semibold">
              {listening ? "Listening... speak naturally" : "Tap microphone & speak order details"}
            </h2>
            <p className="mt-1 text-xs text-rose-100/80">
              Include customer name, mobile, garments, colour, design, delivery date &amp; pricing.
            </p>
          </div>

          <button
            type="button"
            onClick={() => (listening ? stopMic() : startMic(Boolean(transcript)))}
            className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 transition ${
              listening
                ? "animate-pulse border-rose-200 bg-rose-600 text-white shadow-xl"
                : "border-champagne-200/60 bg-gradient-to-br from-champagne-500 to-champagne-600 text-white shadow-gold hover:scale-105"
            }`}
          >
            {listening ? <MicOff size={32} /> : <Mic size={32} />}
            <span className="mt-1 text-[10px] font-bold uppercase tracking-wider">
              {listening ? "Stop" : "Speak"}
            </span>
          </button>
        </div>

        <div className="mt-6">
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            rows={3}
            placeholder="Live transcript appears here... You can also type or edit directly."
            className="w-full rounded-2xl border border-white/20 bg-white/10 p-4 text-sm text-white placeholder:text-rose-200/60 focus:border-champagne-200 focus:outline-none"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setTranscript(SAMPLE_TRANSCRIPT);
                runExtraction(SAMPLE_TRANSCRIPT);
              }}
              className="text-xs font-medium text-champagne-200 underline underline-offset-4 hover:text-white"
            >
              Try PDF Hinglish Example
            </button>
            <button
              type="button"
              onClick={() => runExtraction()}
              disabled={extracting || !transcript.trim()}
              className="btn btn-gold px-6 py-2.5 text-sm disabled:opacity-50"
            >
              {extracting ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {extracting ? "Extracting Fields..." : "Extract Order Fields"}
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Follow-up Questions for Missing/Uncertain Fields */}
      {order.follow_up_questions.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-amber-900">
              AI Follow-Up Questions (Missing / Uncertain Details)
            </h3>
            <button
              type="button"
              onClick={() => startMic(true)}
              className="btn btn-secondary border-amber-300 px-3 py-1.5 text-xs text-amber-900"
            >
              <Mic size={14} /> Speak Missing Details
            </button>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900">
            {order.follow_up_questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Editable Confirmation Form */}
      <form onSubmit={handleConfirmAndSave} className="space-y-6">
        {/* Customer & Order Info */}
        <section className="panel p-5 sm:p-6">
          <h2 className="font-serif text-xl font-semibold text-wine-900">1. Customer &amp; Order Details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs font-semibold text-stone-700">
              Customer Name *
              <input
                required
                value={order.customer_name}
                onChange={(e) => setOrder({ ...order, customer_name: e.target.value })}
                className={`field mt-1.5 text-sm ${
                  !order.customer_name ? "border-amber-400 bg-amber-50/40" : ""
                }`}
                placeholder="e.g. Ayesha Khan"
              />
            </label>
            <label className="text-xs font-semibold text-stone-700">
              Mobile / WhatsApp *
              <input
                required
                value={order.mobile}
                onChange={(e) =>
                  setOrder({ ...order, mobile: e.target.value, whatsapp: e.target.value })
                }
                className={`field mt-1.5 text-sm ${
                  !order.mobile ? "border-amber-400 bg-amber-50/40" : ""
                }`}
                placeholder="10-digit mobile number"
              />
            </label>
            <label className="text-xs font-semibold text-stone-700">
              Order Type
              <select
                value={order.order_type}
                onChange={(e) => setOrder({ ...order, order_type: e.target.value as any })}
                className="field mt-1.5 text-sm"
              >
                <option value="Custom Made">Custom Made</option>
                <option value="Customer Fabric Stitching">Customer Fabric Stitching</option>
                <option value="Alteration">Alteration</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-stone-700">
              Promised Delivery Date
              <input
                type="date"
                value={order.expected_delivery}
                onChange={(e) => setOrder({ ...order, expected_delivery: e.target.value })}
                className={`field mt-1.5 text-sm ${
                  !order.expected_delivery ? "border-amber-400 bg-amber-50/40" : ""
                }`}
              />
            </label>
            <label className="text-xs font-semibold text-stone-700">
              Urgency
              <select
                value={order.urgency}
                onChange={(e) => setOrder({ ...order, urgency: e.target.value as any })}
                className="field mt-1.5 text-sm"
              >
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
                <option value="Bridal / Event">Bridal / Event</option>
              </select>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-[#e3d9cc] px-4 py-3 text-xs font-semibold text-wine-900">
              <input
                type="checkbox"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
              />
              Customer consented to WhatsApp updates
            </label>
          </div>
        </section>

        {/* Garments */}
        <section className="panel p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-wine-900">2. Garments &amp; Measurements</h2>
            <button
              type="button"
              onClick={() =>
                setOrder({ ...order, garments: [...order.garments, { ...EMPTY_GARMENT }] })
              }
              className="btn btn-secondary px-3 py-1.5 text-xs"
            >
              <Plus size={14} /> Add Garment
            </button>
          </div>
          <div className="mt-4 space-y-4">
            {order.garments.map((g, idx) => (
              <div key={idx} className="rounded-2xl border border-[#ebe2d6] bg-ivory-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-wine-700">
                    Garment #{idx + 1}
                  </span>
                  {order.garments.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setOrder({
                          ...order,
                          garments: order.garments.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-xs text-rose-700 hover:underline"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-semibold">
                    Garment Name *
                    <input
                      required
                      value={g.garment_name}
                      onChange={(e) => updateGarment(idx, { garment_name: e.target.value })}
                      className="field mt-1 text-sm"
                      placeholder="e.g. Bridal Blouse"
                    />
                  </label>
                  <label className="text-xs font-semibold">
                    Category
                    <input
                      value={g.category}
                      onChange={(e) => updateGarment(idx, { category: e.target.value })}
                      className="field mt-1 text-sm"
                      placeholder="e.g. Blouse, Lehenga"
                    />
                  </label>
                  <label className="text-xs font-semibold">
                    Colour
                    <input
                      value={g.colour}
                      onChange={(e) => updateGarment(idx, { colour: e.target.value })}
                      className="field mt-1 text-sm"
                      placeholder="e.g. Maroon"
                    />
                  </label>
                  <label className="text-xs font-semibold">
                    Quantity
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={g.quantity}
                      onChange={(e) => updateGarment(idx, { quantity: Number(e.target.value) || 1 })}
                      className="field mt-1 text-sm"
                    />
                  </label>
                  <label className="text-xs font-semibold sm:col-span-2">
                    Design Instructions
                    <input
                      value={g.design_instructions}
                      onChange={(e) => updateGarment(idx, { design_instructions: e.target.value })}
                      className="field mt-1 text-sm"
                      placeholder="Sweetheart neck, heavy handwork, piping..."
                    />
                  </label>
                  <label className="text-xs font-semibold sm:col-span-2">
                    Fabric &amp; Measurements Notes
                    <input
                      value={
                        Object.entries(g.measurements ?? {})
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(", ") || g.fabric_details
                      }
                      onChange={(e) => updateGarment(idx, { fabric_details: e.target.value })}
                      className="field mt-1 text-sm"
                      placeholder="Chest: 36, Waist: 30, Length: 15 (or enter during fitting)"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Materials & Pricing */}
        <section className="panel p-5 sm:p-6">
          <h2 className="font-serif text-xl font-semibold text-wine-900">
            3. Materials &amp; Payment Summary
          </h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {(["lining", "buttons", "zip", "thread", "embroidery"] as const).map((mat) => (
              <label
                key={mat}
                className="flex items-center gap-2 rounded-xl border border-[#e3d9cc] bg-ivory-50 px-3.5 py-2 text-xs font-semibold capitalize"
              >
                <input
                  type="checkbox"
                  checked={Boolean(order.material_checklist?.[mat])}
                  onChange={(e) =>
                    setOrder({
                      ...order,
                      material_checklist: {
                        ...order.material_checklist,
                        [mat]: e.target.checked,
                      },
                    })
                  }
                />
                {mat}
              </label>
            ))}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold">
              Total Price (₹)
              <input
                type="number"
                min={0}
                value={order.total_amount ?? ""}
                onChange={(e) =>
                  setOrder({
                    ...order,
                    total_amount: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                className="field mt-1 text-sm"
                placeholder="18000"
              />
            </label>
            <label className="text-xs font-semibold">
              Advance Spoken (₹)
              <input
                type="number"
                min={0}
                value={order.advance_paid ?? ""}
                onChange={(e) =>
                  setOrder({
                    ...order,
                    advance_paid: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                className="field mt-1 text-sm"
                placeholder="5000"
              />
            </label>
            <label className="text-xs font-semibold">
              Payment Mode
              <select
                value={order.payment_mode}
                onChange={(e) => setOrder({ ...order, payment_mode: e.target.value })}
                className="field mt-1 text-sm"
              >
                <option value="">Select mode</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </label>
            <div className="rounded-xl bg-wine-50 p-3">
              <p className="text-[11px] font-bold uppercase text-wine-700">Balance Due</p>
              <p className="mt-1 text-xl font-bold text-wine-900">
                ₹{computedBalance.toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          {(Number(order.advance_paid) || 0) > 0 && (
            <label className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
              <input
                type="checkbox"
                checked={confirmAdvancePaid}
                onChange={(e) => setConfirmAdvancePaid(e.target.checked)}
              />
              Admin Confirmation: I confirm ₹{Number(order.advance_paid).toLocaleString("en-IN")}{" "}
              advance has actually been received (spoken amounts are not marked paid without this).
            </label>
          )}
        </section>

        <div className="flex justify-end gap-3">
          <Link href="/dashboard" className="btn btn-secondary">
            Cancel
          </Link>
          <button type="submit" disabled={saving} className="btn btn-primary px-8 py-3.5 text-base">
            {saving ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
            {saving ? "Saving Order..." : "Confirm & Save Order"}
          </button>
        </div>
      </form>
    </div>
  );
}
