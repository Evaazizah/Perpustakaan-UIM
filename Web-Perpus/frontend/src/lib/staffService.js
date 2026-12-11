/**
 * ==============================================================================
 * LAYANAN DATA STAF PUSTAKAWAN PERPUSTAKAAN UIM
 * ==============================================================================
 * Terintegrasi Cloud Firestore (koleksi 'library_staff') dan LocalStorage cache.
 * Mengikuti data aktual Firestore tanpa menyuntikkan data dummy ketika kosong.
 */

import { db, isFirebaseConfigured } from './firebase';
import { isServerConfirmedEmptySnapshot, sanitizeForFirestore } from './collectionService';
import { backendUpsertStoreBatch, backendDeleteStore, hydratePortalStore } from './collectionStorage';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  onSnapshot
} from 'firebase/firestore';

const STORAGE_KEY = 'uim_digilib_staff_list_v1';

export const DEFAULT_STAFF = [
  {
    id: 'staff-1',
    nama: 'Lathifah, S.Pd., S.I.Pust., M.SIP',
    jabatan: 'Kepala Perpustakaan',
    gelar: 'S.Pd., S.I.Pust., M.SIP',
    badge: 'Pimpinan UPT',
    inisial: 'LP',
    username: 'lathifah',
    email: 'perpustakaan@uim.ac.id',
    role: 'Kepala Perpustakaan',
    status: 'Aktif',
    deskripsi: 'Pengembangan visi keilmuan, penjaminan mutu akreditasi, pengadaan koleksi, dan kerja sama kemitraan antar perpustakaan.'
  },
  {
    id: 'staff-2',
    nama: 'Muqsith, S.Pd',
    jabatan: 'KABAG Sirkulasi',
    gelar: 'Sarjana Pendidikan (S.Pd.)',
    badge: 'Kepala Bagian',
    inisial: 'MS',
    username: 'muqsith',
    email: 'sirkulasi@uim.ac.id',
    role: 'KABAG Sirkulasi',
    status: 'Aktif',
    deskripsi: 'Layanan sirkulasi peminjaman, pengembalian, perpanjangan masa pinjam mandiri, dan surat bebas pustaka.'
  },
  {
    id: 'staff-3',
    nama: 'Effatul Azizah',
    jabatan: 'Admin',
    gelar: 'Administrasi & Layanan',
    badge: 'Front Desk & Admin',
    inisial: 'EA',
    username: 'admin',
    email: 'admin@uim.ac.id',
    role: 'Super Administrator',
    status: 'Aktif',
    deskripsi: 'Administrasi keanggotaan KTM, registrasi mandiri, presensi pengunjung & bantuan layanan pemustaka.'
  }
];

export function getStoredStaff() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

export function saveStoredStaff(staffList) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(staffList));
  } catch (e) {
    console.error('Gagal menyimpan cache staf', e);
  }
}

export async function syncStaffFromFirebase() {
  if (!isFirebaseConfigured() || !db || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return hydratePortalStore('library_staff', STORAGE_KEY, []);
  }

  try {
    const snapshot = await getDocs(collection(db, 'library_staff'));
    const list = [];
    snapshot.forEach((d) => list.push({ ...d.data(), id: d.id }));
    if (list.length > 0 || isServerConfirmedEmptySnapshot(snapshot)) {
      return hydratePortalStore('library_staff', STORAGE_KEY, list);
    }
  } catch (err) {
    console.warn('Gagal sinkronisasi library_staff dari Firestore:', err);
  }
  return hydratePortalStore('library_staff', STORAGE_KEY, []);
}

export async function addStaffMember(staffData) {
  const current = getStoredStaff();
  const newMember = {
    ...staffData,
    id: String(staffData.id || `staff-${Date.now()}`),
    status: staffData.status || 'Aktif',
    updatedAt: new Date().toISOString()
  };

  const backendRes = await backendUpsertStoreBatch('library_staff', [newMember]);
  const storedMember = backendRes.ok ? { ...newMember, _backendSynced: true } : { ...newMember };

  if (isFirebaseConfigured() && db) {
    try {
      const clean = sanitizeForFirestore(storedMember);
      delete clean._pendingSync;
      delete clean._backendSynced;
      await setDoc(doc(db, 'library_staff', newMember.id), clean);
    } catch (err) {
      const code = err?.code || '';
      const msg = `${code ? `[${code}] ` : ''}${err?.message || 'Gagal menyimpan staf ke Firestore'}`;
      if (code !== 'permission-denied' && code !== 'unauthenticated' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        console.error('Gagal simpan staf ke Firestore:', msg, err);
        throw new Error(msg);
      }
      storedMember._pendingSync = true;
    }
  }

  const updated = [...current, storedMember];
  saveStoredStaff(updated);
  return updated;
}

export async function updateStaffMember(staffId, updatedFields) {
  const cleanId = String(staffId);
  const current = getStoredStaff();
  const updated = current.map((item) =>
    String(item.id) === cleanId ? { ...item, ...updatedFields, updatedAt: new Date().toISOString() } : item
  );
  const target = updated.find((item) => String(item.id) === cleanId);

  if (target) {
    const backendRes = await backendUpsertStoreBatch('library_staff', [target]);
    if (backendRes.ok) target._backendSynced = true;
  }

  if (isFirebaseConfigured() && db && target) {
    try {
      const clean = sanitizeForFirestore(target);
      delete clean._pendingSync;
      delete clean._backendSynced;
      await setDoc(doc(db, 'library_staff', cleanId), clean, { merge: true });
    } catch (err) {
      const code = err?.code || '';
      const msg = `${code ? `[${code}] ` : ''}${err?.message || 'Gagal memperbarui staf di Firestore'}`;
      if (code !== 'permission-denied' && code !== 'unauthenticated' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        console.error('Gagal update staf di Firestore:', msg, err);
        throw new Error(msg);
      }
      target._pendingSync = true;
    }
  }

  saveStoredStaff(updated);
  return updated;
}

export async function deleteStaffMember(staffId) {
  const cleanId = String(staffId);
  const current = getStoredStaff();
  const target = current.find((item) => String(item.id) === cleanId);
  const isLocalOrBackendOnly = Boolean(target && (target._pendingSync || target._backendSynced));

  if (isFirebaseConfigured() && db) {
    try {
      await deleteDoc(doc(db, 'library_staff', cleanId));
    } catch (err) {
      if (!isLocalOrBackendOnly && err?.code !== 'permission-denied' && err?.code !== 'unauthenticated') {
        const msg = `${err?.code ? `[${err.code}] ` : ''}${err?.message || 'Gagal menghapus staf di Firestore'}`;
        console.error('Gagal hapus staf di Firestore:', msg, err);
        throw new Error(msg);
      }
    }
  }

  const updated = current.filter((item) => String(item.id) !== cleanId);
  saveStoredStaff(updated);
  backendDeleteStore('library_staff', [cleanId]).catch(() => {});
  return updated;
}

export async function resetStaffToDefault() {
  await backendUpsertStoreBatch('library_staff', DEFAULT_STAFF);
  if (isFirebaseConfigured() && db) {
    await Promise.allSettled(
      DEFAULT_STAFF.map((st) => setDoc(doc(db, 'library_staff', st.id), sanitizeForFirestore(st)))
    );
  }
  saveStoredStaff(DEFAULT_STAFF);
  return DEFAULT_STAFF;
}

export function subscribeStaff(callback) {
  let cancelled = false;
  callback(getStoredStaff());
  hydratePortalStore('library_staff', STORAGE_KEY, []).then((items) => {
    if (!cancelled && items.length > 0) callback(items);
  });

  if (isFirebaseConfigured() && db) {
    try {
      const unsub = onSnapshot(
        collection(db, 'library_staff'),
        async (snap) => {
          if (cancelled) return;
          const list = [];
          snap.forEach((d) => list.push({ ...d.data(), id: d.id }));
          if (!snap.empty || isServerConfirmedEmptySnapshot(snap)) {
            const merged = await hydratePortalStore('library_staff', STORAGE_KEY, list);
            if (!cancelled) callback(merged);
          }
        },
        (err) => {
          console.warn('Listener Firestore library_staff error:', err);
        }
      );
      return () => {
        cancelled = true;
        unsub();
      };
    } catch (err) {
      console.warn('Gagal pasang listener Firestore library_staff:', err);
    }
  }
  return () => { cancelled = true; };
}
