import i18next, { type i18n as I18nInstance, type Resource } from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { I18nextProvider, initReactI18next, useTranslation } from "react-i18next";

import authEn from "./messages/en/auth.json";
import callsEn from "./messages/en/calls.json";
import commonEn from "./messages/en/common.json";
import deviceEn from "./messages/en/device.json";
import navEn from "./messages/en/nav.json";
import numbersEn from "./messages/en/numbers.json";
import profileEn from "./messages/en/profile.json";
import screeningEn from "./messages/en/screening.json";
import voiceEn from "./messages/en/voice.json";

export const FISH_LINE_NAMESPACES = [
  "common",
  "nav",
  "auth",
  "calls",
  "voice",
  "numbers",
  "screening",
  "profile",
  "device",
] as const;

export type FishLineNamespace = (typeof FISH_LINE_NAMESPACES)[number];

const BASE_RESOURCES: Resource = {
  en: {
    common: commonEn,
    nav: navEn,
    auth: authEn,
    calls: callsEn,
    voice: voiceEn,
    numbers: numbersEn,
    screening: screeningEn,
    profile: profileEn,
    device: deviceEn,
  },
};

function mergeResources(base: Resource, extra?: Resource): Resource {
  const merged: Resource = {};
  for (const [lng, namespaces] of Object.entries(base)) {
    merged[lng] = { ...namespaces };
  }
  if (!extra) return merged;
  for (const [lng, namespaces] of Object.entries(extra)) {
    merged[lng] = merged[lng] ?? {};
    for (const [ns, bundle] of Object.entries(namespaces)) {
      const existing = merged[lng][ns];
      if (
        existing &&
        typeof existing === "object" &&
        bundle &&
        typeof bundle === "object" &&
        !Array.isArray(existing) &&
        !Array.isArray(bundle)
      ) {
        merged[lng][ns] = { ...existing, ...bundle };
      } else {
        merged[lng][ns] = bundle;
      }
    }
  }
  return merged;
}

export interface CreateFishLineI18nOptions {
  /** Additional locale/namespace bundles (for example SaaS `landing`, `oauth`, `billing`) or overrides. */
  resources?: Resource;
  /** Pin initial language (defaults to browser detection with fallback `en`). */
  lng?: string;
}

export function createFishLineI18n(options: CreateFishLineI18nOptions = {}): I18nInstance {
  const resources = mergeResources(BASE_RESOURCES, options.resources);
  const namespaces = Array.from(
    new Set([
      ...FISH_LINE_NAMESPACES,
      ...Object.values(resources).flatMap((byNs) => Object.keys(byNs)),
    ]),
  );

  const instance = i18next.createInstance();
  if (!options.lng && typeof window !== "undefined") {
    instance.use(LanguageDetector);
  }
  instance.use(initReactI18next);

  void instance.init({
    resources,
    lng: options.lng,
    fallbackLng: "en",
    supportedLngs: Object.keys(resources),
    ns: namespaces,
    defaultNS: "common",
    interpolation: { escapeValue: false },
    detection: {
      order: ["querystring", "localStorage", "navigator"],
      lookupQuerystring: "lang",
      lookupLocalStorage: "fish-line-lang",
      caches: ["localStorage"],
    },
    react: { useSuspense: false },
  });

  return instance;
}

/** Shared default instance for the open-source launcher and unit tests. */
export const fishLineI18n = createFishLineI18n({ lng: "en" });

export { I18nextProvider, useTranslation };
