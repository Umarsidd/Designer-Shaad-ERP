import Link from "next/link";
import { ArrowLeft, SearchX, Scissors } from "lucide-react";

export default function NotFound() {
  return <main className="grid min-h-screen place-items-center px-5"><section className="panel w-full max-w-lg p-8 text-center sm:p-10"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-wine-50 text-wine-700"><SearchX size={25}/></span><p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-wine-700">TRACKING LOOKUP</p><h1 className="mt-2 text-2xl font-semibold">We couldn’t find that order.</h1><p className="mt-3 text-sm leading-6 text-stone-500">Check the tracking ID on your booking message and try again. If you still need help, contact the studio.</p><Link href="/" className="btn btn-primary mt-6"><ArrowLeft size={16}/> Back to tracking</Link><div className="mt-8 flex items-center justify-center gap-2 border-t border-stone-100 pt-5 text-xs tracking-widest text-stone-500"><Scissors size={15}/> DESIGNER SHAAD</div></section></main>;
}
