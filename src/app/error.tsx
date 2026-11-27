"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Logo } from "@/components/brand/Logo";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const unavailable = error.message?.includes("database is not configured");
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo />
      <h1 className="mt-12 text-2xl font-semibold">{unavailable ? "Grove Ticket is temporarily unavailable" : "Something went wrong"}</h1>
      <p className="mt-2 max-w-sm text-ink-500">
        {unavailable
          ? "We can't reach our database right now. Please try again in a few minutes."
          : "This page hit an unexpected error. Nothing you did caused it. Try again, and if it keeps happening, come back a little later."}
      </p>
      {error.digest ? <p className="mt-3 font-mono text-xs text-ink-400">Reference {error.digest}</p> : null}
      <div className="mt-8 flex gap-2">
        <Button onClick={reset} icon={<RotateCcw className="size-4" />}>
          Try again
        </Button>
        <Link href="/" className={buttonClass("secondary")}>
          Home
        </Link>
      </div>
    </main>
  );
}
