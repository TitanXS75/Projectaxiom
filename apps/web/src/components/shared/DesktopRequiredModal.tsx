"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Laptop,
  Monitor,
  ShieldCheck,
  Terminal,
  X
} from "lucide-react";
import {
  DesktopOS,
  DesktopPlatformInfo,
  checkAndDownloadInstaller,
  detectUserOS,
  getOrderedDesktopPlatforms
} from "@/lib/runtime";

interface DesktopRequiredModalProps {
  isOpen: boolean;
  featureName: string;
  onClose: () => void;
  onOpenDownloads: () => void;
}

function PlatformIcon({ os, className }: { os: DesktopOS; className?: string }) {
  if (os === "macos") return <Laptop className={className} />;
  if (os === "linux") return <Terminal className={className} />;
  return <Monitor className={className} />;
}

export function DesktopRequiredModal({
  isOpen,
  featureName,
  onClose,
  onOpenDownloads
}: DesktopRequiredModalProps) {
  const detectedOS = useMemo(() => detectUserOS(), []);
  const orderedPlatforms = useMemo(() => getOrderedDesktopPlatforms(detectedOS), [detectedOS]);
  const primaryPlatform = orderedPlatforms[0];
  const otherPlatforms = orderedPlatforms.slice(1);

  const [checkingId, setCheckingId] = useState<DesktopOS | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setDownloadStatus(null);
      setCheckingId(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const handleDownload = async (platform: DesktopPlatformInfo) => {
    setCheckingId(platform.id);
    setDownloadStatus(null);
    const result = await checkAndDownloadInstaller(platform);
    setCheckingId(null);

    if (result.started) {
      setDownloadStatus({
        kind: "success",
        message: `${platform.name} (${platform.extension}) download started.`
      });
    } else {
      setDownloadStatus({
        kind: "error",
        message:
          result.error ||
          `No ${platform.name} installer is hosted yet. Check the Downloads page for build steps.`
      });
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xl flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl bg-[#161618] border border-white/15 shadow-2xl p-6 sm:p-7 flex flex-col gap-5 max-h-[90dvh] overflow-y-auto relative"
          >
            <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[360px] h-[160px] bg-[#0071e3]/20 blur-[100px] rounded-full" />

            {/* Header */}
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-[#0071e3]/15 border border-[#0071e3]/30 flex items-center justify-center text-[#0071e3] shrink-0">
                  <PlatformIcon os={primaryPlatform.id} className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                    Install Axiom Desktop
                  </h3>
                  <p className="text-xs sm:text-sm text-[#86868b] mt-1 leading-relaxed">
                    <span className="text-white font-medium">{featureName}</span> runs offline on your computer instead of a cloud server. You can explore and sign in on the website, and install the desktop app to study, chat, and upload{" "}
                    <code className="text-white bg-black/60 px-1.5 py-0.5 rounded border border-white/10 font-mono text-[11px]">
                      .rssh
                    </code>{" "}
                    packages.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/12 text-[#86868b] hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Recommended Platform Card */}
            <div className="relative z-10 p-5 rounded-2xl bg-black/50 border border-[#0071e3]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-12 w-12 rounded-2xl bg-[#0071e3]/15 border border-[#0071e3]/30 flex items-center justify-center text-[#0071e3] shrink-0">
                  <PlatformIcon os={primaryPlatform.id} className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-white">
                      {primaryPlatform.name}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#30d158]/15 text-[#30d158] border border-[#30d158]/30">
                      Detected OS
                    </span>
                  </div>
                  <p className="text-xs text-[#86868b] mt-0.5 truncate">
                    {primaryPlatform.subtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleDownload(primaryPlatform)}
                disabled={checkingId !== null}
                className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all shrink-0 disabled:opacity-60"
              >
                {checkingId === primaryPlatform.id ? (
                  <div className="h-4 w-4 border-2 border-black/20 border-t-black rounded-full animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Download {primaryPlatform.extension}</span>
              </button>
            </div>

            {/* Other Platforms */}
            <div className="relative z-10 flex flex-col gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b] px-1">
                Also available for
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {otherPlatforms.map((platform) => (
                  <button
                    key={platform.id}
                    type="button"
                    onClick={() => handleDownload(platform)}
                    disabled={checkingId !== null}
                    className="p-3.5 rounded-2xl bg-[#1c1c1e] hover:bg-[#242426] border border-white/10 hover:border-white/20 flex items-center justify-between gap-3 cursor-pointer transition-all text-left disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlatformIcon os={platform.id} className="h-4 w-4 text-[#86868b] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-white block">
                          {platform.name}
                        </span>
                        <span className="text-[11px] text-[#86868b] font-mono block">
                          {platform.extension}
                        </span>
                      </div>
                    </div>
                    {checkingId === platform.id ? (
                      <div className="h-3.5 w-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin shrink-0" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-[#0071e3] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Status Feedback */}
            {downloadStatus && (
              <div
                className={`relative z-10 p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                  downloadStatus.kind === "success"
                    ? "bg-[#30d158]/10 border-[#30d158]/30 text-[#30d158]"
                    : "bg-[#ff9f0a]/10 border-[#ff9f0a]/30 text-[#ff9f0a]"
                }`}
              >
                {downloadStatus.kind === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{downloadStatus.message}</span>
              </div>
            )}

            {/* Footer */}
            <div className="relative z-10 pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[#86868b]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#30d158]" />
                <span>100% private local AI on your device</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDownloads();
                  }}
                  className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  All Downloads
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#1c1c1e] hover:bg-[#2c2c2e] text-xs font-medium text-[#86868b] hover:text-white cursor-pointer transition-colors"
                >
                  Keep Exploring
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
