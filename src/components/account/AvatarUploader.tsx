"use client";

import { useRef, useState, useTransition } from "react";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/Toaster";
import { removeAvatarAction, uploadAvatarAction } from "@/lib/actions/auth";
import { initials } from "@/components/site/account-nav";

const SIZE = 512;

/** Crops the middle square, scales to 512px and re-encodes as JPEG (which also strips location data). */
async function prepare(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const out = Math.min(SIZE, side);
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background instead of black
  ctx.fillRect(0, 0, out, out);
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.88));
}

export function AvatarUploader({ name, imageId }: { name: string; imageId: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError("Use a JPEG, PNG or WebP picture.");
    if (file.size > 20 * 1024 * 1024) return setError("That picture is too large (20 MB max).");
    start(async () => {
      try {
        const body = new FormData();
        body.append("file", await prepare(file), "avatar.jpg");
        const res = await uploadAvatarAction(body);
        if (res.error) setError(res.error);
        else if (res.success) toast(res.success);
      } catch {
        setError("We couldn't read that picture. Try another one.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-5">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="group relative size-20 shrink-0 overflow-hidden rounded-full bg-grove-700 text-2xl font-semibold text-ivory-50 ring-1 ring-ivory-300"
          aria-label={imageId ? "Change profile picture" : "Add profile picture"}
        >
          {imageId ? (
            // eslint-disable-next-line @next/next/no-img-element -- small, already-resized image from our own API
            <img src={`/api/images/${imageId}`} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center">{initials(name)}</span>
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-ink-950/50 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            {pending ? <Spinner className="size-5 text-white" /> : <Camera className="size-5 text-white" aria-hidden />}
          </span>
        </button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => input.current?.click()}>
            {imageId ? "Change picture" : "Upload picture"}
          </Button>
          {imageId ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await removeAvatarAction();
                  if (res.error) setError(res.error);
                  else if (res.success) toast(res.success);
                })
              }
            >
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      <p className="text-[0.8125rem] text-ink-500">Square pictures work best. We crop to the middle.</p>
      {error ? <FormMessage>{error}</FormMessage> : null}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}
