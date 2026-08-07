"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

export default function CustomCursor() {
  const [mousePosition, setMousePosition] = useState({ x: -100, y: -100 });
  const [clicks, setClicks] = useState<{ id: number; x: number; y: number }[]>([]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({ x: e.clientX, y: e.clientY });
    };

    const handleMouseDown = (e: MouseEvent) => {
      const newClick = { id: Date.now(), x: e.clientX, y: e.clientY };
      setClicks((prev) => [...prev, newClick]);

      // Cleanup click ripple after animation completes
      setTimeout(() => {
        setClicks((prev) => prev.filter((c) => c.id !== newClick.id));
      }, 600);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mousedown", handleMouseDown);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {/* Main Outer Following Circle */}
      <motion.div
        className="fixed w-8 h-8 rounded-full border border-cyan-400/80 bg-cyan-500/10 backdrop-blur-[1px] -translate-x-1/2 -translate-y-1/2 shadow-[0_0_15px_rgba(0,242,254,0.4)]"
        animate={{
          x: mousePosition.x,
          y: mousePosition.y,
        }}
        transition={{
          type: "spring",
          stiffness: 500,
          damping: 28,
          mass: 0.2,
        }}
      />

      {/* Center Precise Dot */}
      <motion.div
        className="fixed w-2 h-2 rounded-full bg-cyan-300 -translate-x-1/2 -translate-y-1/2 shadow-[0_0_8px_#00F2FE]"
        animate={{
          x: mousePosition.x,
          y: mousePosition.y,
        }}
        transition={{
          type: "spring",
          stiffness: 1000,
          damping: 40,
        }}
      />

      {/* Click Response Ripple Effect */}
      <AnimatePresence>
        {clicks.map((click) => (
          <motion.span
            key={click.id}
            initial={{ scale: 0.2, opacity: 1 }}
            animate={{ scale: 2.5, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            style={{ left: click.x, top: click.y }}
            className="fixed -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full border-2 border-cyan-400 bg-cyan-500/20 shadow-[0_0_20px_#00F2FE]"
          />
        ))}
      </AnimatePresence>
    </div>
  );
}