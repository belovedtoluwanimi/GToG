"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { Mail, Lock, Globe, ArrowRight } from "lucide-react";

interface AuthCardProps {
  onSuccess: () => void;
}

export default function AuthCard({ onSuccess }: AuthCardProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Validate password (min 8 chars, 1 uppercase, 1 number)
    const hasMinLen = password.length >= 8;
    const hasUpper = /[A-Z]/.test(password);
    const hasNum = /[0-9]/.test(password);

    if (hasMinLen && hasUpper && hasNum) {
      onSuccess();
    } else {
      alert("Password must be at least 8 characters with a capital letter and number.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 40, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-md p-8 rounded-2xl bg-slate-900/40 backdrop-blur-xl border border-cyan-500/20 shadow-2xl shadow-cyan-950/50 text-white"
    >
      <div className="flex items-center gap-2 mb-6">
        <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
          <Globe className="w-6 h-6 animate-pulse" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-wide">GToG</h1>
          <p className="text-xs text-slate-400">Go with Grove Ticket</p>
        </div>
      </div>

      <h2 className="text-2xl font-bold mb-2">Create Account</h2>
      <p className="text-xs text-slate-400 mb-6">
        Launch events and distribute tickets worldwide.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs text-slate-300 mb-1">Email</label>
          <div className="relative">
            <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full bg-slate-950/60 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-cyan-500 transition-colors"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-300 mb-1">Password</label>
          <div className="relative">
            <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-slate-950/60 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-cyan-500 transition-colors"
            />
          </div>
          <p className="text-[10px] text-slate-500 mt-1">
            Must be at least 8 characters with a capital letter and number.
          </p>
        </div>

        <button
          type="submit"
          className="w-full mt-2 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/25"
        >
          Sign Up
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <div className="mt-6 text-center">
        <p className="text-xs text-slate-500 mb-3">Or sign up with</p>
        <div className="flex justify-center gap-3">
          {["G", "in", "X"].map((provider, i) => (
            <motion.button
              key={i}
              whileHover={{ y: -3, scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="w-10 h-10 rounded-lg bg-slate-800/50 border border-slate-700/50 flex items-center justify-center text-xs font-bold hover:border-cyan-500/50 transition-colors"
            >
              {provider}
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}