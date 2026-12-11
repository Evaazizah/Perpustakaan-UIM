/**
 * ==============================================================================
 * UNIFIED COLLECTION STORAGE & SYNC ENGINE
 * ==============================================================================
 * Satu file terpadu untuk seluruh persistensi & sinkronisasi koleksi:
 * 1. Backend SQLite API (/api/collections/* via Vite middleware atau FastAPI)
 * 2. Browser IndexedDB (uim_collections_db - tanpa batas kuota 5MB LocalStorage)
 * 3. LocalStorage cache sinkron untuk inisialisasi instan
 * 4. Cloud Firestore batch write/delete (chunked writeBatch)
 */

import { db, isFirebaseConfigured } from './firebase';
import { doc, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { sanitizeForFirestore } from './collectionService';

const DB_NAME = 'uim_collections_db';
const DB_VERSION = 1;
const STORES = ['books', 'academic_journals', 'data_staging'];
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 8000;

let dbPromise = null;

function openCollectionsDb() {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const idb = event.target.result;
        STORES.forEach((storeName) => {
          if (!idb.objectStoreNames.contains(storeName)) {
            idb.createObjectStore(storeName, { keyPath: 'id' });
          }
        });
      };
      req.onsuccess = (event) => resolve(event.target.result);
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch (e) {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbGetAll(storeName) {
  if (!STORES.includes(storeName)) return [];
  const idb = await openCollectionsDb();
  if (!idb) return [];
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction([storeName], 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch (e) {
      resolve([]);
    }
  });
}

export async function idbReplaceAll(storeName, items = []) {
  if (!STORES.includes(storeName)) return false;
  const idb = await openCollectionsDb();
  if (!idb) return false;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        if (item && item.id) {
          store.put({ ...item, id: String(item.id) });
        }
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

export async function idbDeleteIds(storeName, ids = []) {
  if (!STORES.includes(storeName) || !Array.isArray(ids) || ids.length === 0) return false;
  const idb = await openCollectionsDb();
  if (!idb) return false;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      for (const id of ids) {
        if (id) store.delete(String(id));
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

export async function idbClearAllStores() {
  const idb = await openCollectionsDb();
  if (!idb) return false;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(STORES, 'readwrite');
      STORES.forEach((s) => tx.objectStore(s).clear());
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

export function saveLocalAndIdb(storeName, storageKey, items) {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch (e) {
      console.warn(`LocalStorage penuh untuk ${storageKey}, mengandalkan IndexedDB & SQLite:`, e);
    }
  }
  return idbReplaceAll(storeName, items).catch(() => false);
}

export function readLocalJsonArray(storageKey) {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

export function mergeRecordsById(...lists) {
  const map = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.id) continue;
      const key = String(item.id);
      if (!map.has(key)) {
        map.set(key, item);
      }
    }
  }
  return Array.from(map.values());
}

// ==============================================================================
// BACKEND SQLITE API CLIENT (/api/collections/*)
// ==============================================================================

async function apiRequest(path, { method = 'GET', body = null, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  if (typeof fetch === 'undefined') return { ok: false, available: false };
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body !== null ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: controller ? controller.signal : undefined
    });
    if (!res.ok) {
      let errMsg = '';
      try {
        const errData = await res.json();
        errMsg = errData?.error || errData?.detail || '';
      } catch {}
      return { ok: false, available: true, status: res.status, error: errMsg || `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { ...data, ok: true, available: true };
  } catch (err) {
    return { ok: false, available: false, error: err?.message || 'Backend SQLite tidak terjangkau' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const backendGetBooks = () => apiRequest('/api/collections/books');
export const backendUpsertBooksBatch = (items) =>
  Array.isArray(items) && items.length > 0
    ? apiRequest('/api/collections/books/batch', { method: 'POST', body: { items }, timeoutMs: 20000 })
    : Promise.resolve({ ok: true, available: true, saved: 0 });
export const backendUpdateBook = (bookId, book) =>
  apiRequest(`/api/collections/books/${encodeURIComponent(bookId)}`, { method: 'PUT', body: book });
export const backendDeleteBooks = (ids) =>
  Array.isArray(ids) && ids.length > 0
    ? apiRequest('/api/collections/books', { method: 'DELETE', body: { ids } })
    : Promise.resolve({ ok: true, deleted: 0 });

export const backendGetJournals = (status = null) =>
  apiRequest(`/api/collections/journals${status ? `?status=${encodeURIComponent(status)}` : ''}`);
export const backendUpsertJournalsBatch = (items) =>
  Array.isArray(items) && items.length > 0
    ? apiRequest('/api/collections/journals/batch', { method: 'POST', body: { items }, timeoutMs: 20000 })
    : Promise.resolve({ ok: true, available: true, saved: 0 });
export const backendUpdateJournalStatus = (journalId, status, catatan_pustakawan = '') =>
  apiRequest(`/api/collections/journals/${encodeURIComponent(journalId)}/status`, {
    method: 'PATCH',
    body: { status, catatan_pustakawan }
  });
export const backendIncrementJournalMetric = (journalId, field) =>
  apiRequest(`/api/collections/journals/${encodeURIComponent(journalId)}/metric`, {
    method: 'POST',
    body: { field }
  });
export const backendDeleteJournal = (journalId) =>
  apiRequest(`/api/collections/journals/${encodeURIComponent(journalId)}`, { method: 'DELETE' });
export const backendDeleteJournals = (ids) =>
  Array.isArray(ids) && ids.length > 0
    ? apiRequest('/api/collections/journals', { method: 'DELETE', body: { ids } })
    : Promise.resolve({ ok: true, deleted: 0 });

export const backendGetStaging = (status = 'pending') =>
  apiRequest(`/api/collections/staging${status ? `?status=${encodeURIComponent(status)}` : ''}`);
export const backendUpsertStagingBatch = (items) =>
  Array.isArray(items) && items.length > 0
    ? apiRequest('/api/collections/staging/batch', { method: 'POST', body: { items }, timeoutMs: 20000 })
    : Promise.resolve({ ok: true, available: true, saved: 0 });
export const backendApproveStaging = (stagingId, metadata, catatan_kurasi = '') =>
  apiRequest(`/api/collections/staging/${encodeURIComponent(stagingId)}/approve`, {
    method: 'POST',
    body: { metadata, catatan_kurasi }
  });
export const backendRejectStaging = (stagingId, catatan_kurasi = '') =>
  apiRequest(`/api/collections/staging/${encodeURIComponent(stagingId)}/reject`, {
    method: 'POST',
    body: { catatan_kurasi }
  });
export const backendDeleteStaging = (ids) =>
  Array.isArray(ids) && ids.length > 0
    ? apiRequest('/api/collections/staging', { method: 'DELETE', body: { ids } })
    : Promise.resolve({ ok: true, deleted: 0 });

export const backendFetchExternalOcr = (url) =>
  apiRequest('/api/collections/ocr/fetch', { method: 'POST', body: { url }, timeoutMs: 15000 });
export const backendGetOcrInbox = () => apiRequest('/api/collections/ocr/inbox');
export const backendPushOcrInbox = (items, catatan = 'Pemindaian OCR') =>
  apiRequest('/api/collections/ocr/ingest', { method: 'POST', body: { items, catatan }, timeoutMs: 15000 });

export const backendCacheRemoteCovers = (urls) =>
  Array.isArray(urls) && urls.length > 0
    ? apiRequest('/api/collections/covers/cache', { method: 'POST', body: { urls }, timeoutMs: 25000 })
    : Promise.resolve({ ok: true, results: {} });

/**
 * Mengunduh dan menyimpan cover URL eksternal (termasuk link tunnel OCR/API)
 * ke penyimpanan lokal backend (/api/collections/covers/...) agar tidak hilang saat offline/masuk ulang.
 */
export async function resolveLocalCoversOnRecords(records = []) {
  if (!Array.isArray(records) || records.length === 0) return records;
  const remoteUrls = Array.from(
    new Set(
      records
        .map((r) => String(r?.cover_url || '').trim())
        .filter((u) => /^https?:\/\//i.test(u))
    )
  );
  if (remoteUrls.length === 0) return records;

  try {
    const res = await backendCacheRemoteCovers(remoteUrls);
    const map = res?.ok && res.results && typeof res.results === 'object' ? res.results : null;
    if (!map) return records;

    return records.map((rec) => {
      const orig = String(rec?.cover_url || '').trim();
      const cachedUrl = orig && map[orig] ? map[orig] : null;
      if (!cachedUrl || cachedUrl === orig) return rec;
      return {
        ...rec,
        original_cover_url: rec.original_cover_url || orig,
        cover_url: cachedUrl
      };
    });
  } catch {
    return records;
  }
}

export const backendResetAllCollections = () =>
  apiRequest('/api/collections/reset', { method: 'DELETE' });

export const backendGetStore = (collectionName) =>
  apiRequest(`/api/collections/store/${encodeURIComponent(collectionName)}`);

export const backendUpsertStoreBatch = (collectionName, items) =>
  Array.isArray(items) && items.length > 0
    ? apiRequest(`/api/collections/store/${encodeURIComponent(collectionName)}/batch`, {
        method: 'POST',
        body: { items },
        timeoutMs: 15000
      })
    : Promise.resolve({ ok: true, available: true, saved: 0 });

export const backendDeleteStore = (collectionName, ids) =>
  Array.isArray(ids) && ids.length > 0
    ? apiRequest(`/api/collections/store/${encodeURIComponent(collectionName)}`, {
        method: 'DELETE',
        body: { ids }
      })
    : Promise.resolve({ ok: true, deleted: 0 });

/**
 * Menggabungkan data SQLite portal_records dengan cache LocalStorage & Firestore
 * sehingga penolakan auth Firestore atau snapshot kosong tidak menghapus data tersimpan di SQLite.
 */
export async function hydratePortalStore(collectionName, storageKey, firestoreItems = [], { sortDescBy = null } = {}) {
  const backendRes = await backendGetStore(collectionName);
  const backendItems = backendRes.ok && Array.isArray(backendRes.items) ? backendRes.items : [];
  const localItems = readLocalJsonArray(storageKey);
  const merged = mergeRecordsById(firestoreItems, backendItems, localItems.filter((x) => x && (x._pendingSync || x._backendSynced)));
  const finalItems = merged.length > 0 ? merged : (backendItems.length > 0 ? backendItems : localItems);
  if (sortDescBy && finalItems.length > 1) {
    finalItems.sort((a, b) => new Date(b[sortDescBy] || 0) - new Date(a[sortDescBy] || 0));
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify(finalItems));
    } catch (e) {}
  }
  return finalItems;
}

// ==============================================================================
// CLOUD FIRESTORE CHUNKED BATCH SYNC
// ==============================================================================

function toFirestorePayload(item) {
  const cleanDoc = sanitizeForFirestore(item);
  if (cleanDoc && typeof cleanDoc === 'object') {
    delete cleanDoc._pendingSync;
    delete cleanDoc._backendSynced;
  }
  return cleanDoc;
}

export async function syncBatchToFirestore(collectionName, items = []) {
  const summary = {
    firestoreConfigured: Boolean(isFirebaseConfigured() && db),
    attempted: 0,
    synced: 0,
    failed: 0,
    syncedIds: [],
    errors: []
  };

  if (!summary.firestoreConfigured || !Array.isArray(items) || items.length === 0) {
    return summary;
  }

  summary.attempted = items.length;
  const CHUNK_SIZE = 200;

  for (let start = 0; start < items.length; start += CHUNK_SIZE) {
    const chunk = items.slice(start, start + CHUNK_SIZE);
    try {
      const batch = writeBatch(db);
      chunk.forEach((item) => {
        batch.set(doc(db, collectionName, String(item.id)), toFirestorePayload(item));
      });
      await batch.commit();
      chunk.forEach((item) => {
        summary.synced += 1;
        summary.syncedIds.push(String(item.id));
      });
    } catch (batchErr) {
      const code = batchErr?.code || '';
      if (code === 'permission-denied' || code === 'unauthenticated') {
        chunk.forEach((item) => {
          summary.failed += 1;
          summary.errors.push({
            id: String(item.id),
            message: `[${code}] ${batchErr?.message || 'Akses tulis Firestore ditolak'}`
          });
        });
      } else {
        await Promise.all(
          chunk.map(async (item) => {
            try {
              await setDoc(doc(db, collectionName, String(item.id)), toFirestorePayload(item));
              summary.synced += 1;
              summary.syncedIds.push(String(item.id));
            } catch (err) {
              summary.failed += 1;
              summary.errors.push({
                id: String(item.id),
                message: `${err?.code ? `[${err.code}] ` : ''}${err?.message || 'Gagal menulis dokumen'}`
              });
            }
          })
        );
      }
    }
  }

  return summary;
}

export async function deleteIdsFromFirestoreQuietly(collectionName, ids = []) {
  if (!isFirebaseConfigured() || !db || !Array.isArray(ids) || ids.length === 0) return;
  await Promise.allSettled(
    ids.map((id) => deleteDoc(doc(db, collectionName, String(id))))
  );
}
