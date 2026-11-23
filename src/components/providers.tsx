"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      storageKey="lokahita-theme"
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );
}
