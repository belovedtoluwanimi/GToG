"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { 
  ShieldCheck, 
  Building2, 
  CreditCard, 
  Mail, 
  Phone, 
  Lock, 
  ArrowLeft, 
  CheckCircle2, 
  AlertCircle,
  Zap
} from "lucide-react";

interface PayoutStudioProps {
  onBack: () => void;
  onComplete: () => void;
}

export default function PayoutStudio({ onBack, onComplete }: PayoutStudioProps) {
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [confirmAccount, setConfirmAccount] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [agreement, setAgreement] = useState(false);
  const [isSavewyse, setIsSavewyse] = useState(false);
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (accountNumber !== confirmAccount) {
      setErrorMsg("Bank account numbers do not match.");
      return;
    }

    if (!agreement) {
      setErrorMsg("You must accept the terms and bank details responsibility clause.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankName,
          accountNumber,
          emailAddress,
          phoneNumber,
          agreementAccepted: agreement,
          isSavewyse,
        }),
      });

      const json = await res.json();
      if (json.success) {
        onComplete();
      } else {
        setErrorMsg(json.error || "Failed to finalize payout details.");
      }
    } catch (err) {
      setErrorMsg("Network error verifying account details.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -30 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-4xl mx-auto p-6 text-white relative z-10"
    >
      <div className="flex items-center justify-between mb-6">
        <motion.button
          whileHover={{ x: -4 }}
          onClick={onBack}
          className="flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Event Configuration
        </motion.button>

        <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full font-mono">
          <ShieldCheck className="w-4 h-4" />
          Payout Vault Protected
        </div>
      </div>

      <div className="bg-slate-900/70 backdrop-blur-2xl border border-cyan-500/30 rounded-2xl p-8 shadow-2xl relative overflow-hidden">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/40 text-cyan-300">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-wide">Secure Your Payout</h2>
            <p className="text-xs text-slate-400">Configure bank details to receive ticket revenue settlement</p>
          </div>
        </div>

        {/* Strategic Savewyse Partner Notice */}
        <div className="mb-6 p-4 rounded-xl bg-gradient-to-r from-blue-950/80 via-slate-900 to-cyan-950/80 border border-cyan-500/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Zap className="w-5 h-5 text-cyan-400 animate-pulse" />
            <div>
              <h4 className="text-xs font-bold text-cyan-300">Savewyse Strategic Settlement Partner</h4>
              <p className="text-[10px] text-slate-400">Accelerate settlement speeds and reduce operational delays by linking Savewyse</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsSavewyse(!isSavewyse)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              isSavewyse 
                ? "bg-cyan-400 text-slate-950 shadow-lg shadow-cyan-400/20" 
                : "bg-slate-800 text-slate-400 border border-slate-700 hover:text-white"
            }`}
          >
            {isSavewyse ? "Savewyse Linked" : "Link Savewyse Account"}
          </button>
        </div>

        {errorMsg && (
          <div className="mb-6 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Bank Name *</label>
              <div className="relative">
                <Building2 className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. Zenith Bank / Guaranty Trust Bank"
                  className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-xs focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Bank Account Number *</label>
              <div className="relative">
                <CreditCard className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="0123456789"
                  className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-xs font-mono focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Confirm Account Number *</label>
              <input
                type="text"
                required
                value={confirmAccount}
                onChange={(e) => setConfirmAccount(e.target.value)}
                placeholder="Re-enter 10-digit account number"
                className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 text-xs font-mono focus:outline-none focus:border-cyan-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Notification Email *</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  placeholder="payouts@organizer.com"
                  className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-xs focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Phone Number</label>
            <div className="relative">
              <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+234 800 000 0000"
                className="w-full bg-slate-950/80 border border-slate-800 rounded-lg py-2.5 pl-10 pr-4 text-xs font-mono focus:outline-none focus:border-cyan-500 transition-colors"
              />
            </div>
          </div>

          {/* Responsibility & Liability Clause */}
          <div className="pt-4 border-t border-slate-800/80">
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={agreement}
                onChange={(e) => setAgreement(e.target.checked)}
                className="mt-0.5 rounded border-slate-700 bg-slate-950 text-cyan-500 focus:ring-cyan-500"
              />
              <span className="text-[11px] text-slate-400 group-hover:text-slate-300 transition-colors leading-relaxed">
                I understand and agree that I am solely responsible for the bank details provided. GToG is not liable for issues arising from incorrect bank account details or unreliable financial institutions.
              </span>
            </label>
          </div>

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            disabled={loading}
            type="submit"
            className="w-full py-3.5 mt-4 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-600 rounded-xl text-slate-950 font-bold text-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
          >
            {loading ? (
              <span>Locking Vault Details...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Finalize Payout Details
              </>
            )}
          </motion.button>
        </form>
      </div>
    </motion.div>
  );
}