"use client";

import { useEffect } from "react";
import { tellHost, type HostEvent } from "@/lib/host";

/** Tells the MyDialog host something is already the case when this renders (e.g. a request already sent). */
export function TellHost({ what }: { what: HostEvent }) {
  useEffect(() => tellHost(what), [what]);
  return null;
}
