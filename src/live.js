// Živá data: načte data a obnovuje je, když se na serveru něco změní.
//   - pacient: polling každých 15 s (postup: 5 min je u lačnění moc),
//   - sestra: websocket /api/sestra/ws, a když nejde, polling každých 5 s,
//   - mock: změny z ostatních záložek přes BroadcastChannel, hned.
import { useCallback, useEffect, useRef, useState } from 'react';
import { USE_MOCK } from './api.js';
import { onMockChange } from './mock/server.js';

let ws = null;
const wsListeners = new Set();

/** Jeden sdílený websocket pro sesternu. Zprávy: { typ: 'upozorneni'|'reakce'|'plan'|'pacient', pacient_id? } */
function subscribeWs(fn) {
  wsListeners.add(fn);
  if (!ws && typeof WebSocket !== 'undefined') {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/api/sestra/ws`);
    ws.onmessage = (e) => {
      let msg = {};
      try {
        msg = JSON.parse(e.data);
      } catch {
        /* nic */
      }
      wsListeners.forEach((l) => l(msg));
    };
    ws.onclose = () => {
      ws = null;
    };
  }
  return () => wsListeners.delete(fn);
}

/**
 * @param {() => Promise<T>} load – načtení dat
 * @param {{ interval?: number, ws?: boolean, deps?: any[] }} options
 * @returns {{ data: T|undefined, error: Error|null, loading: boolean, reload: () => Promise<void>, setData }}
 */
export function useLive(load, { interval = 15000, ws: useWs = false, deps = [] } = {}) {
  const [data, setData] = useState();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(async () => {
    try {
      const d = await loadRef.current();
      setData(d);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    reload();
    const unsubs = [];
    if (USE_MOCK) unsubs.push(onMockChange(() => reload()));
    if (!USE_MOCK && useWs) unsubs.push(subscribeWs(() => reload()));
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') reload();
    }, interval);
    const onVisible = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload, setData };
}
