import type { ClientMsg, ServerMsg } from "@shared/protocol";

export interface RelaySocket {
  send: (m: ClientMsg) => void;
  sendBinary: (b: ArrayBuffer) => void;
  close: () => void;
  isOpen: () => boolean;
}

export interface WsHandlers {
  onOpen?: () => void;
  onMessage: (m: ServerMsg) => void;
  onBinary: (b: ArrayBuffer) => void;
  onClose?: (ev: CloseEvent) => void;
  onError?: () => void;
}

export function openRelay(url: string, h: WsHandlers): Promise<RelaySocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";
    let opened = false;
    const api: RelaySocket = {
      send: (m) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); },
      sendBinary: (b) => { if (ws.readyState === WebSocket.OPEN) ws.send(b); },
      close: () => { try { ws.close(); } catch { /* ignore */ } },
      isOpen: () => ws.readyState === WebSocket.OPEN,
    };
    ws.onopen = () => { opened = true; h.onOpen?.(); resolve(api); };
    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        try { h.onMessage(JSON.parse(e.data) as ServerMsg); } catch { /* ignore malformed */ }
      } else if (e.data instanceof ArrayBuffer) h.onBinary(e.data);
    };
    ws.onerror = () => { h.onError?.(); if (!opened) reject(new Error("Could not connect to the examiner server")); };
    ws.onclose = (ev) => { h.onClose?.(ev); if (!opened) reject(new Error("Could not connect to the examiner server")); };
  });
}
