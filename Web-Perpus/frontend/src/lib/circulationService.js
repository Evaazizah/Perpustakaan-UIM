/**
 * ==============================================================================
 * LAYANAN SIRKULASI PEMINJAMAN: CLOUD FIRESTORE UTAMA
 * ==============================================================================
 * - Sumber data utama: Cloud Firestore koleksi 'loans'.
 * - LocalStorage digunakan sebagai cache lokal untuk resiliensi offline (PWA).
 * - Validasi ketat pada proses penyimpanan transaksi:
 *   1. Hanya buku fisik milik Perpustakaan UIM (is_uim_owned && is_physical) yang boleh dipinjam.
 *   2. Koleksi dari institusi luar hanya referensi dan ditolak jika diajukan peminjaman.
 *   3. Stok tersedia dihitung nyata (total_eksemplar - pinjaman aktif) dan harus > 0.
 *   4. Anggota harus terverifikasi (jika tercatat di data keanggotaan) dan tidak melebihi batas pinjam.
 */

import { db, isFirebaseConfigured } from './firebase';
import {
  collection,
  doc,
  setDoc,
  getDocs,
  updateDoc,
  onSnapshot
} from 'firebase/firestore';
import { getStoredBooks } from './bookService';
import { getStoredMembers } from './memberService';
import { COLLECTION_TYPES, isServerConfirmedEmptySnapshot, normalizeCollectionRecord } from './collectionService';
import { backendUpsertStoreBatch, hydratePortalStore } from './collectionStorage';

const STORAGE_KEY = 'uim_digilib_circulation_cache_v5';

export const INITIAL_LOANS = [];

export function getStoredLoans() {
  try {
    if (typeof localStorage === 'undefined') return INITIAL_LOANS;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_LOANS));
      return INITIAL_LOANS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_LOANS;
  } catch (e) {
    return INITIAL_LOANS;
  }
}

export function saveStoredLoans(loans) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loans));
  } catch (e) {
    console.error('Gagal menyimpan cache sirkulasi', e);
  }
}

/**
 * Hitung daftar transaksi aktif ('dipinjam' / 'terlambat') untuk suatu koleksi.
 */
export function getActiveLoansForBook(bookId, loans = null) {
  const list = Array.isArray(loans) ? loans : getStoredLoans();
  const cleanId = String(bookId);
  return list.filter(
    (l) => String(l.bookId) === cleanId && (l.status === 'dipinjam' || l.status === 'terlambat')
  );
}

/**
 * Menghitung ketersediaan fisik buku secara akurat berdasarkan kepemilikan & transaksi aktif.
 */
export function getBookAvailability(book, loans = null) {
  if (!book) {
    return {
      isUimOwned: false,
      isPhysical: false,
      totalCopies: 0,
      borrowedCount: 0,
      availableCopies: 0,
      canBorrow: false,
      reason: 'Koleksi tidak ditemukan.'
    };
  }

  const activeLoans = Array.isArray(loans)
    ? loans.filter((l) => l.status === 'dipinjam' || l.status === 'terlambat')
    : getActiveLoansForBook(book.id);

  const normalized = normalizeCollectionRecord(book, { activeLoans });
  const borrowedCount = activeLoans.filter((l) => String(l.bookId) === String(normalized.id)).length;
  const totalCopies = normalized.is_uim_owned ? Number(normalized.total_eksemplar ?? normalized.salin ?? 0) : 0;
  const availableCopies = normalized.is_uim_owned ? Math.max(0, totalCopies - borrowedCount) : 0;

  let canBorrow = false;
  let reason = '';

  if (!normalized.is_uim_owned) {
    reason = `Koleksi referensi eksternal milik ${normalized.owner_institution}.`;
  } else if (normalized.jenis_karya !== COLLECTION_TYPES.BUKU || !normalized.is_physical) {
    reason = 'Koleksi digital/non-fisik tidak melayani peminjaman fisik.';
  } else if (totalCopies <= 0 || availableCopies <= 0) {
    reason = 'Stok eksemplar fisik sedang kosong / seluruhnya dipinjam.';
  } else {
    canBorrow = true;
  }

  return {
    isUimOwned: normalized.is_uim_owned,
    isPhysical: normalized.is_physical,
    totalCopies,
    borrowedCount,
    availableCopies,
    canBorrow,
    reason
  };
}

/**
 * Sinkronisasi data sirkulasi langsung dari Cloud Firestore (koleksi 'loans')
 */
export async function syncLoansFromFirebase() {
  if (!isFirebaseConfigured() || !db) {
    return hydratePortalStore('loans', STORAGE_KEY, [], { sortDescBy: 'created_at' });
  }

  try {
    const colRef = collection(db, 'loans');
    const snapshot = await getDocs(colRef);
    const firestoreLoans = [];
    snapshot.forEach((docSnap) => {
      firestoreLoans.push({ id: docSnap.id, ...docSnap.data() });
    });

    if (firestoreLoans.length > 0 || isServerConfirmedEmptySnapshot(snapshot)) {
      return hydratePortalStore('loans', STORAGE_KEY, firestoreLoans, { sortDescBy: 'created_at' });
    }
  } catch (error) {
    console.warn('Gagal sinkronisasi sirkulasi dari Firestore, gunakan SQLite/cache:', error);
  }
  return hydratePortalStore('loans', STORAGE_KEY, [], { sortDescBy: 'created_at' });
}

/**
 * Mencatat transaksi peminjaman buku baru dengan validasi penuh aturan perpustakaan UIM.
 */
export async function createLoan({
  nim,
  nama,
  bookId,
  judul,
  cover_url,
  uid = '',
  maxLoans = 2,
  bookData = null
}) {
  const cleanNim = String(nim || '').trim();
  const cleanUid = String(uid || '').trim();
  const cleanBookId = String(bookId || '').trim();

  if (!cleanNim && !cleanUid) {
    throw new Error('Identitas peminjam (NIM/NIDN atau akun anggota terverifikasi) wajib diisi.');
  }
  if (!cleanBookId) {
    throw new Error('Koleksi buku yang akan dipinjam harus dipilih.');
  }

  // 1. Validasi keanggotaan bila data anggota tersedia
  const members = getStoredMembers();
  if (members.length > 0) {
    const matchedMember = members.find(
      (m) =>
        (cleanNim && (String(m.nim).trim() === cleanNim || String(m.nidn).trim() === cleanNim)) ||
        (cleanUid && String(m.uid || m.id).trim() === cleanUid)
    );
    if (matchedMember) {
      const memberStatus = matchedMember.status_verifikasi || matchedMember.status;
      if (memberStatus !== 'verified') {
        throw new Error('Peminjaman ditolak: Akun anggota belum terverifikasi oleh Pustakawan UIM.');
      }
    }
  }

  // 2. Validasi koleksi target dari katalog (kepemilikan UIM, fisik, dan ketersediaan stok)
  const storedBooks = getStoredBooks();
  const targetBook =
    storedBooks.find((b) => String(b.id) === cleanBookId) || bookData;

  if (!targetBook) {
    throw new Error('Peminjaman ditolak: Data koleksi tidak ditemukan di katalog perpustakaan.');
  }

  const loans = getStoredLoans();
  const availability = getBookAvailability(targetBook, loans);

  if (!availability.isUimOwned) {
    throw new Error(
      `Peminjaman ditolak: "${targetBook.judul}" merupakan referensi milik ${targetBook.owner_institution || targetBook.universitas || 'institusi luar'}, bukan inventaris Perpustakaan UIM.`
    );
  }
  if (!availability.isPhysical) {
    throw new Error(
      `Peminjaman ditolak: "${targetBook.judul}" bukan buku fisik yang dapat dipinjamkan.`
    );
  }
  if (!availability.canBorrow || availability.availableCopies <= 0) {
    throw new Error(
      `Peminjaman ditolak: Stok "${targetBook.judul}" sedang habis (${availability.borrowedCount}/${availability.totalCopies} eksemplar sedang dipinjam).`
    );
  }

  // 3. Validasi batas pinjam & duplikasi pinjaman aktif oleh peminjam yang sama
  const activeBorrowerLoans = loans.filter(
    (l) =>
      (l.status === 'dipinjam' || l.status === 'terlambat') &&
      ((cleanNim && String(l.nim).trim() === cleanNim) ||
        (cleanUid && String(l.uid).trim() === cleanUid))
  );

  if (activeBorrowerLoans.some((l) => String(l.bookId) === cleanBookId)) {
    throw new Error(`Peminjaman ditolak: Anda masih memiliki pinjaman aktif untuk buku "${targetBook.judul}".`);
  }

  if (activeBorrowerLoans.length >= (Number(maxLoans) || 2)) {
    throw new Error(
      `Peminjaman ditolak: Batas maksimal peminjaman (${Number(maxLoans) || 2} buku) telah tercapai.`
    );
  }

  const borrowDate = new Date();
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 7);

  const loanId = `trx-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;

  const newLoan = {
    id: loanId,
    uid: cleanUid,
    nim: cleanNim,
    nama: (nama || 'Civitas UIM').trim(),
    bookId: cleanBookId,
    judul: (judul || targetBook.judul || 'Koleksi Perpustakaan').trim(),
    cover_url: cover_url || targetBook.cover_url || '',
    owner_institution: targetBook.owner_institution || 'Universitas Islam Madura',
    tanggalPinjam: borrowDate.toISOString().split('T')[0],
    tanggalJatuhTempo: dueDate.toISOString().split('T')[0],
    tanggalKembali: null,
    status: 'dipinjam', // 'dipinjam' | 'kembali' | 'terlambat'
    denda: 0,
    perpanjangan: 0,
    created_at: new Date().toISOString()
  };

  const backendRes = await backendUpsertStoreBatch('loans', [newLoan]);
  const storedLoan = backendRes.ok ? { ...newLoan, _backendSynced: true } : newLoan;
  loans.unshift(storedLoan);
  saveStoredLoans(loans);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    try {
      const { enqueueOfflineAction } = await import('./offlineQueueService');
      await enqueueOfflineAction({
        action: 'CREATE_LOAN',
        collectionName: 'loans',
        payload: { nim: cleanNim, nama, bookId: cleanBookId, judul: newLoan.judul, cover_url: newLoan.cover_url, uid: cleanUid },
        meta: { summary: `Peminjaman "${newLoan.judul}" oleh ${newLoan.nama} (${cleanNim})` }
      });
    } catch (e) {
      console.warn('Gagal enqueue peminjaman offline:', e);
    }
    return newLoan;
  }

  if (isFirebaseConfigured() && db) {
    try {
      await setDoc(doc(db, 'loans', loanId), newLoan);
    } catch (err) {
      console.warn('Gagal menyimpan sirkulasi ke Firestore, simpan ke antrean IndexedDB:', err);
      try {
        const { enqueueOfflineAction } = await import('./offlineQueueService');
        await enqueueOfflineAction({
          action: 'CREATE_LOAN',
          collectionName: 'loans',
          payload: { nim: cleanNim, nama, bookId: cleanBookId, judul: newLoan.judul, cover_url: newLoan.cover_url, uid: cleanUid },
          meta: { summary: `Peminjaman "${newLoan.judul}" oleh ${newLoan.nama} (${cleanNim}) (Fallback)` }
        });
      } catch (e) {}
    }
  }

  return newLoan;
}

/**
 * Mengembalikan Buku
 */
export async function returnLoan(loanId) {
  const loans = getStoredLoans();
  const cleanId = String(loanId);
  const idx = loans.findIndex((l) => String(l.id) === cleanId);

  if (idx >= 0) {
    const returnDate = new Date();
    const dueDate = new Date(loans[idx].tanggalJatuhTempo);

    let denda = 0;
    if (returnDate > dueDate) {
      const diffTime = Math.abs(returnDate - dueDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      denda = diffDays * 500; // Tarif denda resmi Perpustakaan UIM: Rp 500 / hari / eksemplar
    }

    const updated = {
      ...loans[idx],
      tanggalKembali: returnDate.toISOString().split('T')[0],
      status: 'kembali',
      denda,
      updated_at: new Date().toISOString()
    };

    const backendRes = await backendUpsertStoreBatch('loans', [updated]);
    const storedUpdated = backendRes.ok ? { ...updated, _backendSynced: true } : updated;
    loans[idx] = storedUpdated;
    saveStoredLoans(loans);

    if (isFirebaseConfigured() && db) {
      try {
        await updateDoc(doc(db, 'loans', cleanId), {
          tanggalKembali: updated.tanggalKembali,
          status: 'kembali',
          denda: updated.denda,
          updated_at: updated.updated_at
        });
      } catch (err) {
        console.warn('Gagal update status pengembalian di Firestore:', err);
      }
    }

    return updated;
  }
  throw new Error('Data peminjaman tidak ditemukan');
}

/**
 * Perpanjang Peminjaman Buku (+7 Hari)
 */
export async function renewLoan(loanId) {
  const loans = getStoredLoans();
  const cleanId = String(loanId);
  const idx = loans.findIndex((l) => String(l.id) === cleanId);

  if (idx >= 0) {
    if ((loans[idx].perpanjangan || 0) >= 2) {
      throw new Error('Buku hanya dapat diperpanjang maksimal 2 kali.');
    }

    const currentDue = new Date(loans[idx].tanggalJatuhTempo);
    currentDue.setDate(currentDue.getDate() + 7);

    const updated = {
      ...loans[idx],
      tanggalJatuhTempo: currentDue.toISOString().split('T')[0],
      perpanjangan: (loans[idx].perpanjangan || 0) + 1,
      updated_at: new Date().toISOString()
    };

    const backendRes = await backendUpsertStoreBatch('loans', [updated]);
    const storedUpdated = backendRes.ok ? { ...updated, _backendSynced: true } : updated;
    loans[idx] = storedUpdated;
    saveStoredLoans(loans);

    if (isFirebaseConfigured() && db) {
      try {
        await updateDoc(doc(db, 'loans', cleanId), {
          tanggalJatuhTempo: updated.tanggalJatuhTempo,
          perpanjangan: updated.perpanjangan,
          updated_at: updated.updated_at
        });
      } catch (err) {
        console.warn('Gagal update perpanjangan di Firestore:', err);
      }
    }

    return updated;
  }
  throw new Error('Data peminjaman tidak ditemukan');
}

export function getLoansByNim(nim) {
  const loans = getStoredLoans();
  const cleanNim = String(nim).trim();
  return loans.filter((l) => String(l.nim).trim() === cleanNim);
}

export function getLoansByUid(uid) {
  const loans = getStoredLoans();
  const cleanUid = String(uid).trim();
  return loans.filter((l) => String(l.uid).trim() === cleanUid);
}

/**
 * Listener Real-time Transaksi Sirkulasi
 */
export function subscribeLoans(callback) {
  let cancelled = false;
  callback(getStoredLoans());
  hydratePortalStore('loans', STORAGE_KEY, [], { sortDescBy: 'created_at' }).then((items) => {
    if (!cancelled && items.length > 0) callback(items);
  });

  if (!isFirebaseConfigured() || !db) return () => { cancelled = true; };

  try {
    const colRef = collection(db, 'loans');
    const unsub = onSnapshot(
      colRef,
      async (snapshot) => {
        if (cancelled) return;
        const liveLoans = [];
        snapshot.forEach((docSnap) => {
          liveLoans.push({ id: docSnap.id, ...docSnap.data() });
        });
        if (liveLoans.length > 0 || isServerConfirmedEmptySnapshot(snapshot)) {
          const merged = await hydratePortalStore('loans', STORAGE_KEY, liveLoans, { sortDescBy: 'created_at' });
          if (!cancelled) callback(merged);
        }
      },
      (e) => {
        console.warn('Listener Firestore loans error:', e);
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
