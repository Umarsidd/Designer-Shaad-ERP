"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SetupPasswordForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password")??"");
    const confirm = String(form.get("confirm")??"");
    if (password.length < 12) { setError("Use at least 12 characters."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true); setError("");
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) { setError(updateError.message); setBusy(false); return; }
    router.replace("/dashboard"); router.refresh();
  }
  return <form onSubmit={submit} className="mt-6 space-y-4"><label className="block text-sm font-medium">New password<input name="password" type="password" autoComplete="new-password" minLength={12} required className="field mt-1.5"/></label><label className="block text-sm font-medium">Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={12} required className="field mt-1.5"/></label>{error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button disabled={busy} className="btn btn-primary w-full">{busy?"Saving…":"Set password"}</button></form>;
}
