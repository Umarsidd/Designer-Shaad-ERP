import Link from "next/link";
import { Search, Scissors, ShieldCheck, ArrowRight, Sparkles } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden bg-ivory-100">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-wine-800 text-champagne-200 shadow-gold">
            <Scissors size={21} />
          </span>
          <span>
            <b className="block font-serif text-base tracking-[.14em] text-wine-900">
              DESIGNER SHAAD
            </b>
            <small className="text-xs text-stone-500">Bespoke Tailoring &amp; Couture</small>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/track" className="btn btn-primary text-sm">
            <Search size={15} /> Track Order
          </Link>
          <Link href="/login" className="btn btn-secondary text-sm">
            <ShieldCheck size={16} /> Admin Login
          </Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:pb-28 lg:pt-16">
        <div>
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-champagne-200 bg-champagne-50 px-3.5 py-1.5 text-xs font-bold tracking-wider text-champagne-700">
            <Sparkles size={14} /> BESPOKE TAILORING · LIVE TRACKING
          </span>
          <h1 className="max-w-2xl font-serif text-5xl font-semibold leading-[1.06] tracking-tight text-wine-900 sm:text-6xl">
            The perfect fit,
            <br />
            <span className="italic font-normal text-wine-700">crafted around you.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-stone-600">
            Stay updated at every stage of your garment—from cutting and handwork to finishing and
            delivery—with automatic WhatsApp updates and live order tracking.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/track" className="btn btn-primary px-6 py-3.5 text-sm">
              Track Your Garment <ArrowRight size={16} />
            </Link>
          </div>
        </div>

        <div className="panel border-champagne-200 bg-white p-7 sm:p-9">
          <span className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
            NO ACCOUNT NEEDED
          </span>
          <h2 className="mt-2 font-serif text-2xl font-semibold text-wine-900">
            Check your garment status in seconds.
          </h2>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            Use your Order ID (e.g. <code>DS-2026-000001</code>) and registered mobile number to
            see live production stages, approved progress photos, and download your progress card.
          </p>
          <Link href="/track" className="btn btn-gold mt-6 w-full py-3.5 text-sm">
            <Search size={16} /> Open Customer Tracking Page
          </Link>
          <div className="mt-5 flex items-start gap-3 rounded-xl bg-ivory-100 p-4 text-xs leading-5 text-stone-600">
            <ShieldCheck size={17} className="mt-0.5 shrink-0 text-wine-700" />
            <p>
              Verified by Order ID + registered mobile number. Private measurements and internal
              notes are never exposed.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#ebe2d6]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-5 py-6 text-xs text-stone-500 sm:flex-row sm:px-8">
          <span>© {new Date().getFullYear()} DESIGNER SHAAD</span>
          <span>Crafted with care, stitched to last.</span>
        </div>
      </footer>
    </main>
  );
}
