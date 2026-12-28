/**
 * Per-account, per-project IndexedDB cache for locally uploaded / generated thumbnail images.
 * Keeps large base64 data URLs out of /api/state JSON while letting creators refresh and reopen
 * their exact uploaded cover on this browser. Strictly scoped by userId + projectId.
 */
const DB_NAME = "wavelength_local_media";
const DB_VERSION = 1;
const STORE_NAME = "cover_photos";
const MAX_CACHED_BYTES = 7 * 1024 * 1024; // ~5 MB binary file encoded as base64 data URL

export function photoCacheKey(userId: string, projectId: string): string {
  return `${userId}:${projectId}`;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalCoverPhoto(
  userId: string | undefined | null,
  projectId: string | undefined | null,
  dataUrl: string
): Promise<boolean> {
  if (!userId || !projectId || !dataUrl.startsWith("data:image/")) return false;
  if (dataUrl.length > MAX_CACHED_BYTES) return false;
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(dataUrl, photoCacheKey(userId, projectId));
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadLocalCoverPhoto(
  userId: string | undefined | null,
  projectId: string | undefined | null
): Promise<string | null> {
  if (!userId || !projectId) return null;
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(photoCacheKey(userId, projectId));
      req.onsuccess = () => {
        db.close();
        resolve(typeof req.result === "string" && req.result.startsWith("data:image/") ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteLocalCoverPhoto(
  userId: string | undefined | null,
  projectId: string | undefined | null
): Promise<void> {
  if (!userId || !projectId) return;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(photoCacheKey(userId, projectId));
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/** Clears cached local photos for one account on sign-out so shared browsers never leak media. */
export async function clearUserLocalPhotos(userId: string | undefined | null): Promise<void> {
  if (!userId) return;
  const db = await openDb();
  if (!db) return;
  const prefix = `${userId}:`;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.openKeyCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (typeof cursor.key === "string" && cursor.key.startsWith(prefix)) {
          store.delete(cursor.key);
        }
        cursor.continue();
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
