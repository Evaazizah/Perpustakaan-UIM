/**
 * ==============================================================================
 * LAYANAN BERITA & WARTA PERPUSTAKAAN UIM
 * ==============================================================================
 * Terintegrasi Cloud Firestore (koleksi 'news') dan LocalStorage cache.
 * Bersih dari data mock (default []) sehingga siap diuji mandiri.
 * Hanya pengguna dengan peran 'admin' (pustakawan) yang diizinkan menambah/menghapus berita.
 */

import { db, isFirebaseConfigured } from './firebase';
import { isServerConfirmedEmptySnapshot } from './collectionService';
import { backendUpsertStoreBatch, backendDeleteStore, hydratePortalStore } from './collectionStorage';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  updateDoc,
  onSnapshot
} from 'firebase/firestore';

const STORAGE_KEY = 'uim_digilib_news_cache_v1';

/**
 * Mengambil cache berita lokal (Default [] bersih tanpa seed dummy)
 */
export function getStoredNews() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/**
 * Menyimpan cache berita ke LocalStorage
 */
export function saveStoredNews(newsList) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newsList));
  } catch (e) {
    console.error('Gagal menyimpan cache berita', e);
  }
}

/**
 * Sinkronisasi data berita langsung dari Cloud Firestore (koleksi 'news')
 */
export async function syncNewsFromFirebase() {
  if (!isFirebaseConfigured() || !db) {
    return hydratePortalStore('news', STORAGE_KEY, [], { sortDescBy: 'createdAt' });
  }

  try {
    const colRef = collection(db, 'news');
    const snapshot = await getDocs(colRef);
    const firestoreNews = [];
    snapshot.forEach((docSnap) => {
      firestoreNews.push({ id: docSnap.id, ...docSnap.data() });
    });

    if (firestoreNews.length > 0 || isServerConfirmedEmptySnapshot(snapshot)) {
      return hydratePortalStore('news', STORAGE_KEY, firestoreNews, { sortDescBy: 'createdAt' });
    }
  } catch (error) {
    console.warn('Gagal sinkronisasi berita dari Firestore:', error);
  }
  return hydratePortalStore('news', STORAGE_KEY, [], { sortDescBy: 'createdAt' });
}

/**
 * Berlangganan (Real-time Subscribe) Data Berita (Firestore + SQLite)
 */
export function subscribeNews(callback) {
  let cancelled = false;
  callback(getStoredNews());
  hydratePortalStore('news', STORAGE_KEY, [], { sortDescBy: 'createdAt' }).then((items) => {
    if (!cancelled && items.length > 0) callback(items);
  });

  if (!isFirebaseConfigured() || !db) {
    return () => { cancelled = true; };
  }

  try {
    const colRef = collection(db, 'news');
    const unsubscribe = onSnapshot(
      colRef,
      async (snapshot) => {
        if (cancelled) return;
        const liveNews = [];
        snapshot.forEach((docSnap) => {
          liveNews.push({ id: docSnap.id, ...docSnap.data() });
        });
        if (liveNews.length > 0 || isServerConfirmedEmptySnapshot(snapshot)) {
          const merged = await hydratePortalStore('news', STORAGE_KEY, liveNews, { sortDescBy: 'createdAt' });
          if (!cancelled) callback(merged);
        }
      },
      (error) => {
        console.warn('News snapshot error:', error);
        callback(getStoredNews());
      }
    );
    return () => {
      cancelled = true;
      unsubscribe();
    };
  } catch (err) {
    return () => { cancelled = true; };
  }
}

/**
 * Menambahkan Berita Baru (Khusus Admin Pustakawan)
 * @param {Object} data - { title, category, author, image, summary, content }
 */
export async function addNewsItem(data) {
  const currentNews = getStoredNews();
  const id = `news-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date();

  const formattedDate = now.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const newNews = {
    id,
    title: String(data.title || '').trim(),
    category: String(data.category || 'Literasi Digital').trim(),
    author: String(data.author || 'Humas UPT Perpustakaan UIM').trim(),
    date: formattedDate,
    image: String(
      data.image ||
        'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=800&auto=format&fit=crop&q=80'
    ).trim(),
    summary: String(data.summary || '').trim(),
    content: String(data.content || '').trim(),
    createdAt: now.toISOString()
  };

  const backendRes = await backendUpsertStoreBatch('news', [newNews]);
  const storedNews = backendRes.ok ? { ...newNews, _backendSynced: true } : newNews;
  const updatedList = [storedNews, ...currentNews];
  saveStoredNews(updatedList);

  if (isFirebaseConfigured() && db) {
    try {
      await setDoc(doc(db, 'news', id), newNews);
    } catch (err) {
      console.warn('Gagal menyimpan berita ke Firestore:', err);
    }
  }

  return newNews;
}

/**
 * Menghapus Berita (Khusus Admin)
 */
export async function deleteNewsItem(newsId) {
  const currentNews = getStoredNews();
  const filtered = currentNews.filter((item) => String(item.id) !== String(newsId));
  saveStoredNews(filtered);
  backendDeleteStore('news', [String(newsId)]).catch(() => {});

  if (isFirebaseConfigured() && db) {
    try {
      await deleteDoc(doc(db, 'news', String(newsId)));
    } catch (err) {
      console.warn('Gagal menghapus berita dari Firestore:', err);
    }
  }

  return filtered;
}

