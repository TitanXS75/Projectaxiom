"use client";

import React, { useMemo, useState } from "react";
import { Download, Monitor, Laptop, CheckCircle2, Shield, HardDrive, Terminal, Info, AlertCircle } from "lucide-react";
import { AxiomLogo } from "./AxiomLogo";
import { AxiomFooter } from "./AxiomFooter";
import {
  DesktopOS,
  DesktopPlatformInfo,
  checkAndDownloadInstaller,
  detectUserOS,
  getOrderedDesktopPlatforms
} from "@/lib/runtime";

interface DownloadScreenProps {
  onBack: () => void;
  onStart: () => void;
  onHowItWorks?: () => void;
  onOpenAdminErp?: () => void;
}

function PlatformIcon({ os, className }: { os: DesktopOS; className?: string }) {
  if (os === "macos") return <Laptop className={className} />;
  if (os === "linux") return <Terminal className={className} />;
  return <Monitor className={className} />;
}

export function DownloadScreen({ onBack, onStart, onHowItWorks, onOpenAdminErp }: DownloadScreenProps) {
  const detectedOS = useMemo(() => detectUserOS(), []);
  const orderedPlatforms = useMemo(() => getOrderedDesktopPlatforms(detectedOS), [detectedOS]);
  const primaryPlatform = orderedPlatforms[0];
  const secondaryPlatforms = orderedPlatforms.slice(1);

  const [checkingId, setCheckingId] = useState<DesktopOS | null>(null);
  const [downloadReadyId, setDownloadReadyId] = useState<DesktopOS | null>(null);
  const [installerError, setInstallerError] = useState<string | null>(null);

  const handleStartDownload = async (platform: DesktopPlatformInfo) => {
    setCheckingId(platform.id);
    setDownloadReadyId(null);
    setInstallerError(null);

    const result = await checkAndDownloadInstaller(platform);
    setCheckingId(null);

    if (result.started) {
      setDownloadReadyId(platform.id);
    } else if (result.error) {
      setInstallerError(result.error);
    }
  };

  return (
    <div className="min-h-screen w-full bg-black text-[#f5f5f7] flex flex-col justify-between pt-6 relative overflow-x-hidden antialiased selection:bg-[#0071e3] selection:text-white">
      {/* Ambient background glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[450px] bg-[#0071e3]/15 blur-[160px] rounded-full" />
      <div className="pointer-events-none absolute bottom-10 right-10 w-[600px] h-[350px] bg-[#30d158]/08 blur-[150px] rounded-full" />
      <div className="pointer-events-none absolute top-1/2 left-10 w-[500px] h-[350px] bg-[#8b5cf6]/08 blur-[150px] rounded-full" />

      <div className="w-full px-4 sm:px-10 lg:px-16 relative z-10 flex flex-col flex-1">
      {/* Top Header - Expanded Full Width */}
      <header className="w-full max-w-[1440px] mx-auto flex items-center justify-between gap-2 z-10 pb-6 border-b border-white/[0.08]">
        <button
          onClick={onBack}
          className="px-3.5 sm:px-4 py-2 rounded-full bg-white/[0.06] border border-white/10 hover:bg-white/12 text-xs sm:text-sm font-semibold text-[#86868b] hover:text-white transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-[0.98] shrink-0"
        >
          Back to Home
        </button>

        <div className="hidden sm:flex items-center gap-2.5 min-w-0">
          <AxiomLogo className="h-7 w-7 flex-shrink-0" />
          <span className="text-base font-bold tracking-tight text-white truncate">AXIOM DESKTOP</span>
        </div>

        <button
          onClick={onStart}
          className="px-4 sm:px-6 py-2 sm:py-2.5 rounded-full bg-white text-black text-xs sm:text-sm font-semibold shadow-lg hover:bg-neutral-200 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shrink-0"
        >
          Open Web App
        </button>
      </header>

      {/* Main Content Area - Expanded Full Width */}
      <main className="w-full max-w-[1440px] mx-auto py-8 z-10 flex flex-col gap-8 flex-1">
        {/* Title */}
        <div className="text-center max-w-4xl mx-auto">
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white leading-tight">
            Download Axiom for Desktop
          </h1>
          <p className="text-xs sm:text-sm md:text-base text-[#86868b] mt-3 leading-relaxed max-w-3xl mx-auto">
            Available for Windows, macOS, and Linux. Run local AI tutoring, chat offline, and open{" "}
            <code className="text-white bg-[#1c1c1e] px-2 py-0.5 rounded font-mono text-xs border border-white/10">
              .rssh
            </code>{" "}
            course packages directly on your laptop with zero cloud AI server required.
          </p>
        </div>

        {/* Primary Download Card (Recommended for Visitor's OS) */}
        <div className="apple-card p-5 sm:p-10 rounded-3xl border border-[#0071e3]/35 shadow-2xl flex flex-col gap-5 w-full">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-6 sm:gap-8 w-full">
            <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-4 sm:gap-6">
              <div className="h-16 w-16 sm:h-24 sm:w-24 rounded-2xl sm:rounded-3xl bg-[#1c1c1e] border border-[#0071e3]/30 flex items-center justify-center text-[#0071e3] shadow-inner shrink-0">
                <PlatformIcon os={primaryPlatform.id} className="h-8 w-8 sm:h-12 sm:w-12" />
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  <h3 className="text-xl sm:text-3xl font-bold text-white tracking-tight">
                    {primaryPlatform.name} Installer ({primaryPlatform.extension})
                  </h3>
                  <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#30d158]/20 text-[#30d158] border border-[#30d158]/30">
                    Recommended for Your OS
                  </span>
                </div>
                <p className="text-xs sm:text-base text-[#86868b] mt-1.5">
                  {primaryPlatform.subtitle} • Standalone Electron Package
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 sm:gap-3 mt-2.5 sm:mt-3 text-xs sm:text-sm text-[#86868b] font-mono">
                  <span>{primaryPlatform.fileName}</span>
                  <span>•</span>
                  <span>Build: {primaryPlatform.buildCommand}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center lg:items-end gap-2.5 w-full lg:w-auto shrink-0">
              <button
                onClick={() => handleStartDownload(primaryPlatform)}
                disabled={checkingId !== null}
                className="w-full sm:w-auto px-10 py-4 rounded-full bg-white text-black text-base font-semibold shadow-xl hover:bg-neutral-200 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-3 disabled:opacity-60"
              >
                {checkingId === primaryPlatform.id ? (
                  <>
                    <div className="h-5 w-5 border-2 border-black/20 border-t-black rounded-full animate-spin" />
                    <span>Checking Artifact...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-5 w-5" />
                    <span>Download {primaryPlatform.extension}</span>
                  </>
                )}
              </button>

              {primaryPlatform.altDownloadUrl && primaryPlatform.altLabel && (
                <a
                  href={primaryPlatform.altDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#86868b] hover:text-white underline underline-offset-4 transition-colors mt-0.5"
                >
                  Or download {primaryPlatform.altLabel}
                </a>
              )}

              {downloadReadyId === primaryPlatform.id && (
                <span className="text-xs text-[#30d158] font-medium flex items-center gap-1.5 mt-1">
                  <CheckCircle2 className="h-4 w-4" /> Installer download started.
                </span>
              )}
            </div>
          </div>

          {installerError && (
            <div className="p-4 rounded-2xl bg-[#ff9f0a]/10 border border-[#ff9f0a]/30 text-[#ff9f0a] text-xs sm:text-sm flex items-start gap-3">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{installerError}</span>
            </div>
          )}
        </div>

        {/* Other Operating Systems */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 w-full">
          {secondaryPlatforms.map((platform) => (
            <div
              key={platform.id}
              className="p-6 rounded-3xl bg-[#161618] border border-white/[0.08] hover:border-white/20 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xl"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-14 w-14 rounded-2xl bg-black/60 border border-white/10 flex items-center justify-center text-[#0071e3] shrink-0">
                  <PlatformIcon os={platform.id} className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-lg font-bold text-white">
                    {platform.name} ({platform.extension})
                  </h4>
                  <p className="text-xs text-[#86868b] mt-0.5">
                    {platform.subtitle}
                  </p>
                  <p className="text-[11px] text-[#86868b] font-mono mt-1 truncate">
                    {platform.buildCommand}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
                <button
                  onClick={() => handleStartDownload(platform)}
                  disabled={checkingId !== null}
                  className="px-6 py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  {checkingId === platform.id ? (
                    <div className="h-4 w-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>Download {platform.extension}</span>
                </button>
                {platform.altDownloadUrl && platform.altLabel && (
                  <a
                    href={platform.altDownloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-[#86868b] hover:text-white underline underline-offset-4 text-center sm:text-right transition-colors"
                  >
                    {platform.altLabel}
                  </a>
                )}
                {downloadReadyId === platform.id && (
                  <span className="text-[11px] text-[#30d158] flex items-center justify-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Download started
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Feature Grid - Expanded Full Width */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 w-full text-left">
          <div className="p-6 rounded-3xl bg-[#161618] border border-white/[0.08] flex flex-col justify-between shadow-xl">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="h-10 w-10 rounded-2xl bg-[#0071e3]/10 border border-[#0071e3]/20 flex items-center justify-center text-[#0071e3]">
                  <Shield className="h-5 w-5" />
                </div>
                <h4 className="text-base font-bold text-white">100% Offline Runtime</h4>
              </div>
              <p className="text-xs sm:text-sm text-[#86868b] leading-relaxed">
                No internet connection required. Runs models locally through embedded Ollama engine without data leaks.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-white/[0.06] text-xs font-mono text-[#0071e3]">
              Private • Air-Gapped
            </div>
          </div>

          <div className="p-6 rounded-3xl bg-[#161618] border border-white/[0.08] flex flex-col justify-between shadow-xl">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="h-10 w-10 rounded-2xl bg-[#30d158]/10 border border-[#30d158]/20 flex items-center justify-center text-[#30d158]">
                  <HardDrive className="h-5 w-5" />
                </div>
                <h4 className="text-base font-bold text-white">.rssh File Association</h4>
              </div>
              <p className="text-xs sm:text-sm text-[#86868b] leading-relaxed">
                Double-click any .rssh course package file to instantly mount and open syllabus workspaces on desktop.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-white/[0.06] text-xs font-mono text-[#30d158]">
              Instant Syllabus Mount
            </div>
          </div>

          <div className="p-6 rounded-3xl bg-[#161618] border border-white/[0.08] flex flex-col justify-between shadow-xl">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="h-10 w-10 rounded-2xl bg-[#ff9f0a]/10 border border-[#ff9f0a]/20 flex items-center justify-center text-[#ff9f0a]">
                  <Terminal className="h-5 w-5" />
                </div>
                <h4 className="text-base font-bold text-white">Hardware Accelerated</h4>
              </div>
              <p className="text-xs sm:text-sm text-[#86868b] leading-relaxed">
                Auto-detects Apple Silicon Metal, NVIDIA CUDA, AMD ROCm, or CPU fallback for responsive local inference.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-white/[0.06] text-xs font-mono text-[#ff9f0a]">
              Cross-Platform GPU Pipeline
            </div>
          </div>
        </div>

        {/* System Requirements for Selected/Detected OS */}
        <div className="p-6 sm:p-7 rounded-3xl bg-[#121214] border border-white/[0.08] w-full text-xs sm:text-sm shadow-xl">
          <div className="flex items-center gap-2 mb-4">
            <Info className="h-4 w-4 text-[#0071e3]" />
            <span className="font-bold text-white text-xs sm:text-sm uppercase tracking-wider">
              System Requirements ({primaryPlatform.name})
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-[#86868b]">
            <div className="p-4 rounded-2xl bg-black/50 border border-white/[0.04]">
              <span className="block text-[11px] uppercase font-bold text-[#86868b] mb-1">OS</span>
              <span className="font-medium text-white text-sm">{primaryPlatform.requirements.os}</span>
            </div>
            <div className="p-4 rounded-2xl bg-black/50 border border-white/[0.04]">
              <span className="block text-[11px] uppercase font-bold text-[#86868b] mb-1">RAM</span>
              <span className="font-medium text-white text-sm">{primaryPlatform.requirements.ram}</span>
            </div>
            <div className="p-4 rounded-2xl bg-black/50 border border-white/[0.04]">
              <span className="block text-[11px] uppercase font-bold text-[#86868b] mb-1">Storage</span>
              <span className="font-medium text-white text-sm">{primaryPlatform.requirements.storage}</span>
            </div>
            <div className="p-4 rounded-2xl bg-black/50 border border-white/[0.04]">
              <span className="block text-[11px] uppercase font-bold text-[#86868b] mb-1">Processor</span>
              <span className="font-medium text-white text-sm">{primaryPlatform.requirements.cpu}</span>
            </div>
          </div>
        </div>
      </main>
      </div>

      {/* Full-Bleed Cropped Axiom Wordmark */}
      <AxiomFooter
        showDetails={false}
        wordmark="Axiom"
        wordmarkUppercase={false}
        onStart={onStart}
        onHowItWorks={onHowItWorks}
        onDownloadExe={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        onOpenAdminErp={onOpenAdminErp}
      />
    </div>
  );
}
