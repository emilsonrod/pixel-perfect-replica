import { z } from "zod";

// Botpress Webchat (floating bubble). Loaded only in the browser, only on public catalog pages.
// botId and clientId are public by design: Botpress puts them in every website embed.

/** Script used by the Botpress shareable page this project was given (webchat/v5.0). */
export const BOTPRESS_INJECT_URL = "https://cdn.botpress.cloud/webchat/v5.0/inject.js";

const configSchema = z.object({
  botId: z.string().uuid(),
  clientId: z.string().uuid(),
  configuration: z.record(z.unknown()),
});
export type BotpressConfig = z.infer<typeof configSchema>;

type BotpressApi = {
  init: (config: BotpressConfig) => void;
  open: () => void;
  close: () => void;
  on: (event: string, callback: () => void) => void;
  readonly initialized?: boolean;
};
declare global {
  interface Window {
    botpress?: BotpressApi;
  }
}

/**
 * Public pages where the assistant is offered: the catalog and a product detail.
 * Not the admin area, and not the payment screens, so the chat never sits on top of a QR,
 * a receipt or the bank verification step.
 */
export function isChatPage(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return path === "/" || /^\/producto\/[^/]+$/.test(path);
}

/**
 * Accepts the Botpress JSON config URL, or the shareable link that wraps it
 * (cdn.botpress.cloud/webchat/.../shareable.html?configUrl=...). Returns the JSON URL only
 * when it is an https file on Botpress' file host; anything else is rejected.
 */
export function resolveConfigUrl(value: string | undefined): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol === "https:" && url.hostname === "cdn.botpress.cloud") {
    const inner = url.searchParams.get("configUrl");
    return inner && inner !== value ? resolveConfigUrl(inner) : null;
  }
  const valid =
    url.protocol === "https:" &&
    url.hostname === "files.bpcontent.cloud" &&
    url.pathname.endsWith(".json") &&
    !url.username &&
    !url.password;
  return valid ? url.toString() : null;
}

function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-botpress-webchat]");
    if (existing && window.botpress) return resolve();
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("No se pudo cargar Botpress.")), {
      once: true,
    });
    if (!existing) {
      script.src = src;
      script.async = true;
      script.dataset["botpressWebchat"] = "";
      document.head.appendChild(script);
    }
  });
}

async function fetchConfig(configUrl: string): Promise<BotpressConfig> {
  const response = await fetch(configUrl, { credentials: "omit" });
  if (!response.ok) throw new Error(`Configuración de Botpress no disponible (${response.status}).`);
  return configSchema.parse(await response.json());
}

let loading: Promise<void> | undefined;

/** Loads the Webchat script and starts the bot once per page load. Safe to call repeatedly. */
export function loadBotpress(configUrl: string): Promise<void> {
  loading ??= (async () => {
    const [config] = await Promise.all([fetchConfig(configUrl), injectScript(BOTPRESS_INJECT_URL)]);
    if (!window.botpress) throw new Error("Botpress no se inicializó.");
    if (!window.botpress.initialized) window.botpress.init(config);
  })().catch((error: unknown) => {
    loading = undefined; // allow a retry on the next visit to a chat page
    throw error;
  });
  return loading;
}
