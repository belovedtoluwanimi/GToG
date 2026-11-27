import "server-only";
import { cookies } from "next/headers";

/** Queues a toast to show after the next navigation (read by <Toaster />). */
export async function flash(message: string, tone: "success" | "error" = "success") {
  // base64url so no layer (server action vs route handler cookie serialisation) re-encodes it.
  (await cookies()).set("grove_flash", Buffer.from(JSON.stringify({ message, tone })).toString("base64url"), {
    path: "/",
    maxAge: 60,
    sameSite: "lax",
    httpOnly: false,
  });
}
