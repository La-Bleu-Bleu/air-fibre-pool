"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** The title MyDialog's top bar shows for each page, longest match first. */
const TITLES: [prefix: string, title: string][] = [
  ["/notifications", "Notifications"],
  ["/household", "Household"],
  ["/allocate", "Allocate"],
  ["/build", "Pool"],
  ["/dia", "Ask Dia"],
  ["/spot", "SpotFinder"],
  ["/check", "Coverage check"],
  ["/", "Air Fibre"],
];

/**
 * Inside the MyDialog host app (an iframe on this same site), tell the host which page is showing,
 * so its top bar can carry the title. Does nothing when the app is opened on its own.
 */
export function EmbedBridge() {
  const pathname = usePathname();
  useEffect(() => {
    if (window.parent === window) return;
    const title = TITLES.find(([prefix]) => (prefix === "/" ? pathname === "/" : pathname.startsWith(prefix)))?.[1] ?? "Air Fibre";
    window.parent.postMessage({ source: "airfibre", event: "page", path: pathname, title }, window.location.origin);
  }, [pathname]);
  return null;
}
