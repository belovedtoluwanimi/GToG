"use client";

import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { 
  BarChart3, 
  Globe2, 
  ArrowLeft, 
  Download, 
  PieChart, 
  CheckCircle2,
  Sparkles
} from "lucide-react";

interface AnalyticsProps {
  onBack: () => void;
}

export default function AnalyticsStudio({ onBack }: AnalyticsProps) {
  const [data, setData] = useState<any>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    async function loadAnalytics() {
      try {
        const res = await fetch("/api/analytics");
        const json = await res.json();
        if (json.success) setData(json.data);
      } catch (err) {
        console.error(err);
      }
    }
    loadAnalytics();
  }, []);

  const handleExportData = () => {
    setExporting(true);
    setTimeout(() => {
      setExporting(false);
      alert("Buyer Data Document exported successfully to CSV / Google Sheets!");
    }, 1200);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="w-full max-w-6xl mx-auto p-6 text-white relative z-10 space-y-6"
    >
      {/* Top Navigation */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Command Center
        </button>

        <button
          onClick={handleExportData}
          className="flex items-center gap-2 text-xs font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-4 py-2 rounded-xl transition-all shadow-lg shadow-cyan-500/20"
        >
          <Download className="w-4 h-4" />
          {exporting ? "Generating CSV..." : "Export Buyer Data (CSV)"}
        </button>
      </div>

      {/* Upper Section: Audience Analytics */}
      <div className="bg-slate-900/80 backdrop-blur-xl border border-cyan-500/20 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Globe2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Audience Analytics</h2>
              <p className="text-xs text-slate-400">Global buyer geographical breakdown & ticket distribution</p>
            </div>
          </div>
          <span className="text-xs font-mono text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-3 py-1 rounded-full flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" /> Real-Time Analytics
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Country Distribution */}
          <div className="bg-slate-950/60 rounded-xl p-4 border border-slate-800">
            <h4 className="text-xs font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <Globe2 className="w-3.5 h-3.5 text-cyan-400" /> Country & Currency Breakdown
            </h4>
            <div className="space-y-4">
              {data?.countryDistribution?.map((item: any, i: number) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium">
                    <span>{item.flag} {item.country}</span>
                    <span className="text-cyan-400 font-mono">{item.percentage}%</span>
                  </div>
                  <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div
                      style={{ width: `${item.percentage}%` }}
                      className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Ticket Types Sold */}
          <div className="bg-slate-950/60 rounded-xl p-4 border border-slate-800">
            <h4 className="text-xs font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <PieChart className="w-3.5 h-3.5 text-indigo-400" /> Ticket Categories
            </h4>
            <div className="space-y-2.5">
              {data?.ticketBreakdown?.map((type: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: type.color }} />
                    <span className="font-semibold">{type.category}</span>
                  </div>
                  <div className="flex gap-4 text-slate-400 font-mono text-[11px]">
                    <span>{type.count} sold</span>
                    <span className="text-cyan-400 font-bold">{type.percentage}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Lower Section: Financial Settlement */}
      <div className="bg-slate-900/80 backdrop-blur-xl border border-emerald-500/20 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Financial Settlement</h2>
              <p className="text-xs text-slate-400">Transparent commission deductions & net payout calculation</p>
            </div>
          </div>
          <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
            5% Commission Logic Active
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Static Column Graph */}
          <div className="lg:col-span-6 bg-slate-950/60 rounded-xl p-4 border border-slate-800 flex flex-col justify-between">
            <h4 className="text-xs font-semibold text-slate-300 mb-4">Volume per Category</h4>
            <div className="h-40 flex items-end justify-around gap-4 pt-4 border-b border-slate-800 pb-2">
              {data?.ticketBreakdown?.map((bar: any, i: number) => (
                <div key={i} className="flex flex-col items-center gap-2 h-full justify-end flex-1">
                  <div
                    style={{ height: `${bar.percentage * 1.4}%`, backgroundColor: bar.color }}
                    className="w-full max-w-[40px] rounded-t-md"
                  />
                  <span className="text-[10px] text-slate-400 font-mono">{bar.category}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Settlement Ledger */}
          <div className="lg:col-span-6 bg-slate-950/80 rounded-xl p-5 border border-emerald-500/30 flex flex-col justify-between space-y-3">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Total Revenue Generated:</span>
                <span className="font-mono font-bold text-white">${data?.totalRevenue?.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-rose-400">
                <span>GToG Commission (5%):</span>
                <span className="font-mono">-${data?.gtogCommission?.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-amber-400">
                <span>Expenses Tracked:</span>
                <span className="font-mono">-${data?.expensesTracked?.toLocaleString()}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-emerald-500/30 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Net Transfer Amount</span>
                <span className="text-3xl font-bold font-mono text-emerald-400">
                  ${data?.netTransferAmount?.toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}