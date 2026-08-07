"use client";

import { useState } from "react";
import FlightMapCanvas from "@/components/canvas/FlightMapCanvas";
import AuthCard from "@/components/auth/AuthCard";
import MainDashboard from "@/components/dashboard/MainDashboard";
import EventStudio from "@/components/studio/EventStudio";
import PayoutStudio from "@/components/payout/PayoutStudio";
import AnalyticsStudio from "@/components/analytics/AnalyticsStudio";

export default function Home() {
  const [act, setAct] = useState<number>(1); // 1: Auth, 2: Dashboard, 3: Event Studio, 4: Payout, 5: Analytics

  return (
    <main className="relative min-h-screen w-full flex items-center justify-center p-4 overflow-hidden bg-[#0A0D14]">
      <FlightMapCanvas act={act} />

      {act === 1 && <AuthCard onSuccess={() => setAct(2)} />}

      {act === 2 && (
        <MainDashboard onNavigateToAddEvent={() => setAct(3)} />
      )}

      {act === 3 && (
        <EventStudio 
          onBack={() => setAct(2)}
          onGoLive={() => setAct(4)} 
        />
      )}

      {act === 4 && (
        <PayoutStudio 
          onBack={() => setAct(3)}
          onComplete={() => setAct(5)}
        />
      )}

      {act === 5 && (
        <AnalyticsStudio 
          onBack={() => setAct(2)}
        />
      )}
    </main>
  );
}