/**
 * ==============================================================================
 * LAYANAN KATALOG BIBLIOGRAFI BUKU: CLOUD FIRESTORE UTAMA
 * ==============================================================================
 * Sesuai Ketetapan Arsitektur:
 * - Sumber data utama: Cloud Firestore koleksi 'books'.
 * - LocalStorage digunakan sebagai cache lokal untuk resiliensi offline (PWA).
 * - Real-time sync via onSnapshot.
 * - Menggunakan collectionService untuk klasifikasi metadata, kepemilikan UIM vs
 *   referensi luar, ketersediaan fisik nyata, dan validasi cover.
 */

import { db, isFirebaseConfigured } from './firebase';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  updateDoc,
  onSnapshot
} from 'firebase/firestore';

import {
  COLLECTION_TYPES,
  buildDeduplicationIndex,
  classifyCollectionMetadata,
  findDuplicateMatch,
  isServerConfirmedEmptySnapshot,
  normalizeCollectionRecord,
  normalizeText,
  runOneTimeLegacyCacheCleanup,
  sanitizeCollectionId,
  sanitizeCoverUrl,
  sanitizeForFirestore,
  sweepInvalidCollectionRecords,
  validateCollectionRecord
} from './collectionService';
import {
  idbGetAll,
  idbDeleteIds,
  saveLocalAndIdb,
  readLocalJsonArray,
  mergeRecordsById,
  backendGetBooks,
  backendUpsertBooksBatch,
  backendUpdateBook,
  backendDeleteBooks,
  resolveLocalCoversOnRecords,
  syncBatchToFirestore,
  deleteIdsFromFirestoreQuietly
} from './collectionStorage';

const STORAGE_KEY = 'uim_digilib_books_cache_v5';
const LOANS_CACHE_KEY = 'uim_digilib_circulation_cache_v5';

function readCachedActiveLoans() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LOANS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((l) => l.status === 'dipinjam' || l.status === 'terlambat')
      : [];
  } catch (e) {
    return [];
  }
}

// Koleksi Awal Standar UIM & Buku Ilmiah Terverifikasi dari Berkas Crawling
const RAW_UIM_SEEDS = [
  {
    id: 'uim-b001',
    judul: 'Metodologi Penelitian Hukum Islam',
    penulis: 'Prof. Dr. H. Abdurrahman, M.Ag',
    kategori: 'Ilmu Agama Islam',
    isbn: '978-602-893-112-1',
    penerbit: 'UIM Press Pamekasan',
    universitas: 'Universitas Islam Madura',
    tahun_terbit: 2023,
    tahun: 2023,
    salin: 3,
    total_eksemplar: 3,
    lokasi_rak: 'Rak 101 - FAI',
    sinopsis: 'Panduan komprehensif metodologi penelitian hukum syariah, ushul fiqh kontemporer, dan studi kasus peradilan agama di Madura.',
    cover_url: 'https://images.unsplash.com/photo-1532012164546-f432f2e3edd4?w=600&auto=format&fit=crop&q=80',
    jenis_karya: 'buku',
    document_type: 'buku',
    is_uim_owned: true,
    ownership_status: 'uim_inventory',
    is_physical: true,
    source_name: 'Inventaris Perpustakaan UIM',
    manual_override: true,
    isPromoted: true,
    updatedAt: '2026-11-10T08:00:00.000Z'
  },
  {
    id: 'uim-b002',
    judul: 'Rekayasa Perangkat Lunak Modern dengan React & Python',
    penulis: 'Dr. Eng. Ahmad Zaini, S.T., M.T.',
    kategori: 'Teknologi Informasi',
    isbn: '978-602-623-224-3',
    penerbit: 'Informatika Press',
    universitas: 'Universitas Islam Madura',
    tahun_terbit: 2024,
    tahun: 2024,
    salin: 4,
    total_eksemplar: 4,
    lokasi_rak: 'Rak 204 - FT',
    sinopsis: 'Kupas tuntas arsitektur Single Page Application (SPA), Progressive Web App (PWA), FastAPI asinkron, dan integrasi Machine Learning.',
    cover_url: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=600&auto=format&fit=crop&q=80',
    jenis_karya: 'buku',
    document_type: 'buku',
    is_uim_owned: true,
    ownership_status: 'uim_inventory',
    is_physical: true,
    source_name: 'Inventaris Perpustakaan UIM',
    manual_override: true,
    isPromoted: true,
    updatedAt: '2026-11-10T08:00:00.000Z'
  },
  {
    id: 'uim-b003',
    judul: 'Kecerdasan Buatan & Sistem Rekomendasi Cerdas',
    penulis: 'M. Syafiuddin, M.Kom',
    kategori: 'Teknologi Informasi',
    isbn: '978-602-554-781-0',
    penerbit: 'Mitra Wacana Media',
    universitas: 'Universitas Islam Madura',
    tahun_terbit: 2023,
    tahun: 2023,
    salin: 2,
    total_eksemplar: 2,
    lokasi_rak: 'Rak 204 - FT',
    sinopsis: 'Membahas collaborative filtering, cosine similarity, matrix factorization SVD, dan implementasi scikit-learn praktis.',
    cover_url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&auto=format&fit=crop&q=80',
    jenis_karya: 'buku',
    document_type: 'buku',
    is_uim_owned: true,
    ownership_status: 'uim_inventory',
    is_physical: true,
    source_name: 'Inventaris Perpustakaan UIM',
    manual_override: true,
    isPromoted: true,
    updatedAt: '2026-11-10T08:00:00.000Z'
  },
  {
    id: 'uim-b004',
    judul: 'Ekonomi Syariah: Prinsip dan Praktik Perbankan Madura',
    penulis: 'Dr. Hj. Supriyatun, S.E., M.E.I',
    kategori: 'Ekonomi Islam',
    isbn: '978-602-112-990-4',
    penerbit: 'RajaGrafindo Persada',
    universitas: 'Universitas Islam Madura',
    tahun_terbit: 2022,
    tahun: 2022,
    salin: 2,
    total_eksemplar: 2,
    lokasi_rak: 'Rak 302 - FE',
    sinopsis: 'Analisis pembiayaan mudharabah, murabahah, dan potensi penguatan ekonomi berbasis pesantren di wilayah Madura.',
    cover_url: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=600&auto=format&fit=crop&q=80',
    jenis_karya: 'buku',
    document_type: 'buku',
    is_uim_owned: true,
    ownership_status: 'uim_inventory',
    is_physical: true,
    source_name: 'Inventaris Perpustakaan UIM',
    manual_override: true,
    isPromoted: true,
    updatedAt: '2026-11-10T08:00:00.000Z'
  }
];

export const INITIAL_SEEDS = RAW_UIM_SEEDS.map((b, idx) =>
  normalizeCollectionRecord(b, { index: idx })
);

/**
 * Migrasi eksplisit sekali jalan untuk menyalin 4 buku UIM (uim-b001..uim-b004)
 * ke koleksi Cloud Firestore 'books' dengan ID dokumen tetap tanpa duplikasi.
 * Tidak dijalankan otomatis saat membaca/menghapus agar data yang dihapus admin tidak muncul kembali.
 */
export async function migrateUimSeedsToFirestore() {
  if (!isFirebaseConfigured() || !db) {
    throw new Error('Firebase Cloud Firestore belum terkonfigurasi.');
  }
  const existingSnap = await getDocs(collection(db, 'books'));
  const existingIds = new Set(existingSnap.docs.map((d) => String(d.id)));
  const migratedIds = [];

  for (const seed of INITIAL_SEEDS) {
    const docId = String(seed.id);
    if (existingIds.has(docId)) continue;
    await setDoc(doc(db, 'books', docId), sanitizeForFirestore({ ...seed, id: docId }));
    migratedIds.push(docId);
  }
  return { totalSeeds: INITIAL_SEEDS.length, migratedIds };
}

/**
 * Deteksi jenis karya berbasis metadata: buku, jurnal, artikel, skripsi, atau perlu_verifikasi
 */
export function detectKaryaType(item) {
  return classifyCollectionMetadata(item).jenis_karya;
}

export function normalizeStoredBooksList(list = []) {
  const activeLoans = readCachedActiveLoans();
  const seenIds = new Set();
  const normalizedList = [];

  for (let i = 0; i < list.length; i++) {
    const raw = list[i];
    if (!raw || typeof raw !== 'object') continue;
    const idStr = String(raw.id || '');
    if (idStr && seenIds.has(idStr)) continue;

    const norm = normalizeCollectionRecord(raw, { activeLoans, index: i });

    // Jangan tampilkan item non-buku hasil kebocoran cache crawled lama di daftar buku
    if (
      (String(norm.id).startsWith('crawled-') || String(norm.id).startsWith('utm-')) &&
      norm.jenis_karya !== COLLECTION_TYPES.BUKU &&
      norm.jenis_karya !== COLLECTION_TYPES.PERLU_VERIFIKASI
    ) {
      continue;
    }

    seenIds.add(norm.id);
    normalizedList.push(norm);
  }

  return normalizedList;
}

function readExistingLocalPendingBooks() {
  return readLocalJsonArray(STORAGE_KEY).filter(
    (b) => b && (b._pendingSync === true || b._backendSynced === true)
  );
}

function mergeBookSources(...lists) {
  return normalizeStoredBooksList(mergeRecordsById(...lists));
}

export function getStoredBooks() {
  try {
    runOneTimeLegacyCacheCleanup();
    const parsed = readLocalJsonArray(STORAGE_KEY);
    if (parsed.length === 0) return [];
    return normalizeStoredBooksList(parsed);
  } catch (e) {
    return [];
  }
}

export function saveStoredBooks(books) {
  return saveLocalAndIdb('books', STORAGE_KEY, books);
}

/**
 * Mengekstrak dokumen snapshot Firestore 'books' tanpa menghapus cache lokal/IDB sebelum digabungkan.
 */
function extractBooksFromSnapshot(snapshot) {
  const firestoreBooks = [];
  snapshot.forEach((docSnap) => {
    firestoreBooks.push({ id: docSnap.id, ...docSnap.data() });
  });
  return {
    items: normalizeStoredBooksList(firestoreBooks),
    confirmedEmpty: isServerConfirmedEmptySnapshot(snapshot)
  };
}

/**
 * Sinkronisasi data katalog buku dari Cloud Firestore, Backend SQLite, dan IndexedDB
 */
export async function syncBooksFromFirebase() {
  runOneTimeLegacyCacheCleanup();
  const [idbBooks, backendRes] = await Promise.all([idbGetAll('books'), backendGetBooks()]);
  const localStored = getStoredBooks();
  const backendBooks = backendRes.ok && Array.isArray(backendRes.items) ? backendRes.items : [];

  let firestoreItems = [];
  let confirmedEmpty = false;
  if (isFirebaseConfigured() && db && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    try {
      const snapshot = await getDocs(collection(db, 'books'));
      const extracted = extractBooksFromSnapshot(snapshot);
      firestoreItems = extracted.items;
      confirmedEmpty = extracted.confirmedEmpty;
    } catch (error) {
      console.warn('Gagal sinkronisasi buku dari Firestore, mempertahankan cache lokal & backend:', error);
    }
  }

  const localPendingOrBackend = mergeBookSources(idbBooks, localStored).filter(
    (b) => !confirmedEmpty || b._pendingSync === true || b._backendSynced === true
  );
  const merged = mergeBookSources(firestoreItems, backendBooks, localPendingOrBackend);
  if (merged.length > 0 || (confirmedEmpty && backendBooks.length === 0)) {
    await saveStoredBooks(merged);
  }
  return merged;
}

/**
 * Normalisasi aman untuk nilai teks dari array, objek, angka, atau string
 */
export function normalizeString(val, fallback = '') {
  return normalizeText(val, fallback);
}

/**
 * Tambah Bibliografi Baru ke Firestore & Cache Lokal
 */
export async function addBibliografi(newBook) {
  const books = getStoredBooks();
  const activeLoans = readCachedActiveLoans();
  const bookId = sanitizeCollectionId(newBook.id, 'book', 0);

  const isUimOwned =
    typeof newBook.is_uim_owned === 'boolean'
      ? newBook.is_uim_owned
      : !newBook.universitas || /universitas islam madura|\buim\b/i.test(String(newBook.universitas));

  const book = normalizeCollectionRecord(
    {
      ...newBook,
      id: bookId,
      is_uim_owned: isUimOwned,
      source_name: newBook.source_name || newBook.source || (isUimOwned ? 'Input Manual Admin UIM' : 'Sumber Eksternal'),
      isPromoted: newBook.isPromoted !== false,
      updatedAt: new Date().toISOString()
    },
    { activeLoans }
  );

  const [bookWithLocalCover] = await resolveLocalCoversOnRecords([book]);
  const backendRes = await backendUpsertBooksBatch([bookWithLocalCover]);
  const savedRecord = backendRes.ok ? { ...bookWithLocalCover, _backendSynced: true } : { ...bookWithLocalCover };

  let firestoreSyncError = null;
  if (isFirebaseConfigured() && db) {
    try {
      const cleanDoc = sanitizeForFirestore(savedRecord);
      delete cleanDoc._pendingSync;
      delete cleanDoc._backendSynced;
      await setDoc(doc(db, 'books', savedRecord.id), cleanDoc);
    } catch (err) {
      const code = err?.code || '';
      const msg = `${code ? `[${code}] ` : ''}${err?.message || 'Gagal menyimpan buku ke Firestore'}`;
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const isAuthFallback = code === 'permission-denied' || code === 'unauthenticated';
      if (!isOffline && !isAuthFallback) {
        console.error('Gagal menyimpan buku ke Firestore:', msg, err);
        throw Object.assign(new Error(msg), { code });
      }
      firestoreSyncError = msg;
      savedRecord._pendingSync = true;
      savedRecord.firestoreSyncError = msg;
    }
  }

  const existingIdx = books.findIndex((b) => String(b.id) === book.id);
  if (existingIdx >= 0) {
    books[existingIdx] = savedRecord;
  } else {
    books.unshift(savedRecord);
  }
  saveStoredBooks(books);
  return firestoreSyncError ? savedRecord : savedRecord;
}

/**
 * Tambah Banyak Bibliografi Sekaligus (Batch Ingestion) dengan deduplikasi & klasifikasi metadata
 */
export async function addBibliografiBatch(booksArray) {
  if (!Array.isArray(booksArray) || booksArray.length === 0) {
    return Object.assign([], {
      syncSummary: { firestoreConfigured: isFirebaseConfigured(), backendSynced: false, attempted: 0, synced: 0, failed: 0, syncedIds: [], errors: [], sweptExisting: [], rejectedInvalid: [] }
    });
  }

  // Sapu bersih otomatis data lama yang korup/tidak valid di katalog buku saat data baru masuk
  const [idbBooks, backendResExisting] = await Promise.all([idbGetAll('books'), backendGetBooks()]);
  const rawExisting = mergeRecordsById(
    backendResExisting.ok && Array.isArray(backendResExisting.items) ? backendResExisting.items : [],
    idbBooks,
    getStoredBooks()
  );
  const { validItems: cleanExistingBooks, removedItems: sweptExisting } = sweepInvalidCollectionRecords(rawExisting);
  const books = normalizeStoredBooksList(cleanExistingBooks);
  if (sweptExisting.length > 0) {
    const sweptIds = sweptExisting.map((s) => s.id);
    await Promise.all([
      saveStoredBooks(books),
      backendDeleteBooks(sweptIds),
      deleteIdsFromFirestoreQuietly('books', sweptIds)
    ]);
  }

  const activeLoans = readCachedActiveLoans();
  const dedupIndex = buildDeduplicationIndex(books);
  const now = new Date().toISOString();

  const formattedBooks = [];
  const upsertMap = new Map();
  const rejectedInvalid = [];
  const willAttemptFirestore = Boolean(isFirebaseConfigured() && db);

  booksArray.forEach((newBook, idx) => {
    const isEnrichment = Boolean(newBook.__isEnrichment);
    const bookId = sanitizeCollectionId(newBook.id, 'book', idx);
    const cleanInput = { ...newBook };
    delete cleanInput.__isEnrichment;
    delete cleanInput.__legacyDocId;
    delete cleanInput.__legacyAction;

    const normalized = normalizeCollectionRecord(
      {
        ...cleanInput,
        id: bookId,
        isPromoted: typeof cleanInput.isPromoted === 'boolean' ? cleanInput.isPromoted : false,
        updatedAt: now
      },
      { activeLoans, index: idx }
    );

    const validation = validateCollectionRecord(normalized, newBook);
    if (!validation.valid) {
      rejectedInvalid.push({
        id: normalized.id,
        judul: String(newBook?.judul || newBook?.title || normalized.judul || `Buku #${idx + 1}`),
        reason: validation.reason
      });
      return;
    }

    if (isEnrichment) {
      const tagged = willAttemptFirestore ? { ...normalized, _pendingSync: true } : normalized;
      upsertMap.set(tagged.id, tagged);
      formattedBooks.push(tagged);
      return;
    }

    const dup = findDuplicateMatch(normalized, dedupIndex);
    if (dup) {
      return;
    }

    const tagged = willAttemptFirestore ? { ...normalized, _pendingSync: true } : normalized;
    formattedBooks.push(tagged);
    if (normalized.doi) dedupIndex.set(`doi:${normalized.doi.toLowerCase()}`, normalized);
    if (normalized.isbn) dedupIndex.set(`isbn:${normalized.isbn.replace(/[^0-9Xx]/g, '').toLowerCase()}`, normalized);
  });

  if (formattedBooks.length === 0) {
    return Object.assign([], {
      syncSummary: {
        firestoreConfigured: isFirebaseConfigured(),
        backendSynced: false,
        attempted: 0,
        synced: 0,
        failed: 0,
        syncedIds: [],
        errors: [],
        sweptExisting,
        rejectedInvalid
      }
    });
  }

  const booksWithLocalCovers = await resolveLocalCoversOnRecords(formattedBooks);
  const backendRes = await backendUpsertBooksBatch(booksWithLocalCovers);
  const savedBatch = backendRes.ok
    ? booksWithLocalCovers.map((b) => ({ ...b, _backendSynced: true }))
    : booksWithLocalCovers;

  const remainingBooks = books.map((b) => {
    if (!upsertMap.has(String(b.id))) return b;
    const up = upsertMap.get(String(b.id));
    return backendRes.ok ? { ...up, _backendSynced: true } : up;
  });
  const newlyAdded = savedBatch.filter((b) => !books.some((old) => String(old.id) === String(b.id)));
  const updatedBooks = [...newlyAdded, ...remainingBooks];
  await saveStoredBooks(updatedBooks);

  const fsSummary = await syncBatchToFirestore('books', savedBatch);
  const syncSummary = {
    ...fsSummary,
    backendSynced: Boolean(backendRes.ok),
    sweptExisting,
    rejectedInvalid
  };

  if (fsSummary.syncedIds.length > 0) {
    const syncedSet = new Set(fsSummary.syncedIds.map(String));
    const finalized = updatedBooks.map((b) => {
      if (syncedSet.has(String(b.id))) {
        const copy = { ...b };
        delete copy._pendingSync;
        return copy;
      }
      return b;
    });
    await saveStoredBooks(finalized);
  }
  if (fsSummary.failed > 0) {
    console.warn(`Peringatan sinkronisasi batch buku Firestore: ${fsSummary.failed}/${fsSummary.attempted} gagal.`, fsSummary.errors);
  }

  return Object.assign(savedBatch, { syncSummary });
}

/**
 * Pembaruan Metadata Koleksi
 */
export async function updateBibliografi(id, updatedFields) {
  const books = getStoredBooks();
  const activeLoans = readCachedActiveLoans();
  const cleanId = String(id);
  const idx = books.findIndex((b) => String(b.id) === cleanId);
  const baseRecord = idx >= 0 ? books[idx] : { id: cleanId };

  const normalizedPatch =
    updatedFields && updatedFields.salin !== undefined && updatedFields.total_eksemplar === undefined
      ? { ...updatedFields, total_eksemplar: updatedFields.salin }
      : updatedFields;

  const merged = {
    ...baseRecord,
    ...normalizedPatch,
    id: baseRecord.id,
    updatedAt: new Date().toISOString()
  };
  const updated = normalizeCollectionRecord(merged, { activeLoans });

  const [updatedWithLocalCover] = await resolveLocalCoversOnRecords([updated]);
  const backendRes = await backendUpdateBook(cleanId, updatedWithLocalCover);
  const savedUpdated = backendRes.ok ? { ...updatedWithLocalCover, _backendSynced: true } : { ...updatedWithLocalCover };

  if (isFirebaseConfigured() && db) {
    try {
      const cleanDoc = sanitizeForFirestore(savedUpdated);
      delete cleanDoc._pendingSync;
      delete cleanDoc._backendSynced;
      await setDoc(doc(db, 'books', cleanId), cleanDoc, { merge: true });
    } catch (err) {
      const code = err?.code || '';
      const msg = `${code ? `[${code}] ` : ''}${err?.message || 'Gagal memperbarui buku di Firestore'}`;
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const isAuthFallback = code === 'permission-denied' || code === 'unauthenticated';
      if (!isOffline && !isAuthFallback) {
        console.error('Gagal update buku di Firestore:', msg, err);
        throw Object.assign(new Error(msg), { code });
      }
      savedUpdated._pendingSync = true;
      savedUpdated.firestoreSyncError = msg;
    }
  }

  if (idx >= 0) {
    books[idx] = savedUpdated;
  } else {
    books.unshift(savedUpdated);
  }
  await saveStoredBooks(books);

  return savedUpdated;
}

/**
 * Hapus Bibliografi Buku di Cloud Firestore & Cache Lokal
 * Tidak menyembunyikan error Firestore dan mengembalikan ringkasan hasil penghapusan.
 */
export async function deleteBibliografi(idsToDelete) {
  const rawList = Array.isArray(idsToDelete) ? idsToDelete : [idsToDelete];
  const cleanIds = [...new Set(rawList.map((id) => String(id || '').trim()).filter(Boolean))];
  const books = getStoredBooks();

  const syncSummary = {
    firestoreConfigured: Boolean(isFirebaseConfigured() && db),
    attempted: cleanIds.length,
    deleted: 0,
    failed: 0,
    deletedIds: [],
    errors: []
  };

  if (cleanIds.length === 0) {
    return Object.assign(books, { syncSummary });
  }

  if (isFirebaseConfigured() && db) {
    const results = await Promise.allSettled(
      cleanIds.map(async (id) => {
        await deleteDoc(doc(db, 'books', id));
        return id;
      })
    );

    const localOnlySet = new Set(
      books.filter((b) => b._pendingSync === true || b._backendSynced === true).map((b) => String(b.id))
    );

    results.forEach((res, idx) => {
      const targetId = cleanIds[idx];
      if (res.status === 'fulfilled' || localOnlySet.has(targetId)) {
        syncSummary.deleted += 1;
        syncSummary.deletedIds.push(targetId);
      } else {
        const err = res.reason;
        const code = err?.code || 'unknown';
        const message = `${code !== 'unknown' ? `[${code}] ` : ''}${err?.message || 'Gagal menghapus dokumen di Firestore'}`;
        syncSummary.failed += 1;
        syncSummary.errors.push({ id: targetId, code, message });
      }
    });

    const deletedSet = new Set(syncSummary.deletedIds);
    const remaining = books.filter((b) => !deletedSet.has(String(b.id)));
    saveStoredBooks(remaining);
    if (syncSummary.deletedIds.length > 0) {
      await idbDeleteIds('books', syncSummary.deletedIds);
      await backendDeleteBooks(syncSummary.deletedIds);
    }

    if (syncSummary.failed > 0) {
      const firstErr = syncSummary.errors[0];
      console.error('Gagal menghapus data di Firestore:', syncSummary.errors);
      const failureError = new Error(
        `Gagal menghapus ${syncSummary.failed}/${syncSummary.attempted} data di Firestore: ${firstErr.message}`
      );
      failureError.code = firstErr.code;
      failureError.syncSummary = syncSummary;
      throw failureError;
    }

    return Object.assign(remaining, { syncSummary });
  }

  const cleanSet = new Set(cleanIds);
  const filtered = books.filter((b) => !cleanSet.has(String(b.id)));
  syncSummary.deleted = cleanIds.length;
  syncSummary.deletedIds = cleanIds;
  saveStoredBooks(filtered);
  await idbDeleteIds('books', cleanIds);
  await backendDeleteBooks(cleanIds);

  return Object.assign(filtered, { syncSummary });
}

/**
 * Listener Real-time Katalog Buku (Firestore + Backend SQLite + IndexedDB)
 */
export function subscribeBooks(callback) {
  let cancelled = false;
  callback(getStoredBooks());

  (async () => {
    const [idbBooks, backendRes] = await Promise.all([idbGetAll('books'), backendGetBooks()]);
    if (cancelled) return;
    const backendBooks = backendRes.ok && Array.isArray(backendRes.items) ? backendRes.items : [];
    const hydrated = mergeBookSources(backendBooks, idbBooks, getStoredBooks());
    if (hydrated.length > 0) {
      await saveStoredBooks(hydrated);
      if (!cancelled) callback(hydrated);
    }
  })();

  if (!isFirebaseConfigured() || !db) return () => { cancelled = true; };

  try {
    const colRef = collection(db, 'books');
    const unsub = onSnapshot(
      colRef,
      async (snapshot) => {
        if (cancelled) return;
        const { items: firestoreItems, confirmedEmpty } = extractBooksFromSnapshot(snapshot);
        const [idbBooks, backendRes] = await Promise.all([idbGetAll('books'), backendGetBooks()]);
        if (cancelled) return;
        const backendBooks = backendRes.ok && Array.isArray(backendRes.items) ? backendRes.items : [];
        const localOnly = mergeBookSources(idbBooks, readExistingLocalPendingBooks()).filter(
          (b) => !confirmedEmpty || b._pendingSync === true || b._backendSynced === true
        );
        const merged = mergeBookSources(firestoreItems, backendBooks, localOnly);
        await saveStoredBooks(merged);
        if (!cancelled) callback(merged);
      },
      (err) => {
        console.warn('Listener Firestore books error (mempertahankan cache lokal yang valid):', err);
      }
    );
    return () => {
      cancelled = true;
      unsub();
    };
  } catch (e) {
    return () => { cancelled = true; };
  }
}

export function clearAllBooks() {
  saveStoredBooks([]);
  return [];
}
