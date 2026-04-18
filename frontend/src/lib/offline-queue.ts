/**
 * Offline analysis queue backed by IndexedDB.
 *
 * Each queued item holds the raw photo blob plus metadata needed to submit
 * to `/api/analyze/full` once connectivity returns.
 */

import { API_BASE } from "@/lib/constants";
import { getSupabase } from "@/lib/supabase-client";

const DB_NAME = "cropguard";
const DB_VERSION = 1;
const STORE_PENDING = "pending_analyses";
const STORE_FARMS = "cached_farms";
const STORE_FIELDS = "cached_fields";

export interface PendingAnalysis {
  id: string;
  image_blob: Blob;
  filename: string;
  crop_name: string;
  latitude?: number | null;
  longitude?: number | null;
  field_id?: string | null;
  captured_at?: string | null;
  queued_at: string;
  last_error?: string | null;
}

let _dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (typeof window === "undefined") return Promise.reject(new Error("no-window"));
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PENDING)) {
        db.createObjectStore(STORE_PENDING, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_FARMS)) {
        db.createObjectStore(STORE_FARMS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_FIELDS)) {
        db.createObjectStore(STORE_FIELDS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | void> {
  return openDB().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result: T | undefined;
    const r = fn(s);
    if (r) {
      r.onsuccess = () => { result = r.result; };
      r.onerror = () => reject(r.error);
    }
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

function randomId(): string {
  return `p_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function enqueueAnalysis(item: Omit<PendingAnalysis, "id" | "queued_at">): Promise<PendingAnalysis> {
  const row: PendingAnalysis = {
    id: randomId(),
    queued_at: new Date().toISOString(),
    ...item,
  };
  await tx(STORE_PENDING, "readwrite", s => s.put(row));
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    // @ts-expect-error experimental API
    await reg?.sync?.register("cropguard-flush");
  } catch {}
  return row;
}

export async function listPending(): Promise<PendingAnalysis[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE_PENDING, "readonly");
    const s = t.objectStore(STORE_PENDING);
    const req = s.getAll();
    req.onsuccess = () => resolve(req.result as PendingAnalysis[]);
    req.onerror = () => reject(req.error);
  });
}

export async function removePending(id: string): Promise<void> {
  await tx(STORE_PENDING, "readwrite", s => s.delete(id));
}

export async function clearPending(): Promise<void> {
  await tx(STORE_PENDING, "readwrite", s => s.clear());
}

async function submitOne(item: PendingAnalysis): Promise<void> {
  const form = new FormData();
  form.append("image", item.image_blob, item.filename);
  form.append("crop_name", item.crop_name);
  if (item.latitude != null) form.append("latitude", String(item.latitude));
  if (item.longitude != null) form.append("longitude", String(item.longitude));
  if (item.field_id) form.append("field_id", item.field_id);
  if (item.captured_at) form.append("captured_at", item.captured_at);

  const headers: Record<string, string> = {};
  try {
    const supabase = getSupabase();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers["Authorization"] = `Bearer ${token}`;
  } catch {}

  const res = await fetch(`${API_BASE}/api/analyze/full`, { method: "POST", body: form, headers });
  if (!res.ok) throw new Error(await res.text().catch(() => `HTTP ${res.status}`));
}

export async function flushQueue(): Promise<{ sent: number; failed: number }> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { sent: 0, failed: 0 };
  }
  const items = await listPending();
  let sent = 0, failed = 0;
  for (const item of items) {
    try {
      await submitOne(item);
      await removePending(item.id);
      sent++;
    } catch (err) {
      item.last_error = err instanceof Error ? err.message : String(err);
      await tx(STORE_PENDING, "readwrite", s => s.put(item));
      failed++;
    }
  }
  return { sent, failed };
}

export async function cacheFarmsAndFields(farms: unknown[], fieldsByFarm: Record<string, unknown[]>): Promise<void> {
  await tx(STORE_FARMS, "readwrite", s => { s.clear(); });
  for (const f of farms) await tx(STORE_FARMS, "readwrite", s => s.put(f as IDBValidKey as never));
  await tx(STORE_FIELDS, "readwrite", s => { s.clear(); });
  for (const [, fields] of Object.entries(fieldsByFarm)) {
    for (const f of fields) await tx(STORE_FIELDS, "readwrite", s => s.put(f as IDBValidKey as never));
  }
}

export async function getCachedFields<T = unknown>(): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE_FIELDS, "readonly");
    const s = t.objectStore(STORE_FIELDS);
    const req = s.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}
