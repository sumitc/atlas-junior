"use client";

import { Capacitor } from "@capacitor/core";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getSnapshot = () => Capacitor.getPlatform() !== "web";
const getServerSnapshot = () => false;

/** True only inside a native Capacitor webview (the Android APK/AAB). */
export function useNativePlatform(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
