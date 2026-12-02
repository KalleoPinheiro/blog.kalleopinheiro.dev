"use client";

import { header } from "@still-void/ui/react";
import { type ReactNode, useEffect, useState } from "react";

/** Glass on scroll. The rest of the bar is passed in so it can stay on the server. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`sticky top-0 z-40 ${scrolled ? "sv-glass" : ""}`}>
      <div className={`${header({ glass: false })} max-w-[1200px] mx-auto`}>
        {children}
      </div>
    </header>
  );
}
