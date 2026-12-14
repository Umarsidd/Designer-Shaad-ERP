"use client";

import { useState, useRef, useEffect } from "react";
import { Camera, RotateCcw, Check, Upload, X, Eye, Lock, Loader2 } from "lucide-react";

type SavedPhoto = {
  id: string;
  storage_path: string;
  is_customer_shareable: boolean;
  caption: string | null;
  stage_label: string | null;
  created_at: string;
  signed_url?: string | null;
};

export function LiveCameraCapture({
  orderId,
  garmentId,
  stageLabel,
  initialPhotos = [],
}: {
  orderId: string;
  garmentId?: string;
  stageLabel?: string;
  initialPhotos?: SavedPhoto[];
}) {
  const [photos, setPhotos] = useState<SavedPhoto[]>(initialPhotos);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [shareable, setShareable] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  async function openCamera() {
    setError(null);
    setCapturedBlob(null);
    setPreviewUrl(null);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      setStream(media);
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = media;
        }
      }, 50);
    } catch {
      setError("Camera permission denied or unavailable. Use 'Choose / Capture Photo' below.");
      fileInputRef.current?.click();
    }
  }

  function closeCamera() {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setCameraOpen(false);
    setCapturedBlob(null);
    setPreviewUrl(null);
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          setCapturedBlob(blob);
          setPreviewUrl(URL.createObjectURL(blob));
          stream?.getTracks().forEach((t) => t.stop());
          setStream(null);
        }
      },
      "image/jpeg",
      0.88
    );
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCapturedBlob(file);
    setPreviewUrl(URL.createObjectURL(file));
    setCameraOpen(true);
  }

  async function uploadPhoto() {
    if (!capturedBlob) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", capturedBlob, "garment-photo.jpg");
      fd.append("orderId", orderId);
      if (garmentId) fd.append("garmentId", garmentId);
      if (stageLabel) fd.append("stageLabel", stageLabel);
      if (caption.trim()) fd.append("caption", caption.trim());
      fd.append("isCustomerShareable", String(shareable));

      const res = await fetch("/api/photos/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Upload failed");
      } else {
        setPhotos((prev) => [data.photo, ...prev]);
        setCaption("");
        setShareable(false);
        closeCamera();
      }
    } catch {
      setError("Network error uploading photo");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={openCamera} className="btn btn-primary text-sm">
          <Camera size={18} /> Live Camera
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="btn btn-secondary text-xs"
        >
          <Upload size={15} /> Upload / Mobile Camera
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {error && <p className="text-xs font-medium text-rose-700">{error}</p>}

      {cameraOpen && (
        <div className="rounded-2xl border border-wine-200 bg-ivory-50 p-4">
          <div className="flex items-center justify-between pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-wine-800">
              {previewUrl ? "Preview & Confirm Photo" : "Live Camera View"}
            </span>
            <button type="button" onClick={closeCamera} className="text-stone-500 hover:text-stone-800">
              <X size={18} />
            </button>
          </div>

          {!previewUrl ? (
            <div className="space-y-3">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-80 w-full rounded-xl bg-black object-cover"
              />
              <button type="button" onClick={captureFrame} className="btn btn-gold w-full">
                <Camera size={18} /> Capture Photo
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <img
                src={previewUrl}
                alt="Captured garment preview"
                className="max-h-80 w-full rounded-xl object-contain bg-stone-100"
              />
              <input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Optional caption (e.g. Handwork completed on neckline)"
                className="field text-sm"
              />
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-2 rounded-xl border border-[#e3d9cc] bg-white px-3 py-2 text-xs font-semibold">
                  <input
                    type="radio"
                    name={`vis-${garmentId ?? orderId}`}
                    checked={!shareable}
                    onChange={() => setShareable(false)}
                  />
                  <Lock size={13} /> Internal Only
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                  <input
                    type="radio"
                    name={`vis-${garmentId ?? orderId}`}
                    checked={shareable}
                    onChange={() => setShareable(true)}
                  />
                  <Eye size={13} /> Share with Customer (Tracking &amp; WhatsApp)
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCapturedBlob(null);
                    setPreviewUrl(null);
                    openCamera();
                  }}
                  className="btn btn-secondary flex-1 text-xs"
                >
                  <RotateCcw size={14} /> Retake
                </button>
                <button
                  type="button"
                  onClick={uploadPhoto}
                  disabled={uploading}
                  className="btn btn-primary flex-1 text-xs"
                >
                  {uploading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  {uploading ? "Saving..." : "Confirm & Save Photo"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((p) => (
            <div key={p.id} className="overflow-hidden rounded-xl border border-[#ebe2d6] bg-white">
              {p.signed_url ? (
                <img src={p.signed_url} alt={p.caption ?? "Garment photo"} className="h-32 w-full object-cover" />
              ) : (
                <div className="grid h-32 place-items-center bg-ivory-100 text-xs text-stone-400">
                  Saved photo
                </div>
              )}
              <div className="p-2.5 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                    p.is_customer_shareable
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-stone-100 text-stone-600"
                  }`}
                >
                  {p.is_customer_shareable ? <Eye size={10} /> : <Lock size={10} />}
                  {p.is_customer_shareable ? "Customer Shareable" : "Internal Only"}
                </span>
                {p.caption && <p className="mt-1 truncate text-stone-700">{p.caption}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
