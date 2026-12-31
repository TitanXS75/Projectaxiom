export type DesktopOS = "windows" | "macos" | "linux";

export interface DesktopPlatformInfo {
  id: DesktopOS;
  name: string;
  shortLabel: string;
  extension: string;
  fileName: string;
  downloadUrl: string;
  isExternalUrl: boolean;
  altLabel?: string;
  altDownloadUrl?: string;
  subtitle: string;
  buildCommand: string;
  requirements: {
    os: string;
    ram: string;
    storage: string;
    cpu: string;
  };
}

export const GITHUB_RELEASES_BASE_URL =
  "https://github.com/TitanXS75/Projectaxiom/releases/latest/download";

export const PUBLIC_APP_URL = (
  ((import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_APP_URL ||
    "https://projectaxiom.vercel.app")
)
  .trim()
  .replace(/\/+$/, "");

interface DesktopBridge {
  isElectron?: boolean;
}

/**
 * Returns true only when running inside the packaged/dev Electron desktop app.
 * On normal web browsers this returns false because there is no local FastAPI/Ollama daemon.
 */
export function isDesktopApp(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as Window & {
    axiomDesktop?: DesktopBridge;
    electronAPI?: DesktopBridge;
  };
  return Boolean(win.axiomDesktop?.isElectron || win.electronAPI?.isElectron);
}

/**
 * Detects the visitor's operating system so downloads match their machine.
 */
export function detectUserOS(): DesktopOS {
  if (typeof navigator === "undefined") return "windows";
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform = (nav.userAgentData?.platform || nav.platform || "").toLowerCase();
  const ua = (nav.userAgent || "").toLowerCase();
  const combined = `${platform} ${ua}`;

  if (combined.includes("mac") || combined.includes("darwin")) {
    return "macos";
  }
  if (combined.includes("linux") || combined.includes("x11") || combined.includes("cros")) {
    if (!combined.includes("android")) {
      return "linux";
    }
  }
  return "windows";
}

function resolveDownloadTarget(envValue: unknown, defaultUrl: string): {
  url: string;
  isExternal: boolean;
} {
  if (typeof envValue === "string" && envValue.trim()) {
    const trimmed = envValue.trim();
    return {
      url: trimmed,
      isExternal: /^https?:\/\//i.test(trimmed)
    };
  }
  return {
    url: defaultUrl,
    isExternal: /^https?:\/\//i.test(defaultUrl)
  };
}

export function getDesktopPlatforms(): DesktopPlatformInfo[] {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env || {};

  const winTarget = resolveDownloadTarget(
    env.VITE_DOWNLOAD_WIN_URL,
    `${GITHUB_RELEASES_BASE_URL}/Axiom-Windows-x64-Setup.exe`
  );
  const macTarget = resolveDownloadTarget(
    env.VITE_DOWNLOAD_MAC_URL,
    `${GITHUB_RELEASES_BASE_URL}/Axiom-macOS-arm64.dmg`
  );
  const linuxTarget = resolveDownloadTarget(
    env.VITE_DOWNLOAD_LINUX_URL,
    `${GITHUB_RELEASES_BASE_URL}/Axiom-Linux-x64.AppImage`
  );

  return [
    {
      id: "windows",
      name: "Windows",
      shortLabel: "Windows (.exe)",
      extension: ".exe",
      fileName: "Axiom-Windows-x64-Setup.exe",
      downloadUrl: winTarget.url,
      isExternalUrl: winTarget.isExternal,
      altLabel: "Portable (.zip)",
      altDownloadUrl: `${GITHUB_RELEASES_BASE_URL}/Axiom-Windows-x64-Portable.zip`,
      subtitle: "Windows 10 & 11 (64-bit) • NSIS Installer",
      buildCommand: "npm run pack:win --workspace=apps/desktop",
      requirements: {
        os: "Windows 10 / 11 64-bit",
        ram: "8 GB min (16 GB rec)",
        storage: "2.5 GB free space",
        cpu: "Intel i5 / Ryzen 5+"
      }
    },
    {
      id: "macos",
      name: "macOS",
      shortLabel: "macOS (.dmg)",
      extension: ".dmg",
      fileName: "Axiom-macOS-arm64.dmg",
      downloadUrl: macTarget.url,
      isExternalUrl: macTarget.isExternal,
      altLabel: "Intel x64 (.dmg)",
      altDownloadUrl: `${GITHUB_RELEASES_BASE_URL}/Axiom-macOS-x64.dmg`,
      subtitle: "macOS 12+ • Apple Silicon (default) & Intel",
      buildCommand: "npm run pack:mac --workspace=apps/desktop",
      requirements: {
        os: "macOS 12 Monterey or newer",
        ram: "8 GB min (16 GB rec)",
        storage: "2.5 GB free space",
        cpu: "Apple M1+ or Intel x64"
      }
    },
    {
      id: "linux",
      name: "Linux",
      shortLabel: "Linux (.AppImage)",
      extension: ".AppImage",
      fileName: "Axiom-Linux-x64.AppImage",
      downloadUrl: linuxTarget.url,
      isExternalUrl: linuxTarget.isExternal,
      altLabel: "Debian / Ubuntu (.deb)",
      altDownloadUrl: `${GITHUB_RELEASES_BASE_URL}/Axiom-Linux-x64.deb`,
      subtitle: "Ubuntu, Debian, Fedora (64-bit) • AppImage & .deb",
      buildCommand: "npm run pack:linux --workspace=apps/desktop",
      requirements: {
        os: "Ubuntu 20.04+ / Fedora 36+",
        ram: "8 GB min (16 GB rec)",
        storage: "2.5 GB free space",
        cpu: "x86_64 quad-core+"
      }
    }
  ];
}

export function getOrderedDesktopPlatforms(preferred?: DesktopOS): DesktopPlatformInfo[] {
  const active = preferred || detectUserOS();
  const platforms = getDesktopPlatforms();
  return [...platforms].sort((a, b) => {
    if (a.id === active) return -1;
    if (b.id === active) return 1;
    return 0;
  });
}

/**
 * Triggers download for hosted GitHub Release installers, or checks local artifact HEAD first.
 * Never creates dummy/fake downloads.
 */
export async function checkAndDownloadInstaller(
  platform: DesktopPlatformInfo
): Promise<{ started: boolean; error?: string }> {
  if (platform.isExternalUrl) {
    const link = document.createElement("a");
    link.href = platform.downloadUrl;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { started: true };
  }

  try {
    const res = await fetch(platform.downloadUrl, { method: "HEAD" });
    const contentType = res.headers.get("content-type") || "";
    const isBinary =
      res.ok &&
      !contentType.includes("text/html") &&
      !contentType.includes("text/plain");

    if (!isBinary) {
      return {
        started: false,
        error: `No compiled ${platform.name} (${platform.extension}) installer is hosted on this site yet. Run '${platform.buildCommand}' locally to build ${platform.fileName}.`
      };
    }

    const link = document.createElement("a");
    link.href = platform.downloadUrl;
    link.download = platform.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { started: true };
  } catch {
    return {
      started: false,
      error: `Unable to reach the ${platform.name} (${platform.extension}) installer artifact. Run '${platform.buildCommand}' locally to generate ${platform.fileName}.`
    };
  }
}
