"use client";
import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
export function TrackOrderForm() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = code.trim();
    if (!clean) return;
    setBusy(true);
    router.push(`/track/${encodeURIComponent(clean)}`);
  }
  return <form onSubmit={submit} className="mt-7"><label htmlFor="tracking-code" className="mb-2 block text-sm font-semibold text-stone-700">Tracking ID</label><div className="flex flex-col gap-3 sm:flex-row"><input id="tracking-code" required autoComplete="off" value={code} onChange={e=>setCode(e.target.value)} placeholder="e.g. DS-7F2A91C4" className="field min-h-12 flex-1"/><button disabled={busy} className="btn btn-primary min-h-12 px-5">{busy?<LoaderCircle className="animate-spin" size={17}/>:<>Track order <ArrowRight size={17}/></>}</button></div></form>;
}
