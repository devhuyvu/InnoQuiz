import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { SiteInterfaceContext, siteInterfaceApi } from "./siteInterface";
import type { SiteInterface } from "./siteInterface";

export function SiteInterfaceProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SiteInterface>({ features: {}, banners: {} });
  const latest = useRef<AbortController | null>(null);
  const refresh = useCallback(() => {
    latest.current?.abort();
    const request = new AbortController();
    latest.current = request;
    void siteInterfaceApi.publicConfig(request.signal).then(data => {
      if (!request.signal.aborted) setSettings(data);
    }).catch(() => {
      // An unavailable settings endpoint should not hide existing study features.
    });
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      latest.current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  return <SiteInterfaceContext.Provider value={{ settings, refresh }}>{children}</SiteInterfaceContext.Provider>;
}
