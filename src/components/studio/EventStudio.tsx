"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState, useRef } from "react";
import TemplateCanvasRenderer from "@/components/templates/TemplateCanvasRenderer";
import { 
  Rocket, 
  ArrowLeft, 
  Calendar, 
  Globe, 
  MapPin, 
  Layers,
  Sparkles,
  Ticket as TicketIcon
} from "lucide-react";

interface EventStudioProps {
  onBack: () => void;
  onGoLive: (eventData: any) => void;
}

export default function EventStudio({ onBack, onGoLive }: EventStudioProps) {
  const [tab, setTab] = useState<"details" | "ticket">("details");
  const [isVirtual, setIsVirtual] = useState(true);
  const [isLaunching, setIsLaunching] = useState(false);

  // Form States
  const [eventName, setEventName] = useState("Grove Tech Summit 2026");
  const [hostName, setHostName] = useState("Grove Connect");
  const [category, setCategory] = useState("Conference");
  const [ticketType, setTicketType] = useState("Early Bird Pass");
  const [ticketPrice, setTicketPrice] = useState("50000");
  const [ticketQty, setTicketQty] = useState("50");

  // Interactive 3D Card Hover Effect
  const previewRef = useRef<HTMLDivElement>(null);
  const [rotateX, setRotateX] = useState(0);
  const [rotateY, setRotateY] = useState(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!previewRef.current) return;
    const rect = previewRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    setRotateX(-y / 15);
    setRotateY(x / 15);
  };

  const handleMouseLeave = () => {
    setRotateX(0);
    setRotateY(0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLaunching(true);
    
    setTimeout(() => {
      const payload = {
        eventName,
        hostName,
        category,
        isVirtual,
        ticketType,
        ticketPrice,
        ticketQty,
      };
      onGoLive(payload);
    }, 1200);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -30 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-6xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8 text-white relative z-10"
    >
      {/* Launch Blast Animation Overlay */}
      <AnimatePresence>
        {isLaunching && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-2xl flex flex-col items-center justify-center text-center p-4"
          >
            <motion.div
              initial={{ scale: 0.2, y: 100 }}
              animate={{ scale: [0.2, 1.2, 1], y: 0 }}
              transition={{ duration: 0.8, ease: "backOut" }}
              className="relative mb-6"
            >
              <div className="w-24 h-24 rounded-full bg-cyan-500/20 border-2 border-cyan-400 flex items-center justify-center text-cyan-400 shadow-2xl shadow-cyan-500/50">
                <Rocket className="w-12 h-12 animate-bounce" />
              </div>
              <span className="absolute -inset-2 rounded-full border border-cyan-500/40 animate-ping" />
            </motion.div>
            <h2 className="text-3xl font-bold tracking-wide">Publishing Ticket Engine...</h2>
            <p className="text-xs text-cyan-400 font-mono mt-2">Generating Unique Access Keys & Global Route Links</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Studio Header Nav */}
      <div className="lg:col-span-12 flex items-center justify-between border-b border-slate-800/80 pb-4">
        <motion.button
          whileHover={{ x: -4 }}
          onClick={onBack}
          className="flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Command Center
        </motion.button>

        <div className="flex gap-2 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800 backdrop-blur-md">
          <button
            onClick={() => setTab("details")}
            className={`relative px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === "details" ? "text-slate-950" : "text-slate-400 hover:text-white"
            }`}
          >
            {tab === "details" && (
              <motion.div
                layoutId="activeTabIndicator"
                className="absolute inset-0 bg-cyan-400 rounded-lg -z-0"
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
              />
            )}
            <span className="relative z-10">1. Event Details</span>
          </button>

          <button
            onClick={() => setTab("ticket")}
            className={`relative px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === "ticket" ? "text-slate-950" : "text-slate-400 hover:text-white"
            }`}
          >
            {tab === "ticket" && (
              <motion.div
                layoutId="activeTabIndicator"
                className="absolute inset-0 bg-cyan-400 rounded-lg -z-0"
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
              />
            )}
            <span className="relative z-10">2. Ticket Configuration</span>
          </button>
        </div>
      </div>

      {/* Main Studio Form Workspace */}
      <div className="lg:col-span-7 bg-slate-900/60 backdrop-blur-xl border border-cyan-500/20 rounded-2xl p-6 shadow-2xl relative overflow-hidden">
        <form onSubmit={handleSubmit} className="space-y-4">
          <AnimatePresence mode="wait">
            {tab === "details" ? (
              <motion.div
                key="detailsTab"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-bold">Event Details</h3>
                    <p className="text-[11px] text-slate-400">Configure core metadata for attendee ticketing</p>
                  </div>

                  {/* Physical / Virtual Spring Toggle */}
                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setIsVirtual(false)}
                      className={`px-3 py-1 rounded-md flex items-center gap-1 transition-colors ${
                        !isVirtual ? "bg-slate-800 text-cyan-400 font-semibold" : "text-slate-500"
                      }`}
                    >
                      <MapPin className="w-3 h-3" /> Physical
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsVirtual(true)}
                      className={`px-3 py-1 rounded-md flex items-center gap-1 transition-colors ${
                        isVirtual ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold" : "text-slate-500"
                      }`}
                    >
                      <Globe className="w-3 h-3" /> Virtual
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Event Name *</label>
                  <input
                    type="text"
                    required
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="e.g. Grove Tech Summit 2026"
                    className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs focus:border-cyan-500 focus:outline-none transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Host / Organizer *</label>
                    <input
                      type="text"
                      required
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      placeholder="e.g. Grove Connect"
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs focus:border-cyan-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Category *</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs focus:border-cyan-500 focus:outline-none text-slate-200 transition-colors"
                    >
                      <option value="Conference">Conference</option>
                      <option value="Webinar">Webinar</option>
                      <option value="Festival">Festival</option>
                      <option value="Workshop">Workshop</option>
                      <option value="Summit">Summit</option>
                    </select>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="button"
                  onClick={() => setTab("ticket")}
                  className="w-full py-3 mt-4 bg-slate-800 hover:bg-slate-700 text-xs font-bold rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2"
                >
                  Configure Ticket Tiers →
                </motion.button>
              </motion.div>
            ) : (
              <motion.div
                key="ticketTab"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                <div>
                  <h3 className="text-lg font-bold">Ticket Configuration</h3>
                  <p className="text-[11px] text-slate-400">Set quantities, tier pricing, and closure conditions</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Tier Name</label>
                    <input
                      type="text"
                      value={ticketType}
                      onChange={(e) => setTicketType(e.target.value)}
                      placeholder="e.g. Early Bird / VIP Pass"
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs focus:border-cyan-500 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Allocated Quantity</label>
                    <input
                      type="number"
                      value={ticketQty}
                      onChange={(e) => setTicketQty(e.target.value)}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs focus:border-cyan-500 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Price per Pass (NGN / USD)</label>
                  <input
                    type="text"
                    value={ticketPrice}
                    onChange={(e) => setTicketPrice(e.target.value)}
                    className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs focus:border-cyan-500 focus:outline-none transition-colors"
                  />
                </div>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="w-full py-3.5 mt-6 bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-600 rounded-xl text-slate-950 font-bold text-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/25"
                >
                  <Rocket className="w-4 h-4" />
                  GO LIVE NOW!
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </div>

      {/* Interactive 3D Real-Time Customer Ticket Preview */}
      <div className="lg:col-span-5 space-y-4">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-cyan-400" /> End-User Pass Output
          </span>
          <span className="text-[10px] text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Live Render
          </span>
        </div>

        {/* 3D Dynamic Card Wrapper reacting to cursor */}
        <motion.div
          ref={previewRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{
            transformStyle: "preserve-3d",
            transform: `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`,
          }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="w-full cursor-pointer"
        >
          <TemplateCanvasRenderer
            type={category}
            title={eventName || "Untitled Grove Event"}
            category={`${ticketType} • NGN ${Number(ticketPrice || 0).toLocaleString()}`}
            mockAttendee="Registered Guest"
            mockTicketCode="GTG-2026-LIVE"
          />
        </motion.div>
      </div>
    </motion.div>
  );
}