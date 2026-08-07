import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const TEMPLATES = [
  { id: "1", title: "Conference Template", category: "Conference Later", type: "Conference", previewBg: "from-blue-600/30 to-indigo-900/40" },
  { id: "2", title: "Webinar Series", category: "Seminar Template", type: "Webinar", previewBg: "from-cyan-600/30 to-blue-900/40" },
  { id: "3", title: "Festival Pass Design", category: "Sedirut Pass", type: "Festival", previewBg: "from-purple-600/30 to-pink-900/40" },
  { id: "4", title: "Workshop Layout", category: "Seminar Template", type: "Workshop", previewBg: "from-emerald-600/30 to-teal-900/40" },
  { id: "5", title: "Live Streaming Pass", category: "Conlesfee faddr", type: "Virtual", previewBg: "from-amber-600/30 to-orange-900/40" },
  { id: "6", title: "V.I.P Summit Pass", category: "Pesrinal Soalgn", type: "Summit", previewBg: "from-rose-600/30 to-red-900/40" },
];

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    // Check if Supabase keys exist before attempting query
    if (supabaseUrl && supabaseKey) {
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data, error } = await supabase.from("templates").select("*");

      if (!error && data && data.length > 0) {
        return NextResponse.json({ success: true, data }, { status: 200 });
      }

      if (error) {
        console.warn("Supabase query failed, falling back to static templates:", error.message);
      }
    }

    // Fall back to static TEMPLATES array if DB returns empty or fails
    return NextResponse.json({ success: true, data: TEMPLATES }, { status: 200 });
  } catch (err: any) {
    console.error("API Error, serving fallback templates:", err);
    return NextResponse.json({ success: true, data: TEMPLATES }, { status: 200 });
  }
}