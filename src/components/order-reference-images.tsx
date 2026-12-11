"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import { ImagePlus, LoaderCircle, LockKeyhole } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ReferenceImage = { name: string; url: string };
const bucket = "order-references";
const allowed = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;

export function OrderReferenceImages({ orderId, garmentId }: { orderId: string; garmentId: string }) {
  const [images, setImages] = useState<ReferenceImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const prefix = `${orderId}/${garmentId}`;

  const refresh = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 12, sortBy: { column: "created_at", order: "asc" } });
    if (error) { setMessage("Could not load reference photos."); setLoading(false); return; }
    const withUrls = await Promise.all((data ?? []).filter((file) => file.name && !file.name.startsWith(".")).map(async (file) => {
      const { data: signed } = await supabase.storage.from(bucket).createSignedUrl(`${prefix}/${file.name}`, 300);
      return signed?.signedUrl ? { name: file.name, url: signed.signedUrl } : null;
    }));
    setImages(withUrls.filter((file): file is ReferenceImage => Boolean(file)));
    setLoading(false);
  }, [prefix]);

  useEffect(() => { if (open) { setLoading(true); void refresh(); } }, [open, refresh]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const invalid = files.find((file) => !allowed.includes(file.type) || file.size > maxBytes);
    if (invalid) { setMessage("Use JPG, PNG or WebP images up to 5 MB each."); return; }
    if (images.length + files.length > 10) { setMessage("Up to 10 reference photos are allowed per garment."); return; }
    setUploading(true); setMessage("");
    const supabase = createClient();
    for (const file of files) {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const { error } = await supabase.storage.from(bucket).upload(`${prefix}/${crypto.randomUUID()}.${extension}`, file, { contentType: file.type, cacheControl: "3600", upsert: false });
      if (error) { setMessage("Photo upload failed. Check the connection and try again."); setUploading(false); return; }
    }
    await refresh();
    setMessage("Reference photo saved privately.");
    setUploading(false);
  }

  return <div className="mt-3 rounded-xl bg-stone-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={()=>setOpen((value)=>!value)} className="flex items-center gap-1.5 text-xs font-semibold text-stone-600"><LockKeyhole size={13}/> {open?"Hide":"Private reference photos"}</button>{open&&<label className="btn btn-secondary cursor-pointer px-2.5 py-1.5 text-xs">{uploading?<LoaderCircle size={13} className="animate-spin"/>:<ImagePlus size={13}/>} Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading} onChange={upload} className="sr-only"/></label>}</div>
    {loading&&<p className="mt-2 text-xs text-stone-400">Loading photos…</p>}
    {!loading&&images.length>0&&<div className="mt-3 flex flex-wrap gap-2">{images.map((image)=><a key={image.name} href={image.url} target="_blank" rel="noreferrer" title="Open temporary private photo link" className="block h-14 w-14 overflow-hidden rounded-lg border border-stone-200 bg-white"><img src={image.url} alt="Private garment reference" className="h-full w-full object-cover"/></a>)}</div>}
    {message&&<p role="status" className="mt-2 text-xs text-stone-500">{message}</p>}
  </div>;
}
