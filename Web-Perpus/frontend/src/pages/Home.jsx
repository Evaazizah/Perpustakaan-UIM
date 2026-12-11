import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { getStoredBooks, syncBooksFromFirebase, subscribeBooks, deleteBibliografi } from '../lib/bookService';
import { getStoredJournals, syncJournalsFromFirebase, subscribeJournals } from '../lib/journalService';
import {
  COLLECTION_TYPES,
  buildDeduplicationIndex,
  classifyCollectionMetadata,
  findDuplicateMatch,
  normalizeCollectionRecord
} from '../lib/collectionService';
import { matchesSubjectCategory } from '../components/SubjectCards';
import { getStoredMembers, syncMembersFromFirebase, subscribeMembers, countPendingVerifications } from '../lib/memberService';
import {
  getStoredLoans,
  syncLoansFromFirebase,
  subscribeLoans,
  getLoansByNim,
  createLoan,
  renewLoan
} from '../lib/circulationService';
import { isFirebaseConfigured } from '../lib/firebase';
import { getRecommendationsForUser } from '../lib/recommendationEngine';
import { saveUserRating, subscribeRatings, fetchAllRatings } from '../lib/ratingService';
import { fetchUserBookmarks, toggleBookmark } from '../lib/bookmarkService';
import HeroBanner from '../components/HeroBanner';
import QuickAccessRow from '../components/QuickAccessRow';
import ThreeCardsHub from '../components/ThreeCardsHub';
import BookCard from '../components/BookCard';
import CollectionDetailPage from '../components/CollectionDetailPage';
import StudentCardModal from '../components/StudentCardModal';
import AdminQuickAddModal from '../components/AdminQuickAddModal';
import VisitorCounterWidget from '../components/VisitorCounterWidget';
import JournalPortalModal from '../components/JournalPortalModal';
import NewsPortalModal from '../components/NewsPortalModal';
import NotificationModal from '../components/NotificationModal';
import FeedbackModal from '../components/FeedbackModal';
import UimLogo from '../components/UimLogo';
import {
  BookOpen,
  Sparkles,
  Clock,
  MapPin,
  Award,
  CheckCircle2,
  FileCheck,
  Search,
  BookMarked,
  ArrowRight,
  ShieldCheck,
  Wifi,
  Coffee,
  MessageSquare,
  Flame,
  Zap,
  RefreshCw,
  ExternalLink,
  Plus,
  UserCheck,
  CreditCard,
  GraduationCap,
  RotateCw,
  Sliders,
  Filter,
  Check,
  X,
  Globe2,
  BookPlus,
  FileText,
  Newspaper,
  Instagram,
  Facebook,
  Youtube
} from 'lucide-react';

export default function Home({
  currentUser,
  activeTab = 'beranda',
  setActiveTab,
  searchQuery,
  setSearchQuery,
  onOpenAuth,
  onSwitchToAdmin,
  onOpenAdminVerification,
  onOpenProfile,
  onNavigateView,
  initialSelectedCollection = null,
  resetDetailSignal = 0
}) {
  const [books, setBooks] = useState(getStoredBooks());
  const [academicWorks, setAcademicWorks] = useState(getStoredJournals());
  const [loans, setLoans] = useState(getStoredLoans());
  const [ratings, setRatings] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [selectedYear, setSelectedYear] = useState('Semua');
  const [selectedType, setSelectedType] = useState('semua'); // 'semua' | 'buku' | 'jurnal' | 'artikel' | 'skripsi' | 'perlu_verifikasi'
  const [visibleCount, setVisibleCount] = useState(24);
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [catalogTab, setCatalogTab] = useState('popular'); // 'popular' | 'newest' | 'all'
  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [focusedBookModal, setFocusedBookModal] = useState(null);
  const { t } = useLanguage();

  // Modals
  const [isStudentCardOpen, setIsStudentCardOpen] = useState(false);
  const [isAdminQuickAddOpen, setIsAdminQuickAddOpen] = useState(false);

  // Novelty Academic Service Modals (Khas Perpustakaan UNUSA / SLiMS 9)
  const [serviceModal, setServiceModal] = useState(null); // 'repositori' | 'bebas-pustaka' | 'turnitin' | 'ejournal' | 'usulan-buku' | null
  const [bookSuggestion, setBookSuggestion] = useState({ judul: '', pengarang: '', penerbit: '', prodi: '', alasan: '' });
  const [checkNimBebasPustaka, setCheckNimBebasPustaka] = useState('');
  const [bebasPustakaResult, setBebasPustakaResult] = useState(null);

  // Mahasiswa states
  const [studentLoans, setStudentLoans] = useState([]);
  const [pendingVerifications, setPendingVerifications] = useState(0);

  // ID pengguna yang konsisten (null jika Guest / belum login)
  const activeUserId = currentUser ? (currentUser.uid || currentUser.id) : null;

  // 1. Sinkronisasi Data Real-Time Cloud Firestore (Buku, Rating, Sirkulasi, Anggota)
  useEffect(() => {
    if (activeTab === 'katalog' && !searchQuery) {
      setSelectedType('buku');
      setVisibleCount(24);
    } else if (activeTab === 'beranda') {
      setSelectedType('semua');
    }
  }, [activeTab]);

  // Buka langsung detail buku saat diarahkan dari daftar Admin
  useEffect(() => {
    if (!initialSelectedCollection?.item) return;
    const targetItem = initialSelectedCollection.item;
    const jenis = targetItem.jenis_karya || classifyCollectionMetadata(targetItem).jenis_karya;
    setSelectedCategory('Semua');
    setSelectedYear('Semua');
    setCatalogTab('all');
    if (jenis && jenis !== COLLECTION_TYPES.PERLU_VERIFIKASI) {
      setSelectedType(jenis);
    } else {
      setSelectedType('semua');
    }
    setFocusedBookModal({
      item: targetItem,
      nonce: initialSelectedCollection.nonce || Date.now()
    });
  }, [initialSelectedCollection]);

  useEffect(() => {
    if (resetDetailSignal > 0) {
      setFocusedBookModal(null);
    }
  }, [resetDetailSignal]);

  useEffect(() => {
    // a. Listener katalog buku
    const unsubBooks = subscribeBooks((liveBooks) => {
      setBooks(liveBooks);
    });

    // b. Listener rating real-time (Collaborative Filtering)
    const unsubRatings = subscribeRatings((liveRatings) => {
      setRatings(liveRatings);
    });

    // c. Listener pinjaman real-time
    const unsubLoans = subscribeLoans((liveLoans) => {
      setLoans(liveLoans);
      if (currentUser?.nim) {
        setStudentLoans(liveLoans.filter((l) => String(l.nim).trim() === String(currentUser.nim).trim()));
      } else {
        setStudentLoans([]);
      }
    });

    // d. Listener jumlah verifikasi anggota
    const unsubMembers = subscribeMembers(() => {
      setPendingVerifications(countPendingVerifications());
    });

    // e. Listener karya ilmiah & repositori (jurnal, artikel, skripsi)
    const unsubJournals = subscribeJournals((liveJournals) => {
      setAcademicWorks(liveJournals);
    });

    // Inisialisasi sinkronisasi cloud & backend lokal jika tersedia
    syncBooksFromFirebase();
    syncJournalsFromFirebase();
    if (isFirebaseConfigured()) {
      syncMembersFromFirebase();
      syncLoansFromFirebase();
      fetchAllRatings();
    }

    return () => {
      unsubBooks();
      unsubRatings();
      unsubLoans();
      unsubMembers();
      unsubJournals();
    };
  }, [currentUser]);

  // Muat status bookmark buku pengguna
  useEffect(() => {
    const loadBookmarks = async () => {
      const uid = currentUser?.uid || currentUser?.id || currentUser?.nim || 'local_guest';
      const bMarks = await fetchUserBookmarks(uid);
      setBookmarkedIds(new Set(bMarks.map((b) => String(b.id))));
    };
    loadBookmarks();
  }, [currentUser]);

  const handleToggleBookmark = async (book) => {
    const uid = currentUser?.uid || currentUser?.id || currentUser?.nim || 'local_guest';
    const res = await toggleBookmark(uid, book);
    setBookmarkedIds(new Set(res.bookmarks.map((b) => String(b.id))));
    showToast(
      res.isBookmarked
        ? `Buku "${book.judul}" disimpan ke Favorit!`
        : `Buku "${book.judul}" dihapus dari Favorit.`
    );
  };

  // Map rating user saat ini
  const userRatingsMap = useMemo(() => {
    const map = {};
    if (!activeUserId) return map;
    ratings.forEach((r) => {
      if (String(r.id_user) === String(activeUserId)) {
        map[String(r.id_buku)] = Number(r.nilai_rating);
      }
    });
    return map;
  }, [ratings, activeUserId]);

  const activeLoans = useMemo(
    () => loans.filter((l) => l.status === 'dipinjam' || l.status === 'terlambat'),
    [loans]
  );

  // Pinjaman aktif milik user yang sedang login (berbasis data sirkulasi nyata)
  const borrowedIds = useMemo(() => {
    if (!currentUser) return new Set();
    const userNim = String(currentUser.nim || currentUser.nidn || '').trim();
    const userUid = String(currentUser.uid || currentUser.id || '').trim();
    return new Set(
      activeLoans
        .filter(
          (l) =>
            (userNim && String(l.nim).trim() === userNim) ||
            (userUid && String(l.uid).trim() === userUid)
        )
        .map((l) => String(l.bookId))
    );
  }, [activeLoans, currentUser]);

  // Katalog Terpadu Bebas Duplikasi: Books + Academic Works (Jurnal, Artikel & Prosiding, Skripsi)
  const allCollections = useMemo(() => {
    const isVisibleInOpac = (item) =>
      !(item?.sembunyikan_opac === 'sembunyikan' || item?.isHiddenInOpac === true);
    const normalizedBooks = books
      .filter(isVisibleInOpac)
      .map((b, idx) => normalizeCollectionRecord(b, { activeLoans, index: idx }));
    const dedupIndex = buildDeduplicationIndex(normalizedBooks);
    const seenIds = new Set(normalizedBooks.map((b) => String(b.id)));
    const combined = [...normalizedBooks];

    academicWorks.forEach((w, idx) => {
      if ((w.status || 'published') !== 'published') return;
      if (!isVisibleInOpac(w)) return;
      const idStr = String(w.id || '');
      if (seenIds.has(idStr)) return;
      const normWork = normalizeCollectionRecord(w, { activeLoans, index: idx });
      if (!isVisibleInOpac(normWork)) return;
      if (findDuplicateMatch(normWork, dedupIndex)) return;
      seenIds.add(idStr);
      combined.push(normWork);
    });

    return combined;
  }, [books, academicWorks, activeLoans]);

  // 2. Kalkulasi Item-Based Collaborative Filtering secara Dinamis (khusus koleksi buku)
  const recommendations = useMemo(() => {
    return getRecommendationsForUser(activeUserId, books, ratings, 4);
  }, [activeUserId, books, ratings]);

  // 3. Status Operasional Real-time
  const operationalStatus = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const currentTime = hour + minute / 60;

    if (day >= 1 && day <= 4) {
      if (currentTime >= 8 && currentTime < 16) {
        return { isOpen: true, text: 'BUKA SEKARANG • Melayani s.d. 16:00 WIB', badgeColor: 'bg-emerald-500' };
      }
      return { isOpen: false, text: 'TUTUP • Buka besok pukul 08:00 WIB', badgeColor: 'bg-amber-500' };
    } else if (day === 5) {
      if (currentTime >= 8 && currentTime < 15.5) {
        return { isOpen: true, text: 'BUKA SEKARANG • Melayani s.d. 15:30 WIB', badgeColor: 'bg-emerald-500' };
      }
      return { isOpen: false, text: 'TUTUP • Buka Senin pukul 08:00 WIB', badgeColor: 'bg-amber-500' };
    } else {
      return { isOpen: false, text: 'LIBUR AKHIR PEKAN • Buka Senin 08:00 WIB', badgeColor: 'bg-slate-500' };
    }
  }, []);

  // 4. Handler Pemberian Rating (Cloud Firestore)
  const handleRateBook = async (bookId, ratingValue) => {
    if (!currentUser) {
      onOpenAuth();
      showToast('Silakan masuk akun terlebih dahulu untuk memberikan penilaian buku.');
      return;
    }

    try {
      await saveUserRating({
        userId: activeUserId,
        bookId,
        ratingValue
      });
      showToast(`Rating ${ratingValue}★ berhasil disimpan ke Firestore! Rekomendasi Cerdas diperbarui.`);
    } catch (err) {
      console.error('Error saat menyimpan rating:', err);
      showToast('Gagal menyimpan rating: ' + (err.message || 'Koneksi error'));
    }
  };

  // 5. Handler Peminjaman Buku (tervalidasi penuh oleh circulationService)
  const handleBorrowBook = async (bookId) => {
    if (!currentUser) {
      if (onOpenAuth) onOpenAuth('login');
      showToast('Silakan masuk akun anggota UIM terlebih dahulu untuk meminjam buku fisik.');
      return;
    }

    const foundBook = allCollections.find((b) => String(b.id) === String(bookId));
    const borrowerNim = currentUser.nim || currentUser.nidn || '';

    try {
      await createLoan({
        uid: currentUser.uid || currentUser.id || '',
        nim: borrowerNim,
        nama: currentUser.nama || currentUser.nama_lengkap || 'Civitas UIM',
        bookId,
        judul: foundBook?.judul || 'Buku Perpustakaan',
        cover_url: foundBook?.cover_url || '',
        bookData: foundBook
      });
      setLoans(getStoredLoans());
      setBooks(getStoredBooks());
      if (borrowerNim) {
        setStudentLoans(getLoansByNim(borrowerNim));
      }
      showToast(`Buku "${foundBook?.judul || 'Buku'}" berhasil dipinjam! Silakan bawa KTA ke Meja Sirkulasi.`);
    } catch (err) {
      showToast(err?.message || 'Peminjaman tidak dapat diproses.');
    }
  };

  // Handler Perpanjang Pinjaman Mahasiswa
  const handleRenewStudentLoan = async (loanId) => {
    try {
      await renewLoan(loanId);
      setLoans(getStoredLoans());
      if (currentUser?.nim) {
        setStudentLoans(getLoansByNim(currentUser.nim));
      }
      showToast('Masa peminjaman berhasil diperpanjang 7 hari!');
    } catch (err) {
      showToast(err.message || 'Gagal memperpanjang pinjaman');
    }
  };

  // Handler Hapus Buku (Akses Admin)
  const handleDeleteBook = async (id) => {
    try {
      const updated = await deleteBibliografi([id]);
      setBooks(updated);
      showToast('Koleksi buku berhasil dihapus dari katalog & Cloud Firestore.');
    } catch (err) {
      showToast('Gagal menghapus koleksi di Firestore: ' + (err?.message || 'Terjadi kesalahan'));
    }
  };

  // Handler Buku Baru Ditambahkan oleh Admin
  const handleBookAdded = (newBook) => {
    setBooks(getStoredBooks());
    showToast(`Buku "${newBook.judul}" berhasil ditambahkan ke katalog Beranda!`);
  };

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3800);
  };

  const handleCheckBebasPustaka = (e) => {
    e?.preventDefault();
    const nimToCheck = checkNimBebasPustaka.trim() || (currentUser?.role === 'user' ? currentUser.nim : '');
    if (!nimToCheck) {
      showToast('Masukkan NIM mahasiswa terlebih dahulu');
      return;
    }
    const loans = getLoansByNim(nimToCheck);
    const active = loans.filter((l) => l.status === 'dipinjam');
    if (active.length === 0) {
      setBebasPustakaResult({
        status: 'clear',
        nim: nimToCheck,
        message: 'Selamat! Tidak ada tanggungan pinjaman buku perpustakaan. Anda memenuhi syarat penerbitan Surat Bebas Pustaka.'
      });
    } else {
      setBebasPustakaResult({
        status: 'pending',
        nim: nimToCheck,
        count: active.length,
        message: `Masih terdapat ${active.length} buku yang belum dikembalikan ke Meja Sirkulasi.`
      });
    }
  };

  const handleSuggestionSubmit = async (e) => {
    e.preventDefault();
    if (!bookSuggestion.judul.trim()) {
      showToast('Mohon masukkan judul buku yang diusulkan');
      return;
    }

    const payload = {
      ...bookSuggestion,
      userNim: currentUser?.nim || 'Mahasiswa UIM',
      userName: currentUser?.nama || currentUser?.nama_lengkap || 'Anonim',
      tanggal: new Date().toISOString()
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        const { enqueueOfflineAction } = await import('../lib/offlineQueueService');
        await enqueueOfflineAction({
          action: 'PROPOSE_BOOK',
          collectionName: 'data_staging',
          payload,
          meta: { summary: `Usulan Buku: "${bookSuggestion.judul}"` }
        });
        showToast(`Usulan tersimpan di Antrean Offline (IndexedDB). Otomatis sinkron saat online.`);
      } catch (err) {
        showToast(`Usulan buku "${bookSuggestion.judul}" berhasil dicatat.`);
      }
    } else {
      try {
        const { ingestStagingData } = await import('../lib/stagingService');
        await ingestStagingData({
          sumber: 'usulan_pemustaka',
          metadata: payload,
          catatan: `Usulan pengadaan dari civitas akademika (${payload.userNim})`
        });
        showToast(`Usulan buku "${bookSuggestion.judul}" berhasil dikirimkan ke UPT Perpustakaan UIM!`);
      } catch (err) {
        showToast(`Usulan buku "${bookSuggestion.judul}" berhasil dikirimkan.`);
      }
    }

    setBookSuggestion({ judul: '', pengarang: '', penerbit: '', prodi: '', alasan: '' });
    setServiceModal(null);
  };

  const categories = useMemo(
    () => ['Semua', ...Array.from(new Set(allCollections.map((b) => b.kategori).filter(Boolean)))],
    [allCollections]
  );

  // Hitung jumlah koleksi valid per jenis karya secara konsisten dari allCollections
  const typeCounts = useMemo(() => {
    const getJenis = (item) =>
      item.jenis_karya && Object.values(COLLECTION_TYPES).includes(item.jenis_karya)
        ? item.jenis_karya
        : classifyCollectionMetadata(item).jenis_karya;

    const buku = allCollections.filter((c) => getJenis(c) === COLLECTION_TYPES.BUKU).length;
    const jurnal = allCollections.filter((c) => getJenis(c) === COLLECTION_TYPES.JURNAL).length;
    const artikel = allCollections.filter((c) => getJenis(c) === COLLECTION_TYPES.ARTIKEL).length;
    const skripsi = allCollections.filter((c) => getJenis(c) === COLLECTION_TYPES.SKRIPSI).length;
    const perlu_verifikasi = allCollections.filter((c) => getJenis(c) === COLLECTION_TYPES.PERLU_VERIFIKASI).length;

    return {
      semua: allCollections.length,
      buku,
      jurnal,
      artikel,
      skripsi,
      perlu_verifikasi
    };
  }, [allCollections]);

  // Daftar Tahun Terbit yang Tersedia
  const availableYears = useMemo(() => {
    const years = allCollections
      .map((b) => b.tahun || b.tahun_terbit)
      .filter((y) => Boolean(y) && !isNaN(Number(y)))
      .map(Number);
    return ['Semua', ...Array.from(new Set(years)).sort((a, b) => b - a)];
  }, [allCollections]);

  // Filtering Berdasarkan Search Query, Jenis Koleksi, Kategori, Tahun, & Tab
  const filteredBooks = useMemo(() => {
    let list = [...allCollections];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((item) => {
        return (
          (item.judul || '').toLowerCase().includes(q) ||
          (item.penulis || '').toLowerCase().includes(q) ||
          (item.penulis_utama || '').toLowerCase().includes(q) ||
          (item.kategori || '').toLowerCase().includes(q) ||
          (item.isbn || '').toLowerCase().includes(q) ||
          (item.issn || '').toLowerCase().includes(q) ||
          (item.doi || '').toLowerCase().includes(q) ||
          (item.penerbit || '').toLowerCase().includes(q) ||
          (item.nama_jurnal || '').toLowerCase().includes(q) ||
          (item.owner_institution || item.universitas || '').toLowerCase().includes(q) ||
          (item.kata_kunci || '').toLowerCase().includes(q)
        );
      });
    }

    if (selectedType !== 'semua') {
      list = list.filter((item) => (item.jenis_karya || classifyCollectionMetadata(item).jenis_karya) === selectedType);
    }

    if (selectedCategory !== 'Semua') {
      list = list.filter((item) => matchesSubjectCategory(item, selectedCategory));
    }

    if (selectedYear !== 'Semua') {
      list = list.filter((item) => String(item.tahun || item.tahun_terbit) === String(selectedYear));
    }

    if (catalogTab === 'newest') {
      list.sort((a, b) => {
        const yearA = Number(a.tahun || a.tahun_terbit || 0);
        const yearB = Number(b.tahun || b.tahun_terbit || 0);
        return yearB - yearA;
      });
    } else if (catalogTab === 'popular') {
      const ratingCounts = {};
      ratings.forEach((r) => {
        const id = String(r.id_buku);
        ratingCounts[id] = (ratingCounts[id] || 0) + 1;
      });
      list.sort((a, b) => {
        const promA = a.promosikan_beranda === 'promosikan' || (a.isPromoted && a.promosikan_beranda !== 'jangan') ? 5 : 0;
        const promB = b.promosikan_beranda === 'promosikan' || (b.isPromoted && b.promosikan_beranda !== 'jangan') ? 5 : 0;
        const scoreA = (ratingCounts[String(a.id)] || 0) * 10 + (a.is_uim_owned ? 5 : 0) + promA;
        const scoreB = (ratingCounts[String(b.id)] || 0) * 10 + (b.is_uim_owned ? 5 : 0) + promB;
        return scoreB - scoreA;
      });
    }

    return list;
  }, [allCollections, searchQuery, selectedCategory, selectedYear, selectedType, catalogTab, ratings]);

  return (
    <div className="min-h-screen bg-[#fafbfc] text-slate-800 font-sans selection:bg-[#047857] selection:text-white">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-8 right-6 z-50 bg-[#047857] text-white font-semibold px-4 py-3 rounded-xl shadow-xl border border-emerald-400/50 flex items-center gap-2.5 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="text-xs sm:text-sm">{toastMsg}</span>
        </div>
      )}

      {focusedBookModal?.item ? (
        <CollectionDetailPage
          item={focusedBookModal.item}
          mode={currentUser ? 'member' : 'guest'}
          currentUser={currentUser}
          activeLoans={activeLoans}
          userRating={userRatingsMap[focusedBookModal.item.id]}
          isBorrowed={borrowedIds.has(String(focusedBookModal.item.id))}
          isBookmarked={bookmarkedIds.has(String(focusedBookModal.item.id))}
          onRateBook={handleRateBook}
          onBorrowBook={handleBorrowBook}
          onToggleBookmark={handleToggleBookmark}
          onOpenAuth={onOpenAuth}
          onBack={() => setFocusedBookModal(null)}
          backLabel={activeTab === 'katalog' ? 'Kembali ke Katalog' : 'Kembali ke Beranda'}
          relatedItems={allCollections
            .filter(
              (c) =>
                String(c.id) !== String(focusedBookModal.item.id) &&
                (c.jenis_karya === focusedBookModal.item.jenis_karya ||
                  c.kategori === focusedBookModal.item.kategori)
            )
            .slice(0, 4)}
          onSelectRelated={(rel) => {
            setFocusedBookModal({ item: rel, nonce: Date.now() });
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : (
      <>
      {/* Jika tab aktif adalah katalog penuh, tampilkan Header Ruang Katalog Khusus */}
      {activeTab === 'katalog' ? (
        <div className="bg-gradient-to-r from-[#047857] via-[#064e3b] to-[#022c22] text-white py-8 sm:py-10 px-4 sm:px-8 shadow-md border-b border-emerald-900">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/20 text-emerald-200 text-xs font-semibold mb-2 border border-emerald-400/30">
                <BookOpen className="w-3.5 h-3.5" />
                <span>{selectedType === 'buku' ? 'HALAMAN KHUSUS BUKU TEKS UIM' : 'KATALOG RESMI PERPUSTAKAAN UIM'}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {selectedType === 'buku' ? 'Katalog Buku Teks Perpustakaan UIM' : 'Pangkalan Katalog Koleksi & Publikasi Ilmiah'}
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-2xl leading-relaxed">
                {selectedType === 'buku'
                  ? 'Halaman khusus koleksi buku teks fisik & e-book perpustakaan Universitas Islam Madura. Untuk jurnal, artikel, atau skripsi tersedia halaman terpisah.'
                  : 'Telusuri seluruh koleksi buku teks, e-book, publikasi jurnal, dan artikel prosiding ilmiah civitas akademika Universitas Islam Madura secara terstruktur.'}
              </p>
              {onNavigateView && (
                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  <span className="text-[11px] text-emerald-200/80 mr-1">Halaman Khusus:</span>
                  <button
                    type="button"
                    onClick={() => setSelectedType('buku')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      selectedType === 'buku' ? 'bg-amber-400 text-slate-950' : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    Buku Teks ({typeCounts.buku})
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateView('jurnal')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white transition-all cursor-pointer"
                  >
                    Jurnal Ilmiah ({typeCounts.jurnal})
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateView('artikel')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white transition-all cursor-pointer"
                  >
                    Artikel & Prosiding ({typeCounts.artikel})
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateView('repository')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white transition-all cursor-pointer"
                  >
                    Repository Skripsi ({typeCounts.skripsi})
                  </button>
                </div>
              )}
            </div>

            {setActiveTab && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('beranda');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="self-start md:self-auto px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all border border-white/20 flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>&larr; Kembali ke Beranda</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* 1. HERO BANNER VIDEO DENGAN SEARCH PILL (Sesuai Rekomendasi Mockup Gambar Pengguna) */}
          <HeroBanner
            searchQuery={searchQuery}
            setSearchQuery={(q) => {
              setSearchQuery(q);
              if (q && setActiveTab) {
                setActiveTab('katalog');
                window.scrollTo({ top: 300, behavior: 'smooth' });
              }
            }}
          />

          {/* 2. 7 KARTU AKSES CEPAT (Sesuai Mockup Gambar: Katalog, Jurnal, Repository, Berita, Pengumuman, Komentar, Bantuan) */}
          <QuickAccessRow
            onSelectService={(serviceId) => {
              if (serviceId === 'katalog') {
                if (setActiveTab) setActiveTab('katalog');
                window.scrollTo({ top: 350, behavior: 'smooth' });
              } else if (serviceId === 'jurnal') {
                setServiceModal('jurnal');
              } else if (serviceId === 'repository') {
                setServiceModal('skripsi');
              } else {
                setServiceModal(serviceId);
              }
            }}
            onOpenFeedbackModal={() => setServiceModal('feedback')}
          />

          {/* 3. 2 KARTU INTERAKTIF: REKOMENDASI UNTUK ANDA (IBCF) & INFORMASI PENTING */}
          <ThreeCardsHub
            recommendations={recommendations}
            onSelectBook={(bk) => {
              setFocusedBookModal({ item: bk, nonce: Date.now() });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenScheduleModal={() => setServiceModal('informasi')}
          />
        </>
      )}

      {/* 4. MAIN CONTENT CONTAINER */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-4 sm:pb-6">
        {/* ================= COMPACT PUSTAKAWAN ADMIN COMMAND BAR ================= */}
        {currentUser?.role === 'admin' && (
          <div className="mb-4 sm:mb-5 bg-slate-900 text-white px-5 py-3.5 rounded-xl border border-slate-800 shadow-md flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-bold text-amber-300">Mode Pustakawan Admin Aktif</span>
              <span className="text-slate-600 hidden sm:inline">•</span>
              <span className="text-slate-300 hidden sm:inline">Kelola koleksi bibliografi, verifikasi antrean KTM, dan kelola SLiMS 9</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAdminQuickAddOpen(true)}
                className="px-3.5 py-1.5 bg-[#047857] hover:bg-[#059669] text-white font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>+ Input Buku Baru</span>
              </button>

              {onOpenAdminVerification && (
                <button
                  type="button"
                  onClick={onOpenAdminVerification}
                  className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Verifikasi KTM</span>
                  {pendingVerifications > 0 && (
                    <span className="bg-red-600 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">
                      {pendingVerifications}
                    </span>
                  )}
                </button>
              )}

              {onSwitchToAdmin && (
                <button
                  type="button"
                  onClick={onSwitchToAdmin}
                  className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-lg transition-colors flex items-center gap-1 border border-slate-700"
                >
                  <span>Dashboard SLiMS</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ================= COMPACT MAHASISWA & DOSEN NOTIFICATION BAR ================= */}
        {currentUser && currentUser.role !== 'admin' && (
          <div className="mb-4 sm:mb-5 bg-emerald-50/90 border border-emerald-200 p-4 rounded-xl shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#047857] text-white font-bold flex items-center justify-center shrink-0">
                {currentUser.role === 'dosen' ? (
                  <Award className="w-5 h-5 text-amber-300" />
                ) : (
                  currentUser.nama ? currentUser.nama.charAt(0).toUpperCase() : 'M'
                )}
              </div>
              <div>
                <p className="text-slate-900 font-bold">
                  {currentUser.role === 'dosen'
                    ? `Assalamu’alaikum, Bapak/Ibu ${currentUser.nama || 'Dosen'}!`
                    : `Assalamu’alaikum, ${currentUser.nama || 'Mahasiswa'}!`}
                  <span className="text-slate-500 font-normal ml-2 font-mono text-[11px]">
                    ({currentUser.role === 'dosen'
                      ? `NIDN: ${currentUser.nidn || currentUser.nim || '-'}`
                      : `NPM: ${currentUser.nim || '-'}`} • {currentUser.prodi || 'Civitas UIM'})
                  </span>
                </p>
                <p className="text-slate-600 text-[11px] mt-0.5">
                  {currentUser.role === 'dosen'
                    ? 'Status Keanggotaan Pendidik Aktif • Akses Penuh Repositori & Koleksi Ilmiah UIM.'
                    : activeStudentLoans.length > 0
                    ? `Anda memiliki ${activeStudentLoans.length} koleksi buku sedang dipinjam.`
                    : 'Status pinjaman bersih (Bebas Tanggungan Perpustakaan).'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsStudentCardOpen(true)}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
              >
                <CreditCard className="w-3.5 h-3.5 text-amber-500" />
                <span>{currentUser.role === 'dosen' ? 'Kartu Dosen Digital' : 'KTM Digital'}</span>
              </button>

              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => onOpenProfile('karya')}
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Input Karya (Buku/Artikel/Jurnal)</span>
                </button>
              )}

              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => onOpenProfile('loans')}
                  className="px-3.5 py-1.5 bg-[#047857] hover:bg-[#064e3b] text-white font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm text-xs"
                >
                  <BookMarked className="w-3.5 h-3.5" />
                  <span>Area Anggota Lengkap &rarr;</span>
                </button>
              )}
            </div>
          </div>
        )}



        {/* 4. KATALOG UTAMA DENGAN TAB FILTER */}
        <section id="katalog-section" className="scroll-mt-20 mb-6 sm:mb-8">
          {/* Section Header & Tabs */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-[#047857] text-xs font-semibold mb-2 border border-emerald-200/80">
                <BookMarked className="w-3.5 h-3.5" />
                <span>
                  {activeTab === 'katalog' ? 'RUANG TELUSUR KATALOG PERPUSTAKAAN' : 'SOROTAN KOLEKSI TERBARU & PILIHAN'}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {activeTab === 'katalog' ? 'Katalog Koleksi Civitas UIM' : 'Koleksi Pilihan Civitas UIM'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {activeTab === 'katalog'
                  ? 'Menampilkan seluruh koleksi buku teks, jurnal ilmiah, artikel prosiding, dan repository civitas UIM'
                  : 'Pratinjau koleksi pustaka terpopuler dan rekomendasi akademik untuk civitas UIM'}
              </p>
            </div>

            {/* Quick Catalog Tabs */}
            <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-lg">
              <button
                type="button"
                onClick={() => setCatalogTab('popular')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                  catalogTab === 'popular'
                    ? 'bg-white text-[#047857] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('tab_popular')}</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogTab('newest')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                  catalogTab === 'newest'
                    ? 'bg-white text-[#047857] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('tab_newest')}</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogTab('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                  catalogTab === 'all'
                    ? 'bg-white text-[#047857] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t('tab_all')} ({typeCounts.semua})</span>
              </button>
            </div>
          </div>

          {/* Quick Format Pills (Semua, Buku, Jurnal, Artikel, Skripsi, Perlu Verifikasi) */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <button
              type="button"
              onClick={() => {
                setSelectedType('semua');
                setVisibleCount(24);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                selectedType === 'semua'
                  ? 'bg-[#047857] text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>Semua Format</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${selectedType === 'semua' ? 'bg-emerald-900 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {typeCounts.semua}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedType('buku');
                setVisibleCount(24);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                selectedType === 'buku'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-emerald-50 border border-slate-200'
              }`}
            >
              <BookOpen className={`w-3.5 h-3.5 ${selectedType === 'buku' ? 'text-white' : 'text-emerald-600'}`} />
              <span>Buku Teks</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${selectedType === 'buku' ? 'bg-emerald-900 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {typeCounts.buku}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedType('jurnal');
                setVisibleCount(24);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                selectedType === 'jurnal'
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-purple-50 border border-slate-200 hover:border-purple-300'
              }`}
            >
              <Newspaper className={`w-3.5 h-3.5 ${selectedType === 'jurnal' ? 'text-white' : 'text-purple-600'}`} />
              <span>Jurnal Ilmiah</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${selectedType === 'jurnal' ? 'bg-purple-900 text-white' : 'bg-purple-100 text-purple-800'}`}>
                {typeCounts.jurnal}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedType('artikel');
                setVisibleCount(24);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                selectedType === 'artikel'
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-sky-50 border border-slate-200 hover:border-sky-300'
              }`}
            >
              <FileText className={`w-3.5 h-3.5 ${selectedType === 'artikel' ? 'text-white' : 'text-sky-600'}`} />
              <span>Artikel & Prosiding</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${selectedType === 'artikel' ? 'bg-sky-900 text-white' : 'bg-sky-100 text-sky-800'}`}>
                {typeCounts.artikel}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedType('skripsi');
                setVisibleCount(24);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                selectedType === 'skripsi'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-amber-50 border border-slate-200 hover:border-amber-300'
              }`}
            >
              <GraduationCap className={`w-3.5 h-3.5 ${selectedType === 'skripsi' ? 'text-white' : 'text-amber-600'}`} />
              <span>Repository Skripsi</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${selectedType === 'skripsi' ? 'bg-amber-800 text-white' : 'bg-amber-100 text-amber-800'}`}>
                {typeCounts.skripsi}
              </span>
            </button>

            {typeCounts.perlu_verifikasi > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedType('perlu_verifikasi');
                  setVisibleCount(24);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedType === 'perlu_verifikasi'
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-300'
                }`}
              >
                <span>Perlu Verifikasi</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-200 text-amber-950 font-bold">
                  {typeCounts.perlu_verifikasi}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (onNavigateView && selectedType !== 'semua' && selectedType !== 'buku' && selectedType !== 'perlu_verifikasi') {
                  onNavigateView(
                    selectedType === 'artikel'
                      ? 'artikel'
                      : selectedType === 'skripsi'
                      ? 'repository'
                      : 'jurnal'
                  );
                } else if (onNavigateView && selectedType === 'buku') {
                  if (setActiveTab) setActiveTab('katalog');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else if (onNavigateView) {
                  onNavigateView('jurnal');
                } else {
                  setServiceModal(
                    selectedType === 'artikel'
                      ? 'artikel'
                      : selectedType === 'skripsi'
                      ? 'skripsi'
                      : 'jurnal'
                  );
                }
              }}
              className="ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {selectedType === 'buku'
                  ? 'Buka Halaman Khusus Buku'
                  : selectedType === 'jurnal'
                  ? 'Buka Halaman Khusus Jurnal'
                  : selectedType === 'artikel'
                  ? 'Buka Halaman Khusus Artikel'
                  : selectedType === 'skripsi'
                  ? 'Buka Halaman Repository Skripsi'
                  : 'Portal Publikasi & Unggah'}
              </span>
            </button>
          </div>

          {/* Filter Bar (Kategori & Tahun Terbit SLiMS 9) */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 bg-slate-50/80 p-3 rounded-lg border border-slate-200 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-emerald-700" />
                <span>{t('filter_label')}</span>
              </span>

              {/* Dropdown Kategori */}
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 font-semibold focus:outline-none focus:border-emerald-600 shadow-xs"
              >
                <option value="Semua">{t('all_categories')} ({categories.length - 1})</option>
                {categories.filter(c => c !== 'Semua').map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {/* Dropdown Tahun Terbit */}
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 font-semibold focus:outline-none focus:border-emerald-600 shadow-xs"
              >
                <option value="Semua">{t('all_years')}</option>
                {availableYears.filter(y => y !== 'Semua').map((yr) => (
                  <option key={yr} value={yr}>
                    Tahun {yr}
                  </option>
                ))}
              </select>

              {(selectedCategory !== 'Semua' || selectedYear !== 'Semua' || selectedType !== 'semua' || searchQuery) && (
                <button
                  onClick={() => {
                    setSelectedCategory('Semua');
                    setSelectedYear('Semua');
                    setSelectedType('semua');
                    setSearchQuery('');
                  }}
                  className="px-2.5 py-1.5 text-red-600 hover:bg-red-50 rounded-lg font-bold transition-colors cursor-pointer"
                >
                  {t('reset_filter')}
                </button>
              )}
            </div>

            <div className="text-slate-500 font-medium text-[11px]">
              {activeTab === 'katalog' ? (
                <>
                  {t('showing')} <strong className="text-emerald-800">{Math.min(visibleCount, filteredBooks.length)}</strong> {t('of')} {filteredBooks.length} {t('titles')}
                </>
              ) : (
                <>
                  {t('showing')} <strong className="text-emerald-800">{Math.min(8, filteredBooks.length)}</strong> dari {filteredBooks.length} koleksi ({allCollections.length} total)
                </>
              )}
            </div>
          </div>

          {/* Book Cards Grid */}
          {filteredBooks.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {(activeTab === 'katalog'
                  ? filteredBooks.slice(0, visibleCount)
                  : filteredBooks.slice(0, 8)
                ).map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      userRating={userRatingsMap[book.id]}
                      onRateBook={handleRateBook}
                      onBorrowBook={handleBorrowBook}
                      isBorrowed={borrowedIds.has(String(book.id))}
                      isAdmin={currentUser?.role === 'admin' || currentUser?.role === 'librarian'}
                      onDeleteBook={handleDeleteBook}
                      isBookmarked={bookmarkedIds.has(String(book.id))}
                      onToggleBookmark={handleToggleBookmark}
                      currentUser={currentUser}
                      activeLoans={activeLoans}
                      onOpenAuth={onOpenAuth}
                      onOpenPage={(bk) => {
                        setFocusedBookModal({ item: bk, nonce: Date.now() });
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    />
                ))}
              </div>

              {/* Callout Card di Beranda (Jika Tidak di Ruang Katalog) */}
              {activeTab !== 'katalog' && (
                <div className="mt-8 p-6 sm:p-7 bg-gradient-to-r from-[#047857] via-[#064e3b] to-[#022c22] rounded-2xl text-white shadow-lg flex flex-col md:flex-row items-center justify-between gap-5 border border-emerald-700">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 font-mono">
                      • JELAJAHI PUSTAKA LENGKAP •
                    </span>
                    <h3 className="text-lg sm:text-xl font-black mt-1">
                      Masih ada {Math.max(0, allCollections.length - Math.min(8, filteredBooks.length))} koleksi buku, jurnal, artikel & skripsi lainnya
                    </h3>
                    <p className="text-xs text-emerald-100/80 mt-1 max-w-xl leading-relaxed">
                      Koleksi di halaman depan dibatasi hanya untuk sorotan pilihan. Silakan buka halaman Katalog Perpustakaan untuk menelusuri seluruh data koleksi pustaka civitas UIM.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (setActiveTab) setActiveTab('katalog');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="w-full md:w-auto px-5 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-xl text-xs sm:text-sm transition-all shadow-md hover:shadow-xl hover:scale-105 flex items-center justify-center gap-2 cursor-pointer shrink-0"
                  >
                    <span>Buka Seluruh Katalog ({allCollections.length} Koleksi)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Load More Button di Halaman Katalog Penuh */}
              {activeTab === 'katalog' && visibleCount < filteredBooks.length && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 24)}
                    className="px-6 py-2.5 bg-white hover:bg-emerald-50 text-[#047857] font-bold text-xs rounded-xl border border-emerald-300 shadow-sm transition-all hover:shadow hover:scale-105 cursor-pointer"
                  >
                    Muat Lebih Banyak Koleksi ({filteredBooks.length - visibleCount} lagi)
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 px-4 bg-white rounded-xl border border-slate-200 shadow-sm max-w-2xl mx-auto">
              <div className="w-14 h-14 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center mx-auto mb-3 border border-emerald-100 shadow-xs">
                <BookOpen className="w-8 h-8" />
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-800">
                {books.length === 0
                  ? 'Katalog Koleksi Saat Ini Masih Kosong'
                  : 'Tidak Ditemukan Koleksi yang Sesuai'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
                {books.length === 0
                  ? 'Belum ada data buku yang tersimpan di sistem. Silakan login sebagai Pustakawan / Admin untuk menambahkan koleksi buku bibliografi baru Anda sendiri.'
                  : 'Coba ubah kata kunci pencarian atau pilih kategori subjek yang berbeda.'}
              </p>

              {books.length === 0 && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {currentUser?.role === 'admin' || currentUser?.role === 'librarian' ? (
                    <button
                      onClick={() => setIsAdminQuickAddOpen(true)}
                      className="px-5 py-2.5 bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-semibold rounded-md shadow-xs hover:shadow transition-all flex items-center gap-2 active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>+ Input Koleksi Pertama Sekarang</span>
                    </button>
                  ) : onOpenAuth ? (
                    <button
                      onClick={onOpenAuth}
                      className="px-5 py-2.5 bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-semibold rounded-md shadow-xs hover:shadow transition-all flex items-center gap-2 active:scale-95 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Masuk sebagai Pustakawan</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 5. PESAN LITERASI ISLAMI UIM */}
        <section className="mb-4 sm:mb-5">
          <div className="relative rounded-xl overflow-hidden bg-gradient-to-r from-[#022c22] via-[#064e3b] to-[#047857] p-5 sm:p-6 text-white shadow-lg">
            <div className="relative z-10 max-w-2xl">
              <span className="text-amber-300 font-mono text-[10px] font-bold uppercase tracking-widest block mb-1">
                • PESAN LITERASI ISLAMI UIM •
              </span>
              <blockquote className="text-xs sm:text-sm font-serif leading-relaxed italic text-emerald-50">
                “Bacalah dengan menyebut nama Tuhanmu yang menciptakan. Dia telah menciptakan manusia dari segumpal darah. Bacalah, dan Tuhanmulah Yang Maha Mulia.”
              </blockquote>
              <p className="text-[11px] text-amber-200 mt-1.5 font-medium">
                — QS. Al-'Alaq: 1-3
              </p>
              <div className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center gap-4 text-xs text-emerald-100">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Berilmu Amaliah
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Beramal Ilmiah
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Berakhlakul Karimah
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ================= 8. STATISTIK PENGUNJUNG PORTAL (PRE-FOOTER) ================= */}
        <section className="mt-0 mb-1">
          <VisitorCounterWidget variant="banner" currentUser={currentUser} />
        </section>

      </div>
      </>
      )}

      {/* MODAL KARTU DIGITAL MAHASISWA */}
      <StudentCardModal
        isOpen={isStudentCardOpen}
        onClose={() => setIsStudentCardOpen(false)}
        user={currentUser}
      />

      {/* MODAL INPUT CEPAT BIBLIOGRAFI ADMIN */}
      <AdminQuickAddModal
        isOpen={isAdminQuickAddOpen}
        onClose={() => setIsAdminQuickAddOpen(false)}
        onBookAdded={handleBookAdded}
      />

      {/* ================= MODAL NOVELTY: REPOSITORI SKRIPSI & TUGAS AKHIR ================= */}
      {serviceModal === 'repositori' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 text-slate-800 shadow-2xl relative">
            <button
              onClick={() => setServiceModal(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 mb-3 text-blue-700">
              <FileCheck className="w-6 h-6" />
              <h3 className="text-lg font-bold">Repositori Institusi (DSpace UIM)</h3>
            </div>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Koleksi karya ilmiah terbuka mencakup naskah skripsi sarjana, tesis, laporan penelitian dosen, dan jurnal institusi Universitas Islam Madura.
            </p>
            <div className="space-y-2.5 text-xs">
              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200">
                <span className="font-bold text-slate-800 block">7 Fakultas Terintegrasi</span>
                <p className="text-[11px] text-slate-500 mt-0.5">Fakultas Teknik, Pertanian, Hukum, Agama Islam, FKIP, Ekonomi, dan MIPA.</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800 block">Ketentuan Penyerahan Softcopy</span>
                <p className="text-[11px] text-slate-500 mt-0.5">Mahasiswa tingkat akhir wajib mengunggah file skripsi lengkap (PDF) sebagai syarat bebas pustaka wisuda.</p>
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setServiceModal(null)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-md text-xs transition-all active:scale-95 cursor-pointer"
              >
                Tutup
              </button>
              <a
                href="https://uim.ac.id"
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-md text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-xs cursor-pointer"
              >
                <span>Buka DSpace UIM</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL NOVELTY: BEBAS PUSTAKA ONLINE ================= */}
      {serviceModal === 'bebas-pustaka' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 text-slate-800 shadow-2xl relative">
            <button
              onClick={() => {
                setServiceModal(null);
                setBebasPustakaResult(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 mb-3 text-amber-600">
              <Award className="w-6 h-6" />
              <h3 className="text-lg font-bold">Layanan Bebas Pustaka Online</h3>
            </div>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Pengecekan mandiri surat keterangan bebas tanggungan peminjaman buku perpustakaan untuk syarat yudisium dan pendaftaran wisuda.
            </p>

            <form onSubmit={handleCheckBebasPustaka} className="space-y-3 mb-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor Induk Mahasiswa (NIM):
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Contoh: 2021503001"
                    value={checkNimBebasPustaka || (currentUser?.nim || '')}
                    onChange={(e) => setCheckNimBebasPustaka(e.target.value)}
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold rounded-md text-xs transition-all active:scale-95 shadow-xs cursor-pointer"
                  >
                    Periksa
                  </button>
                </div>
              </div>
            </form>

            {bebasPustakaResult && (
              <div className={`p-4 rounded-xl text-xs mb-4 ${
                bebasPustakaResult.status === 'clear'
                  ? 'bg-emerald-50 border border-emerald-300 text-emerald-800'
                  : 'bg-red-50 border border-red-300 text-red-800'
              }`}>
                <div className="flex items-center gap-2 font-bold mb-1">
                  {bebasPustakaResult.status === 'clear' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <X className="w-4 h-4 text-red-600" />
                  )}
                  <span>Status: {bebasPustakaResult.status === 'clear' ? 'BEBAS TANGGUNGAN' : 'BELUM BEBAS PUSTAKA'}</span>
                </div>
                <p className="text-[11px] leading-relaxed">{bebasPustakaResult.message}</p>
                {bebasPustakaResult.status === 'clear' && (
                  <button
                    type="button"
                    onClick={() => {
                      showToast('Surat Keterangan Bebas Pustaka sedang disiapkan untuk diunduh!');
                    }}
                    className="mt-3 w-full py-2 bg-[#047857] hover:bg-[#064e3b] text-white font-bold rounded-lg text-xs transition-colors"
                  >
                    Cetak Surat Keterangan Bebas Pustaka (PDF)
                  </button>
                )}
              </div>
            )}

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700 block mb-0.5">Syarat Penerbitan:</span>
              • Tidak memiliki pinjaman buku aktif.<br />
              • Tidak memiliki denda keterlambatan.<br />
              • Sudah menyerahkan softcopy skripsi ke meja repositori.
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL NOVELTY: UJI TURNITIN & PLAGIASI ================= */}
      {serviceModal === 'turnitin' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 text-slate-800 shadow-2xl relative">
            <button
              onClick={() => setServiceModal(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 mb-3 text-teal-700">
              <ShieldCheck className="w-6 h-6" />
              <h3 className="text-lg font-bold">Layanan Uji Kemiripan (Turnitin)</h3>
            </div>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Layanan pengecekan similaritas naskah skripsi, tesis, dan artikel jurnal civitas akademika UIM menggunakan akun resmi Turnitin Perpustakaan.
            </p>
            <div className="space-y-2.5 text-xs">
              <div className="p-3 bg-teal-50/70 rounded-xl border border-teal-200">
                <span className="font-bold text-slate-800 block">Standar Maksimal Kemiripan UIM</span>
                <p className="text-[11px] text-slate-600 mt-0.5">Ambang batas kemiripan (*similarity index*) adalah <strong>maksimal 20%</strong> (tidak termasuk bab referensi/daftar pustaka).</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800 block">Alur Pengajuan Naskah</span>
                <p className="text-[11px] text-slate-600 mt-0.5">Kirimkan file naskah format .doc/.docx beserta cover ke email: <strong className="text-teal-700">turnitin@uim.ac.id</strong> atau datang langsung ke Meja Sirkulasi Lantai 1.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setServiceModal(null)}
              className="mt-5 w-full py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-md text-xs transition-all active:scale-[0.98] shadow-xs cursor-pointer"
            >
              Tutup Panduan
            </button>
          </div>
        </div>
      )}

      {/* ================= MODAL NOVELTY: KETENTUAN SIRKULASI & LAYANAN PEMINJAMAN ================= */}
      {(serviceModal === 'peminjaman' || serviceModal === 'peminjaman-buku') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 sm:p-6 text-slate-800 shadow-2xl relative max-h-[90vh] flex flex-col">
            <button
              onClick={() => setServiceModal(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 mb-2 text-[#047857]">
              <RotateCw className="w-5 h-5" />
              <div>
                <h3 className="text-base font-bold text-slate-900 leading-tight">KETENTUAN SIRKULASI</h3>
                <span className="text-[11px] font-semibold text-[#047857]">PERPUSTAKAAN PUSAT UNIVERSITAS ISLAM MADURA</span>
              </div>
            </div>

            <div className="overflow-y-auto space-y-3 pr-1 text-xs text-slate-600 leading-relaxed my-2">
              {/* 1. Ketentuan umum sirkulasi */}
              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                <span className="font-bold text-[#047857] text-xs block">1. Ketentuan Umum Sirkulasi</span>
                <ol className="pl-4 list-decimal space-y-1 text-[11px] text-slate-600">
                  <li>Kartu anggota adalah bukti keanggotaan yang dikeluarkan oleh perpustakaan UIM Pamekasan masa berlaku <strong>4 tahun</strong>.</li>
                  <li>Layanan peminjaman buku hanya diberikan kepada <strong>mahasiswa, dosen dan pegawai UIM</strong> yang sudah menjadi anggota perpustakaan.</li>
                </ol>
              </div>

              {/* 2. Teknis Peminjaman */}
              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                <span className="font-bold text-teal-800 text-xs block">2. Teknis Peminjaman</span>
                <ol className="pl-4 list-decimal space-y-1 text-[11px] text-slate-600">
                  <li>Pengguna memeriksa terlebih dahulu kelengkapan halaman buku, jika tidak lengkap maka tidak bisa dipinjam dan dilaporkan kepada petugas.</li>
                  <li>Peminjaman dan perpanjangan buku harus datang sendiri ke loket sirkulasi serta membawa kartu KTA Perpustakaan.</li>
                  <li>Jumlah buku yang dipinjam <strong>maksimal 2 buku</strong>.</li>
                  <li>Serahkan kartu anggota dan buku yang akan dipinjam kepada petugas sirkulasi.</li>
                  <li>Petugas akan melakukan sirkulasi.</li>
                  <li>Buku diserahkan kepada peminjam, kartu anggota dititip di perpustakaan dan diambil ketika pengembalian buku.</li>
                  <li>Jatuh tempo pengembalian buku bisa dilihat di <em>load recipe</em> dalam buku.</li>
                  <li>Pengembalian boleh dititipkan kepada orang lain dan diproses di loket sirkulasi.</li>
                </ol>
              </div>

              {/* 3. Larangan */}
              <div className="p-3 bg-amber-50/50 border border-amber-200 rounded-xl space-y-1">
                <span className="font-bold text-amber-900 text-xs block">3. Larangan</span>
                <ol className="pl-4 list-decimal space-y-1 text-[11px] text-slate-700">
                  <li>Pengunjung dilarang membawa tas, helm, makanan dan minuman ke dalam ruang baca.</li>
                  <li>Dilarang tiduran, membuat gaduh, merokok dan aktivitas yang tidak ilmiah lainnya.</li>
                  <li>Buku yang sudah dibaca ditinggal di tempat baca.</li>
                  <li>Buku yang sudah dipinjam tidak boleh dibawa ke dalam ruang baca.</li>
                </ol>
              </div>

              {/* 4. Sanksi */}
              <div className="p-3 bg-rose-50/50 border border-rose-200 rounded-xl space-y-1">
                <span className="font-bold text-rose-900 text-xs block">4. Sanksi</span>
                <ol className="pl-4 list-decimal space-y-1 text-[11px] text-slate-700">
                  <li>Keterlambatan pengembalian buku didenda <strong>Rp 500,- per hari per eksemplar</strong>.</li>
                  <li>Buku hilang harus diganti dengan buku yang sama.</li>
                </ol>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setServiceModal(null);
                  const el = document.getElementById('katalog-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="flex-1 py-2 bg-[#047857] hover:bg-[#064e3b] text-white font-semibold rounded-lg text-xs transition-all active:scale-95 shadow-xs cursor-pointer"
              >
                Telusuri Katalog Koleksi
              </button>
              <button
                type="button"
                onClick={() => setServiceModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs transition-all active:scale-95 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL PORTAL JURNAL, ARTIKEL & REPOSITORI SKRIPSI ================= */}
      <JournalPortalModal
        isOpen={
          serviceModal === 'ejournal' ||
          serviceModal === 'jurnal' ||
          serviceModal === 'artikel' ||
          serviceModal === 'repositori' ||
          serviceModal === 'repository' ||
          serviceModal === 'skripsi'
        }
        onClose={() => setServiceModal(null)}
        currentUser={currentUser}
        onOpenAuth={onOpenAuth}
        initialFilter={
          serviceModal === 'repositori' || serviceModal === 'repository' || serviceModal === 'skripsi'
            ? 'skripsi'
            : serviceModal === 'artikel'
            ? 'artikel'
            : 'jurnal'
        }
      />

      {/* ================= MODAL PORTAL BERITA & WARTA PERPUSTAKAAN UIM ================= */}
      <NewsPortalModal
        isOpen={serviceModal === 'berita'}
        onClose={() => setServiceModal(null)}
        currentUser={currentUser}
      />

      {/* ================= MODAL NOTIFIKASI & PENGUMUMAN RESMI UIM ================= */}
      <NotificationModal
        isOpen={serviceModal === 'pengumuman' || serviceModal === 'informasi'}
        onClose={() => setServiceModal(null)}
        currentUser={currentUser}
        initialTab={serviceModal === 'informasi' ? 'jadwal' : 'list'}
      />

      {/* ================= MODAL NOVELTY: USULAN PENGADAAN BUKU ================= */}
      {serviceModal === 'usulan-buku' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 text-slate-800 shadow-2xl relative">
            <button
              onClick={() => setServiceModal(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 mb-3 text-purple-700">
              <BookPlus className="w-6 h-6" />
              <h3 className="text-lg font-bold">Usulan Pengadaan Koleksi Buku Baru</h3>
            </div>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Sampaikan usulan judul buku rujukan yang dibutuhkan dalam perkuliahan atau riset Anda untuk kami pertimbangkan dalam pengadaan koleksi perpustakaan.
            </p>
            <form onSubmit={handleSuggestionSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Judul Buku yang Diusulkan *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Metodologi Penelitian Kualitatif Praktis"
                  value={bookSuggestion.judul}
                  onChange={(e) => setBookSuggestion({ ...bookSuggestion, judul: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-purple-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pengarang / Penulis</label>
                  <input
                    type="text"
                    placeholder="Nama Penulis"
                    value={bookSuggestion.pengarang}
                    onChange={(e) => setBookSuggestion({ ...bookSuggestion, pengarang: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Penerbit / Tahun</label>
                  <input
                    type="text"
                    placeholder="Penerbit & Tahun"
                    value={bookSuggestion.penerbit}
                    onChange={(e) => setBookSuggestion({ ...bookSuggestion, penerbit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Program Studi / Keperluan</label>
                <input
                  type="text"
                  placeholder="Contoh: Teknik Informatika - Mata Kuliah Machine Learning"
                  value={bookSuggestion.prodi}
                  onChange={(e) => setBookSuggestion({ ...bookSuggestion, prodi: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-purple-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Alasan Kebutuhan Koleksi</label>
                <textarea
                  rows="2"
                  placeholder="Jelaskan secara singkat manfaat buku ini bagi civitas akademika..."
                  value={bookSuggestion.alasan}
                  onChange={(e) => setBookSuggestion({ ...bookSuggestion, alasan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-1 focus:ring-purple-500 focus:outline-none"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setServiceModal(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-md transition-all active:scale-95 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-semibold rounded-md transition-all active:scale-95 shadow-xs cursor-pointer"
                >
                  Kirim Usulan Buku
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL KOMENTAR & KOTAK SARAN PEMUSTAKA ================= */}
      <FeedbackModal
        isOpen={serviceModal === 'feedback' || serviceModal === 'komentar'}
        onClose={() => setServiceModal(null)}
        currentUser={currentUser}
      />

      {/* ================= MODAL BANTUAN & PANDUAN PEMUSTAKA ================= */}
      {serviceModal === 'bantuan' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 text-slate-800 shadow-2xl relative border border-slate-100 animate-scaleUp">
            <button
              onClick={() => setServiceModal(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 mb-4 text-[#047857]">
              <div className="w-10 h-10 rounded-md bg-emerald-50 text-[#047857] flex items-center justify-center border border-emerald-100">
                <Coffee className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Bantuan & Panduan Pemustaka</h3>
                <p className="text-xs text-slate-500">Layanan Informasi Perpustakaan UIM</p>
              </div>
            </div>
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed max-h-[70vh] overflow-y-auto pr-1">
              <div className="p-3 bg-emerald-50/60 rounded-md border border-emerald-100">
                <h4 className="font-bold text-[#047857] mb-0.5">1. Cara Meminjam Koleksi Buku:</h4>
                <p>Login melalui menu <strong>Masuk</strong> (menggunakan NIM atau NIDN), pilih buku dari katalog OPAC, kemudian klik <strong>Pinjam Buku</strong>.</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
                <h4 className="font-bold text-slate-800 mb-0.5">2. Durasi & Ketentuan:</h4>
                <p>Masa pinjam adalah 7 hari kalender (maksimal 2 buku). Denda keterlambatan Rp 500,- per hari per eksemplar. Kartu anggota berlaku 4 tahun.</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
                <h4 className="font-bold text-slate-800 mb-0.5">3. Kontak Hotline Pustakawan:</h4>
                <p>Email: <a href="mailto:perpus@uim.ac.id" className="font-mono text-[#047857] font-semibold hover:underline">perpus@uim.ac.id</a> • WhatsApp: <a href="https://wa.me/6282338829900" target="_blank" rel="noopener noreferrer" className="font-mono text-slate-700 font-semibold hover:text-[#047857] hover:underline">+62 823-3882-9900</a></p>
              </div>
              <div className="p-3 bg-emerald-50/50 rounded-md border border-emerald-200/70">
                <h4 className="font-bold text-[#047857] mb-1.5 text-xs">Media Sosial Resmi Perpustakaan:</h4>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="https://www.instagram.com/perpusuimpamekasan?jplx=dWt3eW14emU5eTgw"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-pink-50 text-slate-700 hover:text-pink-600 border border-slate-200 hover:border-pink-300 rounded-md text-[11px] font-medium transition-colors shadow-2xs"
                  >
                    <Instagram className="w-3.5 h-3.5 text-pink-500" />
                    <span>Instagram</span>
                  </a>
                  <a
                    href="https://www.facebook.com/share/1KNd9L999U/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-blue-50 text-slate-700 hover:text-[#1877F2] border border-slate-200 hover:border-blue-300 rounded-md text-[11px] font-medium transition-colors shadow-2xs"
                  >
                    <Facebook className="w-3.5 h-3.5 text-[#1877F2]" />
                    <span>Facebook</span>
                  </a>
                  <a
                    href="https://youtube.com/@perpustakaanuim6775?si=eiEuPAtg9ns-kzdI"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-red-50 text-slate-700 hover:text-[#FF0000] border border-slate-200 hover:border-red-300 rounded-md text-[11px] font-medium transition-colors shadow-2xs"
                  >
                    <Youtube className="w-3.5 h-3.5 text-[#FF0000]" />
                    <span>YouTube</span>
                  </a>
                </div>
              </div>
            </div>
            <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setServiceModal(null)}
                className="px-5 py-2 bg-[#047857] hover:bg-[#064e3b] text-white font-semibold rounded-md text-xs transition-all active:scale-95 shadow-xs cursor-pointer"
              >
                Tutup Panduan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
