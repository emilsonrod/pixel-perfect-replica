import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { isChatPage, loadBotpress, resolveConfigUrl } from "./botpress";

const configUrl = resolveConfigUrl(
  import.meta.env["VITE_BOTPRESS_CONFIG_URL"] as string | undefined,
);

/**
 * Shows the Botpress assistant on the public catalog pages. The script is downloaded the first
 * time a visitor lands on one of them, never on admin or payment pages. After that the bubble is
 * hidden (styles.css, html[data-chat="off"]) and the window closed when leaving those pages.
 */
export function BotpressChat() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const visible = configUrl !== null && isChatPage(pathname);

  useEffect(() => {
    document.documentElement.dataset["chat"] = visible ? "on" : "off";
    if (visible && configUrl) {
      // The assistant is optional: if Botpress is unreachable the store keeps working.
      loadBotpress(configUrl).catch((error: unknown) => {
        console.warn(error instanceof Error ? error.message : "No se pudo cargar el asistente.");
      });
    } else if (window.botpress?.initialized) {
      try {
        window.botpress.close();
      } catch {
        // Closing is best effort; the CSS rule already hides the widget.
      }
    }
  }, [visible]);

  return null;
}
