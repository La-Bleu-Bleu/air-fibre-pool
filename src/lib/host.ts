/**
 * Inside the MyDialog host app (an iframe on this same site), tell it something happened, so its presenter
 * steps and guided flow can tick it off. Does nothing when the app is opened on its own.
 */
export type HostEvent = "allocate" | "ask" | "approve" | "decline";

export function tellHost(what: HostEvent) {
  if (typeof window === "undefined" || window.parent === window) return;
  window.parent.postMessage({ source: "airfibre", event: "did", what }, window.location.origin);
}
