"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect } from "react";
import { 
  PlusCircle, 
  Calendar, 
  Radio, 
  Sparkles, 
  ArrowUpRight,
  LayoutGrid,
  X,
  CheckCircle2,
  Loader2,
  Users,
  Ticket,
  Clock,
  Check
} from "lucide-react";
import TemplateCanvasRenderer from "@/components/templates/TemplateCanvasRenderer";

interface Template {
  id: string;
  title: string;
  category: string;
  type: string;
  previewBg: string;
}

interface MockEvent {
  id: string;
  title: string;
  category: string;
  date: string;
  ticketsSold: number;
  totalRevenue: string;
  status: "live" | "completed";
  platformOrVenue: string;
}

interface MainDashboardProps {
  onNavigateToAddEvent: (selectedTemplateId?: string) => void;
}

// Mock Data for Previous and Live Events
const MOCK_PREVIOUS_EVENTS: MockEvent[] = [
  {
    id: "prev-1",
    title: "Grove Tech Summit 2025",
    category: "Conference",
    date: "Nov 14, 2025",
    ticketsSold: 350,
    totalRevenue: "$17,500",
    status: "completed",
    platformOrVenue: "Main Convention Center"
  },
  {
    id: "prev-2",
    title: "AI & Full-Stack Masterclass",
    category: "Workshop",
    date: "Jan 10, 2026",
    ticketsSold: 120,
    totalRevenue: "$6,000",
    status: "completed",
    platformOrVenue: "Zoom Live Stream"
  }
];

const MOCK_LIVE_EVENTS: MockEvent[] = [
  {
    id: "live-1",
    title: "Grove Global Tech Summit 2026",
    category: "Conference",
    date: "Live Now • Ends 06:00 PM",
    ticketsSold: 500,
    totalRevenue: "$15,000",
    status: "live",
    platformOrVenue: "Virtual Arena & Physical Hall"
  },
  {
    id: "live-2",
    title: "UI/UX & Motion Design Bootcamp",
    category: "Webinar",
    date: "Live Now • Day 2 of 3",
    ticketsSold: 210,
    totalRevenue: "$8,400",
    status: "live",
    platformOrVenue: "Google Meet"
  }
];

export default function MainDashboard({ onNavigateToAddEvent }: MainDashboardProps) {
  const [activeTab, setActiveTab] = useState<"add" | "previous" | "live">("add");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);

  // Fetch templates from Backend API
  useEffect(() => {
    async function fetchTemplates() {
      try {
        const res = await fetch("/api/templates");

        // Read raw text first to avoid crashing if response is empty or HTML
        const rawText = await res.text();
        if (!rawText) {
          throw new Error("Received empty response body from API");
        }

        const json = JSON.parse(rawText);
        if (json.success && Array.isArray(json.data)) {
          setTemplates(json.data);
        } else {
          console.error("API Returned Error:", json.error);
        }
      } catch (err) {
        console.error("Failed to load templates:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchTemplates();
  }, []);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8 text-white relative z-10"
    >
      {/* ================= LEFT SEGMENT: Event Management Panel ================= */}
      <div className="lg:col-span-4 bg-slate-900/60 backdrop-blur-xl border border-cyan-500/20 rounded-2xl p-6 shadow-2xl flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-wide">Command Center</h2>
              <p className="text-xs text-slate-400">Manage & Launch Events</p>
            </div>
          </div>

          <div className="space-y-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setActiveTab("add");
                onNavigateToAddEvent();
              }}
              className={`w-full p-4 rounded-xl border flex items-center justify-between text-left transition-all ${
                activeTab === "add" 
                  ? "bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border-cyan-500 text-cyan-300 shadow-lg shadow-cyan-500/10" 
                  : "bg-slate-950/40 border-slate-800 text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <PlusCircle className="w-5 h-5 text-cyan-400" />
                <div>
                  <div className="text-sm font-semibold">Add Event</div>
                  <div className="text-[11px] text-slate-400">Create & launch a new event</div>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-500" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveTab("previous")}
              className={`w-full p-4 rounded-xl border flex items-center justify-between text-left transition-all ${
                activeTab === "previous" 
                  ? "bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border-cyan-500 text-cyan-300 shadow-lg shadow-cyan-500/10" 
                  : "bg-slate-950/40 border-slate-800 text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-indigo-400" />
                <div>
                  <div className="text-sm font-semibold">Previous Events</div>
                  <div className="text-[11px] text-slate-400">View archived event history</div>
                </div>
              </div>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveTab("live")}
              className={`w-full p-4 rounded-xl border flex items-center justify-between text-left transition-all ${
                activeTab === "live" 
                  ? "bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border-cyan-500 text-cyan-300 shadow-lg shadow-cyan-500/10" 
                  : "bg-slate-950/40 border-slate-800 text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <Radio className="w-5 h-5 text-emerald-400 animate-pulse" />
                <div>
                  <div className="text-sm font-semibold">Live Events</div>
                  <div className="text-[11px] text-slate-400">Monitor active ticketing sales</div>
                </div>
              </div>
            </motion.button>
          </div>
        </div>

        <div className="mt-8 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
          <span>GToG Platform v1.0</span>
          <span className="flex items-center gap-1 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            System Ready
          </span>
        </div>
      </div>

      {/* ================= RIGHT SEGMENT: Dynamic Content Panel ================= */}
      <div className="lg:col-span-8 bg-slate-900/60 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 shadow-2xl">
        {/* Render Templates View */}
        {activeTab === "add" && (
          <>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-xl font-bold">Samples and Templates</h3>
                <p className="text-xs text-slate-400">Select a layout template to customize your event appearance</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-3 py-1.5 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                Customizable Layouts
              </div>
            </div>

            {loading ? (
              <div className="h-64 flex flex-col items-center justify-center text-slate-400 gap-3">
                <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                <p className="text-xs">Fetching dynamic templates from server...</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {templates.map((tmpl) => (
                  <motion.div
                    key={tmpl.id}
                    whileHover={{ y: -5, scale: 1.02 }}
                    onClick={() => setSelectedTemplate(tmpl)}
                    className="group cursor-pointer rounded-xl bg-slate-950/60 border border-slate-800 hover:border-cyan-500/60 p-4 transition-all hover:shadow-xl hover:shadow-cyan-950/30 flex flex-col justify-between"
                  >
                    <div>
                      <div className={`h-28 rounded-lg bg-gradient-to-br ${tmpl.previewBg} border border-slate-800 group-hover:border-cyan-500/40 flex items-center justify-center p-3 mb-3 relative overflow-hidden transition-all`}>
                        <div className="w-full h-full rounded border border-dashed border-cyan-500/30 flex flex-col items-center justify-center text-[10px] text-cyan-300 font-mono">
                          <span>{tmpl.type} Pass</span>
                        </div>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-200 group-hover:text-cyan-300 transition-colors">
                        {tmpl.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">{tmpl.category}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-cyan-400 font-medium">
                      <span>Preview & Select</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Render Previous Events View */}
        {activeTab === "previous" && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-xl font-bold">Previous Events History</h3>
                <p className="text-xs text-slate-400">Archived record of successfully hosted events</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-3 py-1.5 rounded-full font-mono">
                <Calendar className="w-3.5 h-3.5" /> Archived Log
              </div>
            </div>

            <div className="space-y-4">
              {MOCK_PREVIOUS_EVENTS.map((event) => (
                <div 
                  key={event.id}
                  className="p-5 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded">
                        {event.category}
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {event.date}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-white">{event.title}</h4>
                    <p className="text-xs text-slate-400">{event.platformOrVenue}</p>
                  </div>

                  <div className="flex items-center gap-6 border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-6 text-xs">
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Tickets Sold</span>
                      <span className="font-mono text-slate-200 font-bold flex items-center gap-1">
                        <Ticket className="w-3.5 h-3.5 text-indigo-400" /> {event.ticketsSold} Passes
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Total Revenue</span>
                      <span className="font-mono text-emerald-400 font-bold">{event.totalRevenue}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Render Live Events View */}
        {activeTab === "live" && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-xl font-bold">Active Live Events</h3>
                <p className="text-xs text-slate-400">Real-time ticketing activity and live streams</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full font-mono">
                <Radio className="w-3.5 h-3.5 animate-pulse" /> LIVE STREAMING
              </div>
            </div>

            <div className="space-y-4">
              {MOCK_LIVE_EVENTS.map((event) => (
                <div 
                  key={event.id}
                  className="p-5 rounded-xl bg-slate-950/80 border border-emerald-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg shadow-emerald-950/20"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        {event.category} • LIVE
                      </span>
                      <span className="text-xs text-emerald-400 font-mono">{event.date}</span>
                    </div>
                    <h4 className="text-base font-bold text-white">{event.title}</h4>
                    <p className="text-xs text-slate-400">{event.platformOrVenue}</p>
                  </div>

                  <div className="flex items-center gap-6 border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-6 text-xs">
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Active Sales</span>
                      <span className="font-mono text-cyan-300 font-bold flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-cyan-400" /> {event.ticketsSold} Attendees
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase">Gross Revenue</span>
                      <span className="font-mono text-emerald-400 font-bold">{event.totalRevenue}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ================= TEMPLATE LIVE PREVIEW MODAL ================= */}
      <AnimatePresence>
        {selectedTemplate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="max-w-lg w-full bg-slate-900 border border-cyan-500/30 rounded-2xl p-6 shadow-2xl text-white relative"
            >
              <button
                onClick={() => setSelectedTemplate(null)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg bg-slate-800/50"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-xs text-cyan-400 mb-2">
                <Sparkles className="w-4 h-4" />
                <span>Template Preview</span>
              </div>

              <h3 className="text-xl font-bold mb-1">{selectedTemplate.title}</h3>
              <p className="text-xs text-slate-400 mb-4">{selectedTemplate.category}</p>

              {/* Mock Banner Display */}
              <div className="mb-6">
                <TemplateCanvasRenderer 
                  type={selectedTemplate.type}
                  title={selectedTemplate.title}
                  category={selectedTemplate.category}
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setSelectedTemplate(null)}
                  className="w-1/3 py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-semibold hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    const templateId = selectedTemplate.id;
                    setSelectedTemplate(null);
                    onNavigateToAddEvent(templateId);
                  }}
                  className="w-2/3 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 text-xs font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Use This Template
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}