import { useEffect, useRef } from 'react';

/**
 * Opens an authenticated WebSocket to the server and forwards every parsed
 * message to `onMessage` (which receive the JSON frame). Reconnects with a
 * short backoff if the connection drops.
 */
export function useRealtime(token, onMessage) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    if (!token) return undefined;

    let closed = false;
    let socket;
    let retry;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(
        `${proto}://${window.location.host}/ws?token=${encodeURIComponent(token)}`
      );
      socket.onmessage = (event) => {
        try {
          handlerRef.current(JSON.parse(event.data));
        } catch {
          /* ignore malformed frames */
        }
      };
      socket.onclose = () => {
        if (!closed) retry = setTimeout(connect, 1500);
      };
    };

    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, [token]);
}
