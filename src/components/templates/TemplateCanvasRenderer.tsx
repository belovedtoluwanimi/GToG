"use client";

import { motion } from "framer-motion";
import { Sparkles, Calendar, MapPin, Globe, QrCode, CheckCircle2, Ticket } from "lucide-react";

interface TemplateProps {
  type: string;
  title?: string;
  category?: string;
  mockAttendee?: string;
  mockTicketCode?: string;
}

export default function TemplateCanvasRenderer({
  type,
  title = "Grove Global Tech Summit 2026",
  category = "Main Arena Pass",
  mockAttendee = "Alex Turner",
  mockTicketCode = "GTG-8820-X9",
}: TemplateProps) {
  const renderCustomerTicket = () => {
    switch (type.toLowerCase()) {
      case "conference":
        return (
          <div className="w-full bg-slate-950 border border-blue-500/40 rounded-2xl overflow-hidden shadow-2xl text-white">
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 p-5 border-b border-blue-500/30 flex justify-between items-start">
              <div>
                <span className="text-[10px] font-mono bg-blue-500/20 text-blue-300 border border-blue-500/40 px-2 py-0.5 rounded uppercase tracking-wider">
                  Official Conference Ticket
                </span>
                <h3 className="text-xl font-bold mt-2 tracking-wide">{title}</h3>
                <p className="text-xs text-blue-200/80">{category}</p>
              </div>
              <div className="text-right font-mono text-xs text-blue-400">
                <span>SEAT: A-104</span>
              </div>
            </div>

            <div className="p-5 grid grid-cols-12 gap-4 bg-slate-900/90 backdrop-blur-md">
              <div className="col-span-8 space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase">Attendee</span>
                    <span className="font-semibold text-slate-100">{mockAttendee}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase">Date & Time</span>
                    <span className="font-semibold text-slate-100 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-blue-400" /> Oct 24, 09:00 AM
                    </span>
                  </div>
                </div>

                <div className="text-xs pt-2 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-slate-400 text-[10px]">Access Key:</span>
                  <span className="font-mono text-blue-300 bg-blue-950/80 px-2 py-0.5 rounded border border-blue-800">
                    {mockTicketCode}
                  </span>
                </div>
              </div>

              <div className="col-span-4 border-l border-dashed border-slate-800 pl-4 flex flex-col items-center justify-center text-center">
                <QrCode className="w-14 h-14 text-blue-400 mb-1" />
                <span className="text-[9px] font-mono text-slate-400">SCAN AT GATE</span>
              </div>
            </div>
          </div>
        );

      case "webinar":
        return (
          <div className="w-full bg-slate-950 border border-cyan-500/40 rounded-2xl overflow-hidden shadow-2xl text-white">
            <div className="bg-gradient-to-r from-cyan-950 via-slate-900 to-blue-950 p-5 border-b border-cyan-500/30 flex justify-between items-center">
              <div>
                <span className="text-[10px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-2 py-0.5 rounded flex items-center gap-1 w-max">
                  <Globe className="w-3 h-3" /> Virtual Access Pass
                </span>
                <h3 className="text-xl font-bold mt-2">{title}</h3>
              </div>
              <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-lg shadow-cyan-400/50" />
            </div>

            <div className="p-5 space-y-4 bg-slate-900/90">
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase">Registered User</span>
                  <span className="font-semibold text-slate-100">{mockAttendee}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase">Streaming Platform</span>
                  <span className="font-semibold text-cyan-300">Zoom Live Room</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-cyan-500/30 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block">Personal Direct Link</span>
                  <span className="text-xs font-mono text-cyan-400">https://gtog.live/room/{mockTicketCode}</span>
                </div>
                <CheckCircle2 className="w-5 h-5 text-cyan-400" />
              </div>
            </div>
          </div>
        );

      case "festival":
        return (
          <div className="w-full bg-slate-950 border border-purple-500/50 rounded-2xl overflow-hidden shadow-2xl text-white">
            <div className="bg-gradient-to-r from-purple-900 via-pink-900 to-slate-950 p-5 border-b border-purple-500/30 flex justify-between items-start">
              <div>
                <span className="text-[10px] font-mono bg-purple-500/20 text-purple-300 border border-purple-500/40 px-2 py-0.5 rounded uppercase">
                  VIP Festival Wristband Pass
                </span>
                <h3 className="text-xl font-bold mt-1 text-pink-200">{title}</h3>
              </div>
              <Ticket className="w-6 h-6 text-pink-400" />
            </div>

            <div className="p-5 grid grid-cols-12 gap-4 bg-slate-900/90">
              <div className="col-span-8 space-y-2 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">TICKET HOLDER</span>
                  <span className="font-bold text-slate-100">{mockAttendee}</span>
                </div>
                <div className="flex gap-4">
                  <div>
                    <span className="text-[10px] text-slate-400 block">STAGE</span>
                    <span className="text-purple-300 font-semibold">Main Stage VIP</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">PASS ID</span>
                    <span className="font-mono text-pink-300">{mockTicketCode}</span>
                  </div>
                </div>
              </div>

              <div className="col-span-4 border-l-2 border-dashed border-purple-500/40 pl-3 flex flex-col items-center justify-center">
                <QrCode className="w-12 h-12 text-pink-400" />
                <span className="text-[8px] font-mono text-slate-400 mt-1">FAST PASS</span>
              </div>
            </div>
          </div>
        );

      case "workshop":
        return (
          <div className="w-full bg-slate-950 border border-emerald-500/40 rounded-2xl overflow-hidden shadow-2xl text-white">
            <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 p-5 border-b border-emerald-500/30 flex justify-between items-center">
              <div>
                <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded">
                  Practical Lab Voucher
                </span>
                <h3 className="text-xl font-bold mt-1">{title}</h3>
              </div>
              <span className="text-xs font-mono text-emerald-400 border border-emerald-500/30 px-2 py-1 rounded bg-slate-950">
                CONFIRMED
              </span>
            </div>

            <div className="p-5 space-y-3 bg-slate-900/90 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 block">STUDENT / ATTENDEE</span>
                  <span className="font-semibold text-slate-100">{mockAttendee}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">LAB REPO ACCESS</span>
                  <span className="font-mono text-emerald-300">{mockTicketCode}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-[11px] text-slate-400">
                <span>Includes Source Materials + Certificate</span>
                <Sparkles className="w-4 h-4 text-emerald-400" />
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="w-full bg-slate-950 border border-amber-500/40 rounded-2xl overflow-hidden shadow-2xl text-white">
            <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-orange-950 p-5 border-b border-amber-500/30 flex justify-between items-center">
              <div>
                <span className="text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded uppercase">
                  Executive All-Access Pass
                </span>
                <h3 className="text-xl font-bold mt-1">{title}</h3>
              </div>
              <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
            </div>

            <div className="p-5 grid grid-cols-12 gap-4 bg-slate-900/90">
              <div className="col-span-8 space-y-2 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">VIP GUEST</span>
                  <span className="font-bold text-slate-100">{mockAttendee}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">LOUNGE CODE</span>
                  <span className="font-mono text-amber-300">{mockTicketCode}</span>
                </div>
              </div>

              <div className="col-span-4 border-l border-amber-500/30 pl-3 flex flex-col items-center justify-center">
                <QrCode className="w-12 h-12 text-amber-400" />
                <span className="text-[8px] font-mono text-slate-400 mt-1">VIP ENTRY</span>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full"
    >
      {renderCustomerTicket()}
    </motion.div>
  );
}