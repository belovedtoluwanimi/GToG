import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { images } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { appUrl } from "@/lib/config";
import { sniffImage } from "@/lib/image-sniff";

const MAX_BYTES = 4 * 1024 * 1024;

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
  const contentType = sniffImage(data);
  if (!contentType) return NextResponse.json({ error: "Use a JPEG, PNG or WebP image." }, { status: 415 });

  const [img] = await getDb()
    .insert(images)
    .values({ ownerId: user.id, contentType, byteSize: data.length, data })
    .returning({ id: images.id });
  return NextResponse.json({ id: img.id, url: `/api/images/${img.id}` }, { status: 201 });
}
