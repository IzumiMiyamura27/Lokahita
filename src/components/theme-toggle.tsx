"use client";

import { motion } from "framer-motion";
import { useTheme } from "next-themes";
import React, { useCallback, useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/* ======================================================================= */
/* Theme toggle wireframe — View Transitions based reveal.                  */
/* Inspired by rudrodip's theme-toggle-effect & skipui helpers.             */
/* ======================================================================= */

type ViewTransitionCapableDocument = Document & {
  startViewTransition?: (update: () => void) => { ready?: Promise<void> };
};

function runViewTransition(update: () => void): void {
  if (typeof document === "undefined") return;
  const doc = document as ViewTransitionCapableDocument;
  if (typeof doc.startViewTransition === "function") {
    doc.startViewTransition(update);
  } else {
    update();
  }
}

export const useThemeToggle = ({
  variant = "circle",
  start = "top-right",
  blur = false,
  gifUrl = "",
}: {
  variant?: AnimationVariant;
  start?: AnimationStart;
  blur?: boolean;
  gifUrl?: string;
} = {}) => {
  const { resolvedTheme, setTheme } = useTheme();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(resolvedTheme === "dark");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedTheme]);

  const styleId = "theme-transition-styles";

  const updateStyles = useCallback((css: string) => {
    if (typeof window === "undefined") return;
    let styleElement = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleElement) {
      styleElement = document.createElement("style");
      styleElement.id = styleId;
      document.head.appendChild(styleElement);
    }
    styleElement.textContent = css;
  }, []);

  const toggleTheme = useCallback(() => {
    setIsDark((current) => !current);
    updateStyles(createAnimation(variant, start, blur, gifUrl).css);
    runViewTransition(() => {
      setTheme(isDark ? "light" : "dark");
    });
  }, [setTheme, variant, start, blur, gifUrl, updateStyles, isDark]);

  const setLightTheme = useCallback(() => {
    setIsDark(false);
    updateStyles(createAnimation(variant, start, blur, gifUrl).css);
    runViewTransition(() => setTheme("light"));
  }, [setTheme, variant, start, blur, gifUrl, updateStyles]);

  const setDarkTheme = useCallback(() => {
    setIsDark(true);
    updateStyles(createAnimation(variant, start, blur, gifUrl).css);
    runViewTransition(() => setTheme("dark"));
  }, [setTheme, variant, start, blur, gifUrl, updateStyles]);

  const setSystemTheme = useCallback(() => {
    if (typeof window !== "undefined") {
      setIsDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
    }
    updateStyles(createAnimation(variant, start, blur, gifUrl).css);
    runViewTransition(() => setTheme("system"));
  }, [setTheme, variant, start, blur, gifUrl, updateStyles]);

  return { isDark, setIsDark, toggleTheme, setLightTheme, setDarkTheme, setSystemTheme };
};

export const ThemeToggleButton = ({
  className = "",
  variant = "circle",
  start = "top-right",
  blur = false,
  gifUrl = "",
}: {
  className?: string;
  variant?: AnimationVariant;
  start?: AnimationStart;
  blur?: boolean;
  gifUrl?: string;
}) => {
  const { isDark, toggleTheme } = useThemeToggle({ variant, start, blur, gifUrl });
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light theme" : "Dark theme"}
      className={cn(
        "grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full border border-ink/12 bg-cream/80 text-ink transition-all duration-300 hover:border-marigold hover:shadow-card active:scale-95",
        className,
      )}
    >
      <svg viewBox="0 0 240 240" className="h-5 w-5" fill="none" aria-hidden="true" suppressHydrationWarning>
        <motion.g
          animate={{ rotate: mounted && isDark ? -180 : 0 }}
          transition={{ ease: "easeInOut", duration: 0.5 }}
        >
          <path
            d="M120 67.5C149.25 67.5 172.5 90.75 172.5 120C172.5 149.25 149.25 172.5 120 172.5"
            fill="var(--color-marigold)"
          />
          <path d="M120 67.5C90.75 67.5 67.5 90.75 67.5 120C67.5 149.25 90.75 172.5 120 172.5" fill="currentColor" />
        </motion.g>
        <motion.path
          animate={{ rotate: mounted && isDark ? 180 : 0 }}
          transition={{ ease: "easeInOut", duration: 0.5 }}
          d="M120 3.75C55.5 3.75 3.75 55.5 3.75 120C3.75 184.5 55.5 236.25 120 236.25C184.5 236.25 236.25 184.5 236.25 120C236.25 55.5 184.5 3.75 120 3.75ZM120 214.5V172.5C90.75 172.5 67.5 149.25 67.5 120C67.5 90.75 90.75 67.5 120 67.5V25.5C172.5 25.5 214.5 67.5 214.5 120C214.5 172.5 172.5 214.5 120 214.5Z"
          fill="currentColor"
        />
      </svg>
    </button>
  );
};

export { useThemeToggle as default };

/* ---------------------------------------------------------------------- */
/* Animation factory — all variants preserved from the reference effect.  */
/* ---------------------------------------------------------------------- */

export type AnimationVariant = "circle" | "rectangle" | "gif" | "polygon" | "circle-blur";
export type AnimationStart =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "center"
  | "top-center"
  | "bottom-center"
  | "bottom-up"
  | "top-down"
  | "left-right"
  | "right-left";

interface Animation {
  name: string;
  css: string;
}

const getPositionCoords = (position: AnimationStart) => {
  switch (position) {
    case "top-left": return { cx: "0", cy: "0" };
    case "top-right": return { cx: "40", cy: "0" };
    case "bottom-left": return { cx: "0", cy: "40" };
    case "bottom-right": return { cx: "40", cy: "40" };
    case "top-center": return { cx: "20", cy: "0" };
    case "bottom-center": return { cx: "20", cy: "40" };
    case "center": return { cx: "20", cy: "20" };
    case "bottom-up":
    case "top-down":
    case "left-right":
    case "right-left":
      return { cx: "20", cy: "20" };
  }
};

const generateSVG = (variant: AnimationVariant, start: AnimationStart) => {
  if (variant === "circle-blur") {
    if (start === "center") {
      return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><filter id="blur"><feGaussianBlur stdDeviation="2"/></filter></defs><circle cx="20" cy="20" r="18" fill="white" filter="url(%23blur)"/></svg>`;
    }
    const { cx, cy } = getPositionCoords(start);
    return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><filter id="blur"><feGaussianBlur stdDeviation="2"/></filter></defs><circle cx="${cx}" cy="${cy}" r="18" fill="white" filter="url(%23blur)"/></svg>`;
  }
  if (start === "center") return;
  if (variant === "rectangle") return "";
  const { cx, cy } = getPositionCoords(start);
  if (variant === "circle") {
    return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="${cx}" cy="${cy}" r="20" fill="white"/></svg>`;
  }
  return "";
};

const getTransformOrigin = (start: AnimationStart) => {
  switch (start) {
    case "top-left": return "top left";
    case "top-right": return "top right";
    case "bottom-left": return "bottom left";
    case "bottom-right": return "bottom right";
    case "top-center": return "top center";
    case "bottom-center": return "bottom center";
    case "center":
    case "bottom-up":
    case "top-down":
    case "left-right":
    case "right-left":
      return "center";
  }
};

const getClipPathPosition = (position: AnimationStart) => {
  switch (position) {
    case "top-left": return "0% 0%";
    case "top-right": return "100% 0%";
    case "bottom-left": return "0% 100%";
    case "bottom-right": return "100% 100%";
    case "top-center": return "50% 0%";
    case "bottom-center": return "50% 100%";
    default: return "50% 50%";
  }
};

function rectangleClipPath(direction: AnimationStart): { from: string; to: string } {
  switch (direction) {
    case "bottom-up":
      return { from: "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    case "top-down":
      return { from: "polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    case "left-right":
      return { from: "polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    case "right-left":
      return { from: "polygon(100% 0%, 100% 0%, 100% 100%, 100% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    case "top-left":
      return { from: "polygon(0% 0%, 0% 0%, 0% 0%, 0% 0%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    case "top-right":
      return { from: "polygon(100% 0%, 100% 0%, 100% 0%, 100% 0%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    case "bottom-left":
      return { from: "polygon(0% 100%, 0% 100%, 0% 100%, 0% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    case "bottom-right":
      return { from: "polygon(100% 100%, 100% 100%, 100% 100%, 100% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
    default:
      return { from: "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" };
  }
}

export const createAnimation = (
  variant: AnimationVariant,
  start: AnimationStart = "top-right",
  blur = false,
  url?: string,
): Animation => {
  const svg = generateSVG(variant, start);
  const transformOrigin = getTransformOrigin(start);
  const clipPosition = getClipPathPosition(start);
  const suffix = blur ? "-blur" : "";

  if (variant === "rectangle") {
    const clip = rectangleClipPath(start);
    return {
      name: `${variant}-${start}${suffix}`,
      css: `
      ::view-transition-group(root) { animation-duration: 0.7s; animation-timing-function: var(--expo-out); }
      ::view-transition-new(root) { animation-name: reveal-light-${start}${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      ::view-transition-old(root), .dark::view-transition-old(root) { animation: none; z-index: -1; }
      .dark::view-transition-new(root) { animation-name: reveal-dark-${start}${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      @keyframes reveal-dark-${start}${suffix} {
        from { clip-path: ${clip.from}; ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: ${clip.to}; ${blur ? "filter: blur(0px);" : ""} }
      }
      @keyframes reveal-light-${start}${suffix} {
        from { clip-path: ${clip.from}; ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: ${clip.to}; ${blur ? "filter: blur(0px);" : ""} }
      }`,
    };
  }

  if (variant === "circle" && start === "center") {
    return {
      name: `${variant}-center${suffix}`,
      css: `
      ::view-transition-group(root) { animation-duration: 0.7s; animation-timing-function: var(--expo-out); }
      ::view-transition-new(root) { animation-name: reveal-light-center${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      ::view-transition-old(root), .dark::view-transition-old(root) { animation: none; z-index: -1; }
      .dark::view-transition-new(root) { animation-name: reveal-dark-center${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      @keyframes reveal-dark-center${suffix} {
        from { clip-path: circle(0% at 50% 50%); ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: circle(100% at 50% 50%); ${blur ? "filter: blur(0px);" : ""} }
      }
      @keyframes reveal-light-center${suffix} {
        from { clip-path: circle(0% at 50% 50%); ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: circle(100% at 50% 50%); ${blur ? "filter: blur(0px);" : ""} }
      }`,
    };
  }

  if (variant === "gif") {
    return {
      name: `${variant}-${start}`,
      css: `
      ::view-transition-group(root) { animation-timing-function: var(--expo-in); }
      ::view-transition-new(root) { mask: url('${url}') center / 0 no-repeat; animation: scale-theme-gif 3s; }
      ::view-transition-old(root), .dark::view-transition-old(root) { animation: scale-theme-gif 3s; }
      @keyframes scale-theme-gif {
        0% { mask-size: 0; }
        10% { mask-size: 50vmax; }
        90% { mask-size: 50vmax; }
        100% { mask-size: 2000vmax; }
      }`,
    };
  }

  if (variant === "circle-blur") {
    const maskPosition = start === "center" ? "center" : start.replace("-", " ");
    return {
      name: `${variant}-${start}`,
      css: `
      ::view-transition-group(root) { animation-timing-function: var(--expo-out); }
      ::view-transition-new(root) { mask: url('${svg}') ${maskPosition} / 0 no-repeat; mask-origin: content-box; animation: scale-theme-mask 1s; transform-origin: ${transformOrigin}; }
      ::view-transition-old(root), .dark::view-transition-old(root) { animation: scale-theme-mask 1s; transform-origin: ${transformOrigin}; z-index: -1; }
      @keyframes scale-theme-mask { to { mask-size: 350vmax; } }`,
    };
  }

  if (variant === "polygon") {
    const clip = (() => {
      switch (start) {
        case "top-right":
          return {
            darkFrom: "polygon(150% -71%, 250% 71%, 250% 71%, 150% -71%)",
            darkTo: "polygon(150% -71%, 250% 71%, 50% 171%, -71% 50%)",
            lightFrom: "polygon(-71% 50%, 50% 171%, 50% 171%, -71% 50%)",
            lightTo: "polygon(-71% 50%, 50% 171%, 250% 71%, 150% -71%)",
          };
        default:
          return {
            darkFrom: "polygon(50% -71%, -50% 71%, -50% 71%, 50% -71%)",
            darkTo: "polygon(50% -71%, -50% 71%, 50% 171%, 171% 50%)",
            lightFrom: "polygon(171% 50%, 50% 171%, 50% 171%, 171% 50%)",
            lightTo: "polygon(171% 50%, 50% 171%, -50% 71%, 50% -71%)",
          };
      }
    })();
    return {
      name: `${variant}-${start}${suffix}`,
      css: `
      ::view-transition-group(root) { animation-duration: 0.7s; animation-timing-function: var(--expo-out); }
      ::view-transition-new(root) { animation-name: reveal-light-poly-${start}${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      ::view-transition-old(root), .dark::view-transition-old(root) { animation: none; z-index: -1; }
      .dark::view-transition-new(root) { animation-name: reveal-dark-poly-${start}${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      @keyframes reveal-dark-poly-${start}${suffix} {
        from { clip-path: ${clip.darkFrom}; ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: ${clip.darkTo}; ${blur ? "filter: blur(0px);" : ""} }
      }
      @keyframes reveal-light-poly-${start}${suffix} {
        from { clip-path: ${clip.lightFrom}; ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: ${clip.lightTo}; ${blur ? "filter: blur(0px);" : ""} }
      }`,
    };
  }

  // circle with directional start
  if (variant === "circle") {
    return {
      name: `${variant}-${start}${suffix}`,
      css: `
      ::view-transition-group(root) { animation-duration: 0.85s; animation-timing-function: var(--expo-out); }
      ::view-transition-new(root) { animation-name: reveal-light-circ-${start}${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      ::view-transition-old(root), .dark::view-transition-old(root) { animation: none; z-index: -1; }
      .dark::view-transition-new(root) { animation-name: reveal-dark-circ-${start}${suffix}; ${blur ? "filter: blur(2px);" : ""} }
      @keyframes reveal-dark-circ-${start}${suffix} {
        from { clip-path: circle(0% at ${clipPosition}); ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: circle(150% at ${clipPosition}); ${blur ? "filter: blur(0px);" : ""} }
      }
      @keyframes reveal-light-circ-${start}${suffix} {
        from { clip-path: circle(0% at ${clipPosition}); ${blur ? "filter: blur(8px);" : ""} }
        ${blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: circle(150% at ${clipPosition}); ${blur ? "filter: blur(0px);" : ""} }
      }`,
    };
  }

  return {
    name: `${variant}-${start}${suffix}`,
    css: `
    ::view-transition-group(root) { animation-timing-function: var(--expo-in); }
    ::view-transition-new(root) { mask: url('${svg}') ${start.replace("-", " ")} / 0 no-repeat; mask-origin: content-box; animation: scale-theme-generic 1s; transform-origin: ${transformOrigin}; }
    ::view-transition-old(root), .dark::view-transition-old(root) { animation: scale-theme-generic 1s; transform-origin: ${transformOrigin}; z-index: -1; }
    @keyframes scale-theme-generic { to { mask-size: 2000vmax; } }`,
  };
};
