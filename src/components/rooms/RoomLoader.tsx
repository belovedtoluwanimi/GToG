"use client";

import dynamic from "next/dynamic";

/** The room only runs in the browser (camera, mic, WebRTC), so it's never server-rendered. */
export const RoomLoader = dynamic(() => import("./EventRoom"), {
  ssr: false,
  loading: () => <div className="h-dvh bg-ink-950" aria-hidden />,
});
