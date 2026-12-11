import Link from "next/link";
import { Search, Scissors, ShieldCheck, ArrowRight, Sparkles } from "lucide-react";
import { TrackOrderForm } from "@/components/track-order-form";

export default function HomePage() {
  return <main className="min-h-screen overflow-hidden bg-[#fcfbfa]">
    <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
      <Link href="/" className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-wine-700 text-white"><Scissors size={21}/></span><span><b className="block text-[15px] tracking-[.13em]">DESIGNER SHAAD</b><small className="text-xs text-stone-500">Tailoring, made personal</small></span></Link>
      <Link href="/login" className="btn btn-secondary text-sm"><ShieldCheck size={16}/> Staff sign in</Link>
    </header>
    <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.02fr_.98fr] lg:gap-16 lg:pb-28 lg:pt-20">
      <div><span className="mb-6 inline-flex items-center gap-2 rounded-full border border-wine-100 bg-wine-50 px-3 py-1.5 text-xs font-semibold tracking-wide text-wine-700"><Sparkles size={14}/> MADE TO FIT. MADE FOR YOU.</span><h1 className="max-w-2xl text-5xl font-semibold leading-[1.08] tracking-[-.045em] text-stone-900 sm:text-6xl">The perfect fit,<br/><span className="font-serif italic font-normal text-wine-700">crafted around you.</span></h1><p className="mt-6 max-w-xl text-lg leading-8 text-stone-600">From your first fitting to the final stitch, stay close to every detail of your order.</p>
        <div className="mt-10 flex flex-wrap gap-3 text-sm text-stone-600"><span className="rounded-full bg-white px-4 py-2 shadow-sm">✦ Thoughtful tailoring</span><span className="rounded-full bg-white px-4 py-2 shadow-sm">✦ Personal service</span><span className="rounded-full bg-white px-4 py-2 shadow-sm">✦ Clear order updates</span></div>
      </div>
      <div className="relative"><div className="absolute -inset-6 rounded-[36px] bg-gradient-to-br from-wine-100/70 via-transparent to-amber-100/50 blur-xl"/><div className="panel relative overflow-hidden p-6 sm:p-9"><div className="flex items-center justify-between"><div><span className="text-xs font-bold uppercase tracking-[.15em] text-wine-700">ORDER LOOKUP</span><h2 className="mt-2 text-2xl font-semibold tracking-tight">Your order, in the loop.</h2></div><span className="grid h-12 w-12 place-items-center rounded-2xl bg-wine-50 text-wine-700"><Search size={22}/></span></div><p className="mt-3 text-sm leading-6 text-stone-500">Enter the tracking code shared with you when your order was booked.</p><TrackOrderForm/><div className="mt-6 flex items-start gap-3 rounded-xl bg-sand p-4 text-sm leading-6 text-stone-600"><ShieldCheck size={18} className="mt-1 shrink-0 text-wine-700"/><p>Your private tracking code keeps your order details visible only to you.</p></div></div><div className="relative mt-5 flex items-center justify-between px-2 text-sm text-stone-500"><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500"/> Here for every fitting</span><span className="flex items-center gap-1">Discover your progress <ArrowRight size={15}/></span></div></div>
    </section>
    <footer className="border-t border-stone-200/80"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-5 py-6 text-xs text-stone-500 sm:flex-row sm:px-8"><span>© {new Date().getFullYear()} DESIGNER SHAAD</span><span>Crafted with care, stitched to last.</span></div></footer>
  </main>;
}
