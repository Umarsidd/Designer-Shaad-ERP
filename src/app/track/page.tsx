"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Scissors, Search, ShieldCheck, Loader2 } from "lucide-react";

export default function PublicTrackLookupPage() {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState("");
  const [mobile, setMobile] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, mobile }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Order not found");
      } else {
        router.push(`/track/${data.trackingId}`);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-ivory-100">
      <header className="border-b border-[#ebe2d6] bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-wine-800 text-champagne-200">
              <Scissors size={18} />
            </span>
            <b className="font-serif text-base tracking-[.14em] text-wine-900">DESIGNER SHAAD</b>
          </Link>
          <span className="text-xs font-semibold uppercase tracking-widest text-champagne-700">
            Order Tracking
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-lg px-5 py-14">
        <div className="panel p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
            LIVE GARMENT STATUS
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-wine-900">
            Track Your Order
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Enter your Order ID and registered mobile number to view your live tailoring stage. No
            login or password required.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-stone-700">
              Order ID *
              <input
                required
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g. DS-2026-000001"
                className="field mt-1.5 text-sm uppercase"
              />
            </label>
            <label className="block text-xs font-semibold text-stone-700">
              Registered Mobile Number *
              <input
                required
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile number"
                className="field mt-1.5 text-sm"
              />
            </label>

            {error && (
              <p className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary w-full py-3.5 text-sm"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
              {loading ? "Verifying..." : "View Live Progress"}
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-ivory-100 p-3.5 text-xs text-stone-600">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-wine-700" />
            <span>
              Protected by Order ID + mobile verification. Only approved garment stages and
              customer-shareable photos are displayed.
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
