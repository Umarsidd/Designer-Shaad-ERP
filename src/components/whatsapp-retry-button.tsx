"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Loader2 } from "lucide-react";

export function WhatsAppRetryButton({ notificationId }: { notificationId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function retry() {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/whatsapp/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      const data = await res.json();
      setMsg(data.status === "sent" ? "Sent!" : data.error ?? data.status);
      router.refresh();
    } catch {
      setMsg("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={retry}
        disabled={loading}
        className="btn btn-secondary px-3 py-1.5 text-xs"
      >
        {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
        Retry
      </button>
      {msg && <span className="text-[11px] text-stone-500">{msg}</span>}
    </div>
  );
}
