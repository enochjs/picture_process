import { useEffect, useRef, useState } from "react";
import {
  IMAGE_STORE_PERSIST_KEY,
  parsePersistedSession,
  pickPersistedSession,
  serializePersistedSession,
} from "@/lib/sessionPersist";
import { loadImageSession, saveImageSession } from "@/lib/tauri";
import { useImageStore } from "@/stores/imageStore";

const SAVE_DEBOUNCE_MS = 400;

async function readLegacyLocalStorageSession(): Promise<string | null> {
  try {
    return localStorage.getItem(IMAGE_STORE_PERSIST_KEY);
  } catch {
    return null;
  }
}

function clearLegacyLocalStorageSession(): void {
  try {
    localStorage.removeItem(IMAGE_STORE_PERSIST_KEY);
  } catch {
    // ignore
  }
}

export function useImageSessionPersist(): boolean {
  const [ready, setReady] = useState(false);
  const lastSavedRef = useRef("");
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      let raw = await loadImageSession();

      if (!raw) {
        raw = await readLegacyLocalStorageSession();
      }

      if (raw && !cancelled) {
        const session = parsePersistedSession(raw);
        if (session) {
          useImageStore.setState({
            ...session,
            previewTrigger: 0,
            previewLoadingByFileId: {},
            batchCheckedOriginalIds: {},
            batchCheckedOutputIds: {},
          });
          lastSavedRef.current = serializePersistedSession(session);
          await saveImageSession(lastSavedRef.current);
          clearLegacyLocalStorageSession();
        }
      }

      if (!cancelled) {
        setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) {
      return;
    }

    const scheduleSave = (payload: string) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void saveImageSession(payload).catch((error) => {
          console.error("failed to save image session", error);
        });
      }, SAVE_DEBOUNCE_MS);
    };

    const unsubscribe = useImageStore.subscribe((state) => {
      const payload = serializePersistedSession(pickPersistedSession(state));
      if (payload === lastSavedRef.current) {
        return;
      }
      lastSavedRef.current = payload;
      scheduleSave(payload);
    });

    return () => {
      unsubscribe();
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [ready]);

  return ready;
}
