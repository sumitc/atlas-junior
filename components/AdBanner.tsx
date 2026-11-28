"use client";

import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import {
  AdMob,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  type BannerAdOptions,
} from "@capacitor-community/admob";
import { useEffect } from "react";

/** Height reserved for the bottom banner. Keep in sync with the native ad height. */
export const AD_BANNER_HEIGHT_PX = 50;

/** Public AdMob IDs. The app ID also lives in android/app/src/main/res/values/strings.xml. */
export const ADMOB_BANNER_AD_ID =
  process.env.NEXT_PUBLIC_ADMOB_BANNER_AD_ID ??
  "ca-app-pub-5645469346103074/3397100661";

let admobInitialization: Promise<void> | null = null;

function initializeAdMobOnce(): Promise<void> {
  if (!admobInitialization) {
    admobInitialization = AdMob.initialize().catch((error) => {
      admobInitialization = null;
      throw error;
    });
  }
  return admobInitialization;
}

/**
 * Bottom ad placement, rendered BELOW the fixed navigation footer.
 *
 * On native, the Capacitor AdMob plugin draws a real 320x50 banner over this
 * reserved spacer. On web the spacer is just a harmless placeholder.
 *
 * Premium users never render this component, so the footer drops back down
 * to the bottom of the screen and any native banner is removed.
 */
export function AdBanner({ hidden = false }: { hidden?: boolean }) {
  const isNative =
    typeof window !== "undefined" && Capacitor.getPlatform() !== "web";

  useEffect(() => {
    if (!isNative) {
      return;
    }

    if (hidden) {
      void AdMob.removeBanner().catch(() => {});
      return;
    }

    let cancelled = false;
    const listenerHandles: PluginListenerHandle[] = [];

    void (async () => {
      try {
        await initializeAdMobOnce();

        // UMP can be unavailable while the AdMob app is still being reviewed
        // (no consent forms configured). That must not block the banner.
        let canRequestAds = true;
        try {
          let consentInfo = await AdMob.requestConsentInfo();
          if (!consentInfo.canRequestAds && consentInfo.isConsentFormAvailable) {
            consentInfo = await AdMob.showConsentForm();
          }
          canRequestAds = consentInfo.canRequestAds;
        } catch (error) {
          console.info("[AdMob] consent info unavailable; continuing", error);
        }
        if (cancelled) {
          return;
        }
        if (!canRequestAds) {
          console.info("[AdMob] consent unavailable; banner skipped");
          return;
        }

        const loadedHandle = await AdMob.addListener(
          BannerAdPluginEvents.Loaded,
          () => console.info("[AdMob] banner loaded"),
        );
        listenerHandles.push(loadedHandle);

        const failedHandle = await AdMob.addListener(
          BannerAdPluginEvents.FailedToLoad,
          (error) => console.warn("[AdMob] banner failed to load", error),
        );
        listenerHandles.push(failedHandle);

        const options: BannerAdOptions = {
          adId: ADMOB_BANNER_AD_ID,
          adSize: BannerAdSize.BANNER,
          position: BannerAdPosition.BOTTOM_CENTER,
          margin: 0,
        };
        await AdMob.showBanner(options);
      } catch (error) {
        console.warn("[AdMob] banner setup failed", error);
      }
    })();

    return () => {
      cancelled = true;
      for (const handle of listenerHandles) {
        void handle.remove().catch(() => {});
      }
      void AdMob.removeBanner().catch(() => {});
    };
  }, [hidden, isNative]);

  if (hidden) {
    return null;
  }

  return (
    <div
      data-testid="ad-banner"
      data-platform={isNative ? "native" : "web"}
      style={{ height: AD_BANNER_HEIGHT_PX }}
      className="fixed bottom-0 left-0 right-0 z-30 flex w-full items-center justify-center border-t border-slate-200/70 bg-slate-100/90 backdrop-blur"
      aria-hidden={isNative}
    >
      {isNative ? null : (
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
          Sponsored
        </span>
      )}
    </div>
  );
}
