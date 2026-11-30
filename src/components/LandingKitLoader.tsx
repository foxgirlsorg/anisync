"use client";

import { useEffect } from "react";

const KIT_SCRIPTS = [
  "/assets/system.js",
  "/assets/motion/motion.js",
  "/assets/layout/layout.js",
  "/assets/diagrams/mount.js",
] as const;

export default function LandingKitLoader() {
  useEffect(() => {
    const win = window as Window & { __aniKitLoaded?: boolean };
    if (win.__aniKitLoaded) return;
    win.__aniKitLoaded = true;

    for (const src of KIT_SCRIPTS) {
      const s = document.createElement("script");
      s.type = "module";
      s.src = src;
      document.body.appendChild(s);
    }
  }, []);

  return null;
}
