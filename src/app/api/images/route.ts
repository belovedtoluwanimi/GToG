import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { images } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { appUrl } from "@/lib/config";

const MAX_BYTES = 4 * 1024 * 1024;

function sniff(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    const o = new URL(origin);
    return o.host === host || o.origin === appUrl();
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload images." }, { status: 401 });
  if (!user.organizerName) return NextResponse.json({ error: "Only organizers can upload event artwork." }, { status: 403 });
  if (!(await rateLimit(`upload:${user.id}`, 40, 3600))) {
    return NextResponse.json({ error: "Upload limit reached. Try again later." }, { status: 429 });
  }

  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("file");
    file = f instanceof File ? f : null;
  } catch {
    return NextResponse.json({ error: "The upload was malformed." }, { status: 400 });
  }
  if (!file) return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Images must be under 4 MB." }, { status: 413 });

  const data = Buffer.from(await file.arrayBuffer());
  const contentType = sniff(data);
  if (!contentType) return NextResponse.json({ error: "Use a JPEG, PNG or WebP image." }, { status: 415 });

  const [img] = await getDb()
    .insert(images)
    .values({ ownerId: user.id, contentType, byteSize: data.length, data })
    .returning({ id: images.id });
  return NextResponse.json({ id: img.id, url: `/api/images/${img.id}` }, { status: 201 });
}
