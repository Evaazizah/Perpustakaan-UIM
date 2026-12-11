/**
 * ==============================================================================
 * LAYANAN PEMBERSIH & RESET DATABASE KOSONG UNTUK PENGUJIAN MANDIRI
 * ==============================================================================
 * Membersihkan seluruh cache lokal (localStorage + IndexedDB) dan seluruh koleksi
 * dinamis Cloud Firestore agar sistem dan UI bersih dari nol (0 data).
 * Tidak menyembunyikan error Firestore apabila Security Rules menolak penghapusan.
 */

import { db, isFirebaseConfigured } from './firebase';
import { collection, getDocs, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { resetVisitorStats } from './visitorService';
import { idbClearAllStores, backendResetAllCollections } from './collectionStorage';

function clearOfflineIndexedDbQueue() {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(false);
      const req = indexedDB.open('uim_offline_db', 1);
      req.onsuccess = (e) => {
        try {
          const idb = e.target.result;
          if (!idb.objectStoreNames.contains('offline_write_queue')) {
            idb.close();
            return resolve(true);
          }
          const tx = idb.transaction(['offline_write_queue'], 'readwrite');
          tx.objectStore('offline_write_queue').clear();
          tx.oncomplete = () => {
            idb.close();
            resolve(true);
          };
          tx.onerror = () => {
            idb.close();
            resolve(false);
          };
        } catch (err) {
          resolve(false);
        }
      };
      req.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

export async function clearAllSystemData() {
  // 1. Bersihkan semua cache LocalStorage (termasuk bookmark per user & staf)
  const keysToClean = [
    'uim_digilib_books_cache_v1',
    'uim_digilib_books_cache_v5',
    'uim_digilib_members_cache_v5',
    'uim_digilib_circulation_cache_v5',
    'uim_digilib_ratings_cache_v1',
    'uim_digilib_bookmarks_cache_v1',
    'uim_digilib_staging_cache_v1',
    'uim_digilib_journals_cache_v1',
    'uim_digilib_news_cache_v1',
    'uim_digilib_notifications_cache_v1',
    'uim_digilib_read_notifs_ids_v1',
    'uim_digilib_feedback_cache_v1',
    'uim_digilib_staff_list_v1',
    'uim_digilib_visitor_stats_v2',
    'uim_digilib_visitor_session_v2',
    'uim_digilib_last_visit_date_v2',
    'uim_visitor_stats_v1',
    'uim_visitor_sessions_v1',
    'slims_system_config',
    'uim_slims_config_v1'
  ];

  if (typeof localStorage !== 'undefined') {
    keysToClean.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch (e) {}
    });

    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('uim_bookmarks_')) {
          localStorage.removeItem(key);
        }
      }
    } catch (e) {}
  }

  await clearOfflineIndexedDbQueue();
  await idbClearAllStores();
  const backendResetRes = await backendResetAllCollections();

  // Reset statistik pengunjung lokal (+ coba reset Firestore jika diizinkan)
  try {
    await resetVisitorStats();
  } catch (err) {
    console.warn('Gagal reset statistik pengunjung:', err);
  }

  const firestoreSummary = {
    configured: Boolean(isFirebaseConfigured() && db),
    deletedDocs: 0,
    wipedCollections: [],
    errors: []
  };

  // 2. Jika Cloud Firestore aktif, hapus dokumen seluruh koleksi dinamis
  if (isFirebaseConfigured() && db) {
    const collectionsToWipe = [
      'books',
      'loans',
      'ratings',
      'data_staging',
      'academic_journals',
      'news',
      'notifications',
      'feedbacks',
      'library_staff',
      'visitor_logs'
    ];

    for (const colName of collectionsToWipe) {
      try {
        const snap = await getDocs(collection(db, colName));
        let colDeleted = 0;
        for (const docItem of snap.docs) {
          await deleteDoc(doc(db, colName, docItem.id));
          colDeleted += 1;
          firestoreSummary.deletedDocs += 1;
        }
        firestoreSummary.wipedCollections.push({ collection: colName, deleted: colDeleted });
      } catch (err) {
        firestoreSummary.errors.push({
          collection: colName,
          code: err?.code || 'unknown',
          message: err?.message || `Gagal membersihkan koleksi ${colName}`
        });
      }
    }

    // Reset ringkasan statistik agregat visitor_stats/summary ke 0
    try {
      await setDoc(doc(db, 'visitor_stats', 'summary'), {
        todayDate: new Date().toISOString().split('T')[0],
        todayVisitors: 0,
        todayHits: 0,
        totalVisitors: 0,
        totalHits: 0,
        activeOnline: 0,
        activeSessions: {}
      });
    } catch (err) {
      firestoreSummary.errors.push({
        collection: 'visitor_stats',
        code: err?.code || 'unknown',
        message: err?.message || 'Gagal mereset visitor_stats/summary'
      });
    }

    // Bersihkan pengguna non-admin di koleksi 'users'
    try {
      const snapUsers = await getDocs(collection(db, 'users'));
      let usersDeleted = 0;
      for (const userDoc of snapUsers.docs) {
        const data = userDoc.data();
        const isStaffAdmin =
          data.role === 'admin' ||
          data.role === 'librarian' ||
          data.email?.includes('admin') ||
          data.email?.includes('pustakawan');
        if (!isStaffAdmin) {
          await deleteDoc(doc(db, 'users', userDoc.id));
          usersDeleted += 1;
          firestoreSummary.deletedDocs += 1;
        }
      }
      firestoreSummary.wipedCollections.push({ collection: 'users (non-admin)', deleted: usersDeleted });
    } catch (err) {
      firestoreSummary.errors.push({
        collection: 'users',
        code: err?.code || 'unknown',
        message: err?.message || 'Gagal membersihkan users non-admin'
      });
    }
  }

  const hasFirestoreErrors = firestoreSummary.errors.length > 0;
  return {
    success: !hasFirestoreErrors,
    firestoreSummary,
    message: hasFirestoreErrors
      ? `Cache lokal dibersihkan, namun ${firestoreSummary.errors.length} koleksi Firestore gagal dibersihkan (${firestoreSummary.errors[0].code}: ${firestoreSummary.errors[0].message}).`
      : `Seluruh cache lokal dan ${firestoreSummary.deletedDocs} dokumen Firestore berhasil dikosongkan.`
  };
}
