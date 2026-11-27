"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

/** Resizes to max 1600px and re-encodes as JPEG in the browser (strips metadata, keeps uploads small). */
async function prepare(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.85));
}

export function CoverUploader({ name, defaultImageId, error }: { name: string; defaultImageId: string | null; error?: string }) {
  const [imageId, setImageId] = useState(defaultImageId);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setMessage("Use a JPEG, PNG or WebP image.");
    if (file.size > 20 * 1024 * 1024) return setMessage("That image is too large (20 MB max before resizing).");
    setBusy(true);
    try {
      const blob = await prepare(file);
      const body = new FormData();
      body.append("file", blob, "cover.jpg");
      const res = await fetch("/api/images", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Upload failed. Try again.");
      setImageId(json.id);
    } catch (err) {
      setMessage(err instanceof Error && err.message !== "encode" ? err.message : "We couldn't read that image. Try another file.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={imageId ?? ""} />
      <div
        className={cn(
          "relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-ivory-50 transition-colors",
          imageId ? "border-transparent" : "border-ivory-400 hover:border-grove-500",
        )}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onFile(e.dataTransfer.files?.[0]);
        }}
      >
        {imageId ? (
          // eslint-disable-next-line @next/next/no-img-element -- preview of a freshly uploaded image
          <img src={`/api/images/${imageId}`} alt="Event cover preview" className="absolute inset-0 size-full object-cover" />
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="flex flex-col items-center gap-2 p-6 text-center text-sm text-ink-500">
            <ImagePlus className="size-7 text-ink-400" aria-hidden />
            <span>
              <span className="font-medium text-grove-700">Upload cover image</span> or drag it here
            </span>
            <span className="text-xs text-ink-400">JPEG, PNG or WebP · landscape works best (16:9)</span>
          </button>
        )}
        {busy ? (
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-ivory-50/80 text-sm font-medium">
            <Spinner className="size-4" /> Uploading…
          </div>
        ) : null}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Cover image file" />
      {imageId ? (
        <div className="flex gap-2">
          <button type="button" onClick={() => input.current?.click()} className="rounded-sm px-2 py-1 text-sm font-medium text-grove-700 hover:bg-ivory-200">
            Replace
          </button>
          <button type="button" onClick={() => setImageId(null)} className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-sm font-medium text-ink-500 hover:bg-ivory-200 hover:text-danger-600">
            <Trash2 className="size-3.5" aria-hidden /> Remove
          </button>
        </div>
      ) : (
        <p className="text-[0.8125rem] text-ink-500">Optional. Without one, we&apos;ll generate a branded cover.</p>
      )}
      {message || error ? (
        <p role="alert" className="text-[0.8125rem] text-danger-600">
          {message || error}
        </p>
      ) : null}
    </div>
  );
}
