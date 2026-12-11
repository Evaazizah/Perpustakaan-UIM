import React, { useState, useEffect } from 'react';
import {
  User,
  CreditCard,
  BookMarked,
  Star,
  Clock,
  BookOpen,
  ArrowLeft,
  Calendar,
  AlertCircle,
  CheckCircle,
  QrCode,
  Sparkles,
  Trash2,
  ExternalLink,
  RefreshCw,
  LogOut,
  FileText,
  Plus,
  Search,
  Award,
  BookPlus,
  Download,
  Info,
  Layers,
  GraduationCap
} from 'lucide-react';
import JournalPortalModal from '../components/JournalPortalModal';
import InputKaryaModal from '../components/InputKaryaModal';
import UimLogo from '../components/UimLogo';
import { fetchUserBookmarks, toggleBookmark } from '../lib/bookmarkService';
import { fetchRatingsByUser } from '../lib/ratingService';
import { getLoansByNim, renewLoan } from '../lib/circulationService';
import { getRecommendationsForUser } from '../lib/recommendationEngine';
import { getStoredBooks, syncBooksFromFirebase } from '../lib/bookService';
import { fetchAllRatings } from '../lib/ratingService';
import {
  getUserAcademicWorks,
  subscribeJournals,
  syncJournalsFromFirebase,
  deleteJournal
} from '../lib/journalService';
import {
  COLLECTION_TYPES,
  COLLECTION_TYPE_LABELS,
  getCollectionActionCapabilities
} from '../lib/collectionService';

export default function UserProfile({
  currentUser,
  onBackToHome,
  onLogout,
  onSelectBook,
  initialTab = 'karya'
}) {
  const [activeTab, setActiveTab] = useState(initialTab || 'karya');
  const [bookmarks, setBookmarks] = useState([]);
  const [userRatings, setUserRatings] = useState([]);
  const [loans, setLoans] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [allBooks, setAllBooks] = useState([]);
  const [userWorks, setUserWorks] = useState([]);
  const [isInputKaryaOpen, setIsInputKaryaOpen] = useState(false);
  const [karyaFilterType, setKaryaFilterType] = useState('all'); // 'all' | 'buku' | 'artikel' | 'jurnal'
  const [karyaFilterStatus, setKaryaFilterStatus] = useState('all'); // 'all' | 'published' | 'pending' | 'rejected'
  const [karyaSearch, setKaryaSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [isJournalPortalOpen, setIsJournalPortalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const isDosen = currentUser?.role === 'dosen';
  const userId = currentUser?.uid || currentUser?.id || currentUser?.nim || 'anon';
  const userNim = currentUser?.nidn || currentUser?.nim || '-';
  const userName = currentUser?.nama || currentUser?.nama_lengkap || (isDosen ? 'Bapak/Ibu Dosen UIM' : 'Mahasiswa UIM');
  const userProdi = currentUser?.prodi || 'Sivitas Akademika UIM';
  const userFakultas = currentUser?.fakultas || 'Universitas Islam Madura';

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Load all user-specific data
  const loadUserData = async () => {
    setLoading(true);
    try {
      // 1. Bookmarks
      const bMarks = await fetchUserBookmarks(userId);
      setBookmarks(bMarks);

      // 2. Ratings
      const ratings = await fetchRatingsByUser(userId);
      setUserRatings(ratings);

      // 3. Loans
      const userLoans = getLoansByNim(userNim);
      setLoans(userLoans);

      // 4. Books & Global Ratings for IBCF (sinkronkan dari SQLite/IndexedDB/Firestore)
      const [booksList, allRatings] = await Promise.all([
        syncBooksFromFirebase(),
        fetchAllRatings(),
        syncJournalsFromFirebase({ includeAll: true })
      ]);
      setAllBooks(booksList);

      // 5. Personal Recommendations
      const personalRecs = getRecommendationsForUser(userId, booksList, allRatings, 6);
      setRecommendations(personalRecs);

      // 6. User Academic Works (Buku, Artikel, Jurnal)
      const works = getUserAcademicWorks(userId, userNim);
      setUserWorks(works);
    } catch (err) {
      console.error('Gagal memuat data pengguna:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUserData();

    // Subscribe live real-time karya ilmiah
    const unsub = subscribeJournals(() => {
      setUserWorks(getUserAcademicWorks(userId, userNim));
    });
    return () => unsub();
  }, [currentUser]);

  // Hapus Karya Sendiri
  const handleDeleteWork = async (workId, workTitle) => {
    if (!window.confirm(`Hapus pengajuan karya "${workTitle}" dari portofolio Anda?`)) return;
    try {
      await deleteJournal(workId);
      setUserWorks(getUserAcademicWorks(userId, userNim));
      showToast('Karya berhasil dihapus dari daftar.');
    } catch (err) {
      showToast('Gagal menghapus karya: ' + err.message);
    }
  };

  // Perpanjang Pinjaman
  const handleRenew = (loanId) => {
    try {
      renewLoan(loanId);
      setLoans(getLoansByNim(userNim));
      showToast('Masa pinjam berhasil diperpanjang 7 hari!');
    } catch (e) {
      showToast(e.message || 'Gagal memperpanjang pinjaman');
    }
  };

  // Hapus Bookmark
  const handleRemoveBookmark = async (book) => {
    const res = await toggleBookmark(userId, book);
    setBookmarks(res.bookmarks);
    showToast(`Buku "${book.judul}" dihapus dari daftar favorit.`);
  };

  const activeLoans = loans.filter((l) => l.status === 'dipinjam');
  const pastLoans = loans.filter((l) => l.status !== 'dipinjam');

  // Filter karya ilmiah user berdasarkan jenis dan status
  const filteredUserWorks = userWorks.filter((work) => {
    const isBuku = work.jenis_karya === COLLECTION_TYPES.BUKU || work.document_type === 'buku';
    const isArtikel = work.jenis_karya === COLLECTION_TYPES.ARTIKEL || work.document_type === 'prosiding';
    const isSkripsi = work.jenis_karya === COLLECTION_TYPES.SKRIPSI || work.document_type === 'skripsi';
    const isPerluVerifikasi = work.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI || work.document_type === 'perlu_verifikasi';
    const isJurnal = !isBuku && !isArtikel && !isSkripsi && !isPerluVerifikasi;

    const matchType =
      karyaFilterType === 'all' ||
      (karyaFilterType === 'buku' && isBuku) ||
      (karyaFilterType === 'artikel' && isArtikel) ||
      (karyaFilterType === 'jurnal' && isJurnal) ||
      (karyaFilterType === 'skripsi' && isSkripsi) ||
      (karyaFilterType === 'perlu_verifikasi' && isPerluVerifikasi);

    const matchStatus =
      karyaFilterStatus === 'all' || work.status === karyaFilterStatus;

    const q = karyaSearch.toLowerCase().trim();
    const matchSearch =
      !q ||
      work.judul?.toLowerCase().includes(q) ||
      work.penulis_utama?.toLowerCase().includes(q) ||
      work.penerbit?.toLowerCase().includes(q) ||
      work.nama_jurnal?.toLowerCase().includes(q) ||
      work.forum_seminar?.toLowerCase().includes(q) ||
      work.kata_kunci?.toLowerCase().includes(q);

    return matchType && matchStatus && matchSearch;
  });

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8 text-slate-800">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#064e3b] text-white px-5 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border border-emerald-500/40 animate-bounce">
          <CheckCircle className="w-4 h-4 text-amber-300" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Breadcrumb & Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <button
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 hover:text-emerald-950 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda Katalog OPAC</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-xs text-slate-500 hidden sm:inline">
              Sesi Masuk: <strong className="text-slate-800">{userName}</strong>
            </span>
            <button
              type="button"
              onClick={() => setIsInputKaryaOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-emerald-950 text-xs font-bold rounded-lg transition-all shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Input Karya (Buku/Artikel/Jurnal)</span>
            </button>
            <button
              type="button"
              onClick={() => setIsJournalPortalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#047857] text-xs font-semibold rounded-lg transition-colors border border-emerald-200"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Katalog Publikasi UIM</span>
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg transition-colors border border-red-200"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {/* Member Profile Banner & Digital KTM Header */}
        <div className="bg-gradient-to-r from-[#022c22] via-[#064e3b] to-[#047857] rounded-2xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-emerald-800/80 border-2 border-amber-300 flex items-center justify-center text-amber-300 font-bold text-2xl shadow-inner shrink-0">
                {userName.charAt(0).toUpperCase()}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">{userName}</h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-emerald-950">
                    <CheckCircle className="w-3 h-3 text-emerald-950" />
                    {isDosen ? 'Dosen Sivitas UIM' : 'Anggota Terverifikasi'}
                  </span>
                </div>
                <p className="text-xs text-emerald-200 font-mono">
                  {isDosen ? 'NIDN/NIP' : 'NIM'}: {userNim} • {userProdi}
                </p>
                <p className="text-xs text-emerald-100/80">
                  {userFakultas} • Universitas Islam Madura
                </p>
              </div>
            </div>

            {/* Quick Stat Badges (4 Kolom Termasuk Karya Ilmiah) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-emerald-950/40 p-3 rounded-xl border border-emerald-500/20 text-center shrink-0">
              <div className="px-2">
                <span className="block text-lg font-black text-amber-300">{userWorks.length}</span>
                <span className="text-[10px] text-emerald-200 uppercase tracking-wider">Karya Ilmiah</span>
              </div>
              <div className="px-2 border-l border-emerald-800/50">
                <span className="block text-lg font-black text-white">{activeLoans.length}</span>
                <span className="text-[10px] text-emerald-200 uppercase tracking-wider">Pinjaman Aktif</span>
              </div>
              <div className="px-2 border-l border-emerald-800/50">
                <span className="block text-lg font-black text-amber-300">{bookmarks.length}</span>
                <span className="text-[10px] text-emerald-200 uppercase tracking-wider">Buku Favorit</span>
              </div>
              <div className="px-2 border-l border-emerald-800/50">
                <span className="block text-lg font-black text-white">{userRatings.length}</span>
                <span className="text-[10px] text-emerald-200 uppercase tracking-wider">Rating Diberi</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-white rounded-xl shadow-sm p-1.5 gap-1 overflow-x-auto">
          <button
            onClick={() => setActiveTab('karya')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeTab === 'karya'
                ? 'bg-[#064e3b] text-white shadow-sm'
                : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-300" />
            <span>Karya Saya ({userWorks.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('loans')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeTab === 'loans'
                ? 'bg-[#064e3b] text-white shadow-sm'
                : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Sirkulasi & Pinjaman ({activeLoans.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('bookmarks')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeTab === 'bookmarks'
                ? 'bg-[#064e3b] text-white shadow-sm'
                : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-100'
            }`}
          >
            <BookMarked className="w-4 h-4" />
            <span>Buku Favorit ({bookmarks.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('ratings')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeTab === 'ratings'
                ? 'bg-[#064e3b] text-white shadow-sm'
                : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-100'
            }`}
          >
            <Star className="w-4 h-4" />
            <span>Riwayat Penilaian ({userRatings.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('recommendations')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeTab === 'recommendations'
                ? 'bg-[#064e3b] text-white shadow-sm'
                : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Rekomendasi Personal IBCF</span>
          </button>

          <button
            onClick={() => setActiveTab('ktm')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
              activeTab === 'ktm'
                ? 'bg-[#064e3b] text-white shadow-sm'
                : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-100'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>{isDosen ? 'Kartu Anggota Dosen' : 'KTM Digital'}</span>
          </button>
        </div>

        {/* Tab 0: Karya Ilmiah & Publikasi Mandiri (Buku, Artikel, Jurnal) */}
        {activeTab === 'karya' && (
          <div className="space-y-6">
            {/* Top Action & Stat Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-emerald-800">
                  <BookOpen className="w-5 h-5 text-emerald-700" />
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    Karya Akademik & Publikasi Mandiri ({userWorks.length})
                  </h2>
                </div>
                <p className="text-xs text-slate-500 max-w-xl leading-relaxed">
                  Sebagai sivitas akademika UIM ({isDosen ? 'Dosen Pendidik' : 'Mahasiswa'}), Anda dapat menginput <strong>Buku</strong> karya sendiri, <strong>Artikel</strong> prosiding, atau naskah <strong>Jurnal</strong> penelitian untuk diterbitkan di Repositori & Katalog Perpustakaan.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsInputKaryaOpen(true)}
                  className="px-4 py-2.5 bg-[#047857] hover:bg-[#064e3b] text-white font-bold text-xs rounded-xl transition-all shadow-md flex items-center gap-2 hover:scale-102"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Input Karya Baru (Buku/Artikel/Jurnal)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsJournalPortalOpen(true)}
                  className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 border border-slate-200"
                >
                  <Layers className="w-4 h-4 text-emerald-700" />
                  <span>Jelajahi Repositori Publik</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
              {/* Search Bar */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={karyaSearch}
                  onChange={(e) => setKaryaSearch(e.target.value)}
                  placeholder="Cari karya berdasarkan judul, penerbit, wadah jurnal, atau kata kunci..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
                />
              </div>

              {/* Filter Jenis: Semua | Buku | Artikel | Jurnal | Skripsi */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setKaryaFilterType('all')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    karyaFilterType === 'all'
                      ? 'bg-white text-emerald-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({userWorks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setKaryaFilterType('buku')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    karyaFilterType === 'buku'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  📖 Buku ({userWorks.filter((w) => w.jenis_karya === 'buku' || w.document_type === 'buku').length})
                </button>
                <button
                  type="button"
                  onClick={() => setKaryaFilterType('artikel')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    karyaFilterType === 'artikel'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  📄 Artikel ({userWorks.filter((w) => w.jenis_karya === 'artikel' || w.document_type === 'prosiding').length})
                </button>
                <button
                  type="button"
                  onClick={() => setKaryaFilterType('jurnal')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    karyaFilterType === 'jurnal'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  📑 Jurnal ({userWorks.filter((w) => (!w.jenis_karya || w.jenis_karya === 'jurnal') && w.document_type !== 'prosiding' && w.document_type !== 'skripsi' && w.document_type !== 'buku').length})
                </button>
                <button
                  type="button"
                  onClick={() => setKaryaFilterType('skripsi')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                    karyaFilterType === 'skripsi'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🎓 Skripsi ({userWorks.filter((w) => w.jenis_karya === 'skripsi' || w.document_type === 'skripsi').length})
                </button>
              </div>

              {/* Filter Status */}
              <select
                value={karyaFilterStatus}
                onChange={(e) => setKaryaFilterStatus(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:border-emerald-600 cursor-pointer"
              >
                <option value="all">Semua Status</option>
                <option value="published">Terbit di Repositori</option>
                <option value="pending">Menunggu Kurasi</option>
                <option value="rejected">Perlu Revisi</option>
              </select>
            </div>

            {/* List of Works Cards */}
            {filteredUserWorks.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-dashed border-slate-200 shadow-sm space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-100">
                  <BookPlus className="w-7 h-7" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h3 className="font-bold text-sm text-slate-800">
                    {karyaSearch || karyaFilterType !== 'all' || karyaFilterStatus !== 'all'
                      ? 'Tidak ada karya yang sesuai dengan filter'
                      : 'Belum Ada Karya yang Diunggah'}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {karyaSearch || karyaFilterType !== 'all' || karyaFilterStatus !== 'all'
                      ? 'Coba ubah kata kunci pencarian atau ganti filter kategori di atas.'
                      : 'Kembangkan portofolio akademik sivitas UIM dengan menginput buku karya sendiri, artikel prosiding, atau naskah jurnal penelitian Anda.'}
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setIsInputKaryaOpen(true)}
                    className="px-5 py-2.5 bg-[#047857] hover:bg-[#064e3b] text-white font-bold text-xs rounded-xl shadow-md transition-all inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Mulai Input Karya Sekarang</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredUserWorks.map((work) => {
                  const isBuku = work.jenis_karya === COLLECTION_TYPES.BUKU || work.document_type === 'buku';
                  const isArtikel = work.jenis_karya === COLLECTION_TYPES.ARTIKEL || work.document_type === 'prosiding';
                  const isSkripsi = work.jenis_karya === COLLECTION_TYPES.SKRIPSI || work.document_type === 'skripsi';
                  const isPerluVerifikasi = work.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI || work.document_type === 'perlu_verifikasi';
                  const caps = getCollectionActionCapabilities(work, { currentUser });

                  return (
                    <div
                      key={work.id}
                      className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-emerald-500/80 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between space-y-3"
                    >
                      <div>
                        {/* Badges Bar: Jenis & Status */}
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isBuku
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : isArtikel
                                ? 'bg-sky-100 text-sky-800 border border-sky-200'
                                : isSkripsi
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : isPerluVerifikasi
                                ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                : 'bg-purple-100 text-purple-800 border border-purple-200'
                            }`}
                          >
                            {isBuku ? (
                              <>
                                <BookOpen className="w-3 h-3 text-emerald-700" />
                                <span>Koleksi Buku Teks</span>
                              </>
                            ) : isArtikel ? (
                              <>
                                <FileText className="w-3 h-3 text-sky-700" />
                                <span>Artikel & Prosiding</span>
                              </>
                            ) : isSkripsi ? (
                              <>
                                <GraduationCap className="w-3 h-3 text-amber-700" />
                                <span>Skripsi & Tugas Akhir</span>
                              </>
                            ) : isPerluVerifikasi ? (
                              <>
                                <AlertCircle className="w-3 h-3 text-rose-700" />
                                <span>{COLLECTION_TYPE_LABELS[COLLECTION_TYPES.PERLU_VERIFIKASI]}</span>
                              </>
                            ) : (
                              <>
                                <Award className="w-3 h-3 text-purple-700" />
                                <span>Jurnal Ilmiah</span>
                              </>
                            )}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              work.status === 'published'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : work.status === 'rejected'
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {work.status === 'published' ? (
                              <>
                                <CheckCircle className="w-3 h-3 text-emerald-600" />
                                <span>Terbit di Repositori & Katalog</span>
                              </>
                            ) : work.status === 'rejected' ? (
                              <>
                                <AlertCircle className="w-3 h-3 text-red-600" />
                                <span>Perlu Revisi</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-amber-600" />
                                <span>Menunggu Kurasi Pustakawan</span>
                              </>
                            )}
                          </span>
                        </div>

                        {/* Indikator Lokasi Penyimpanan Resmi */}
                        <div className="mb-2">
                          <span className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            isBuku
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : isArtikel
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : isSkripsi
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : isPerluVerifikasi
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-purple-50 text-purple-800 border-purple-200'
                          }`}>
                            {isBuku ? 'Tersimpan di Halaman Buku (Katalog OPAC)' : isArtikel ? 'Tersimpan di Halaman Artikel & Prosiding' : isSkripsi ? 'Tersimpan di Halaman Repositori Skripsi' : isPerluVerifikasi ? 'Menunggu Klasifikasi Pustakawan (Staging)' : 'Tersimpan di Halaman Portal Jurnal'}
                          </span>
                        </div>

                        {/* Judul Karya */}
                        <h3 className="font-bold text-sm text-slate-900 leading-snug line-clamp-2">
                          {work.judul}
                        </h3>

                        {/* Penulis & Rekan */}
                        <p className="text-[11px] text-slate-500 mt-1">
                          Penulis Utama: <strong className="text-slate-800 font-semibold">{work.penulis_utama || work.penulis}</strong>
                          {work.rekan_penulis ? ` • Bersama: ${work.rekan_penulis}` : ''}
                        </p>

                        {/* Metadata Spesifik */}
                        <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 space-y-1 bg-slate-50/70 p-2.5 rounded-xl">
                          {isBuku && (
                            <>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                <span>Penerbit: <strong>{work.penerbit || 'UIM Press'}</strong></span>
                                <span>•</span>
                                <span>Tahun: <strong>{work.tahun || work.tahun_terbit}</strong></span>
                                {work.kota_terbit && <span>({work.kota_terbit})</span>}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-500 text-[10px]">
                                {work.isbn && <span className="font-mono">ISBN: {work.isbn}</span>}
                                {work.jumlah_halaman && <span>• {work.jumlah_halaman}</span>}
                                {work.kategori && <span>• Kategori: {work.kategori}</span>}
                              </div>
                            </>
                          )}

                          {isArtikel && (
                            <>
                              <p className="line-clamp-1">
                                Forum: <strong>{work.forum_seminar || work.nama_prosiding || 'Seminar Akademik'}</strong>
                              </p>
                              <div className="flex items-center gap-3 text-slate-500 text-[10px]">
                                <span>Tahun: {work.tahun}</span>
                                {work.halaman && <span>• Halaman: {work.halaman}</span>}
                              </div>
                            </>
                          )}

                          {isSkripsi && (
                            <>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                <span>Jenjang: <strong>{work.jenjang || 'S1 - Sarjana'}</strong></span>
                                <span>•</span>
                                <span>Tahun Lulus: <strong>{work.tahun_lulus || work.tahun}</strong></span>
                              </div>
                              <div className="space-y-0.5 text-slate-500 text-[10px]">
                                {work.dosen_pembimbing1 && (
                                  <p>Pembimbing 1: <strong className="text-slate-700">{work.dosen_pembimbing1}</strong></p>
                                )}
                                {work.dosen_pembimbing2 && (
                                  <p>Pembimbing 2: <strong className="text-slate-700">{work.dosen_pembimbing2}</strong></p>
                                )}
                                {work.dosen_penguji && (
                                  <p>Penguji: <strong className="text-slate-700">{work.dosen_penguji}</strong></p>
                                )}
                              </div>
                            </>
                          )}

                          {isJurnal && (
                            <>
                              <p className="line-clamp-1">
                                Wadah: <strong>{work.nama_jurnal || 'Jurnal UIM'}</strong>
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-500 text-[10px]">
                                {work.volume && <span>{work.volume}</span>}
                                {work.nomor && <span>{work.nomor}</span>}
                                <span>({work.tahun})</span>
                                {work.issn && <span className="font-mono">ISSN: {work.issn}</span>}
                                {work.doi && <span className="font-mono">DOI: {work.doi}</span>}
                              </div>
                            </>
                          )}

                          {/* Sinopsis / Abstrak Cuplikan */}
                          {(work.sinopsis || work.abstrak_id) && (
                            <p className="text-[11px] text-slate-500 line-clamp-2 italic pt-1 border-t border-slate-200/50">
                              "{work.sinopsis || work.abstrak_id}"
                            </p>
                          )}
                        </div>

                        {/* Catatan Pustakawan jika ada */}
                        {work.catatan_pustakawan && (
                          <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-1.5">
                            <Info className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                            <span>Catatan Pustakawan: {work.catatan_pustakawan}</span>
                          </div>
                        )}
                      </div>

                      {/* Bottom Actions */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-[10px] text-slate-400">
                          Diajukan: {work.submitted_at ? new Date(work.submitted_at).toLocaleDateString('id-ID') : '-'}
                        </span>

                        <div className="flex items-center gap-2">
                          {caps.canDownloadNow ? (
                            <a
                              href={caps.pdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-[#047857] hover:bg-[#064e3b] text-white rounded-lg font-bold text-xs transition-colors inline-flex items-center gap-1 shadow-2xs"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download PDF</span>
                            </a>
                          ) : caps.showOnlineButton ? (
                            <a
                              href={caps.onlineAccessUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-bold text-xs transition-colors inline-flex items-center gap-1 shadow-2xs"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Akses Online</span>
                            </a>
                          ) : caps.showSourceButton ? (
                            <a
                              href={caps.externalSourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-white rounded-lg font-bold text-xs transition-colors inline-flex items-center gap-1 shadow-2xs"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Lihat Sumber</span>
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Dokumen Belum Tersedia</span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteWork(work.id, work.judul)}
                            title="Hapus / Tarik Pengajuan Karya"
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 1: Sirkulasi & Peminjaman */}
        {activeTab === 'loans' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-emerald-700" />
                  <span>Pinjaman Buku Sedang Berjalan</span>
                </h2>
                <span className="text-xs text-slate-500">Maksimal 2 buku</span>
              </div>

              {activeLoans.length === 0 ? (
                <div className="text-center py-10 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <BookOpen className="w-10 h-10 mx-auto text-slate-400 mb-2" />
                  <p className="font-semibold text-sm">Tidak ada pinjaman aktif saat ini</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Silakan cari dan pinjam buku di Katalog OPAC UIM.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeLoans.map((loan) => {
                    const dueDate = new Date(loan.tanggalJatuhTempo);
                    const now = new Date();
                    const isOverdue = now > dueDate;
                    const diffDays = Math.ceil(Math.abs(dueDate - now) / (1000 * 60 * 60 * 24));

                    return (
                      <div
                        key={loan.id}
                        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                          isOverdue
                            ? 'bg-red-50/50 border-red-200'
                            : 'bg-emerald-50/30 border-emerald-100'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {loan.cover_url ? (
                            <img
                              src={loan.cover_url}
                              alt={loan.judul}
                              className="w-12 h-16 object-cover rounded-lg shadow-sm shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-16 bg-emerald-800 text-white rounded-lg flex items-center justify-center font-bold text-xs shrink-0">
                              UIM
                            </div>
                          )}
                          <div className="space-y-1">
                            <h3 className="font-bold text-sm text-slate-800 line-clamp-1">{loan.judul}</h3>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              <span>Tgl Pinjam: {loan.tanggalPinjam}</span>
                              <span>•</span>
                              <span className={isOverdue ? 'text-red-700 font-bold' : 'text-emerald-700 font-semibold'}>
                                Batas Kembali: {loan.tanggalJatuhTempo}
                              </span>
                            </div>
                            <div className="pt-1">
                              {isOverdue ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700">
                                  <AlertCircle className="w-3.5 h-3.5" />
                                  Terlambat {diffDays} hari • Estimasi Denda: Rp {(diffDays * 500).toLocaleString('id-ID')}
                                </span>
                              ) : (
                                <span className="text-[11px] text-emerald-700 font-medium">
                                  Sisa waktu peminjaman: {diffDays} hari lagi
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <button
                            onClick={() => handleRenew(loan.id)}
                            disabled={isOverdue || (loan.perpanjangan || 0) >= 2}
                            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${
                              isOverdue || (loan.perpanjangan || 0) >= 2
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm'
                            }`}
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Perpanjang (+7 Hari)</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Riwayat Pinjaman Selesai */}
            {pastLoans.length > 0 && (
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
                <h3 className="text-sm font-bold text-slate-800 mb-3">
                  Riwayat Pengembalian Buku ({pastLoans.length})
                </h3>
                <div className="divide-y divide-slate-100 text-xs">
                  {pastLoans.map((pl) => (
                    <div key={pl.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-800">{pl.judul}</p>
                        <p className="text-[11px] text-slate-400">
                          Dipinjam {pl.tanggalPinjam} • Dikembalikan {pl.tanggalKembali || '-'}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-bold">
                        Selesai
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Buku Favorit / Bookmark */}
        {activeTab === 'bookmarks' && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <h2 className="text-base font-bold text-slate-800 mb-4 flex items-center gap-2">
              <BookMarked className="w-5 h-5 text-emerald-700" />
              <span>Daftar Buku Favorit Anda</span>
            </h2>

            {bookmarks.length === 0 ? (
              <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <BookMarked className="w-10 h-10 mx-auto text-slate-400 mb-2" />
                <p className="font-semibold text-sm">Belum ada buku yang ditandai favorit</p>
                <p className="text-xs text-slate-400 mt-1">
                  Klik tombol bookmark pada kartu buku di katalog untuk menyimpannya di sini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-4 rounded-xl border border-slate-200 hover:border-emerald-500 transition-all flex gap-3 group relative bg-white shadow-sm hover:shadow"
                  >
                    {bm.cover_url ? (
                      <img
                        src={bm.cover_url}
                        alt={bm.judul}
                        className="w-16 h-24 object-cover rounded-lg shadow-sm shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-24 bg-[#064e3b] text-amber-300 font-bold text-xs flex items-center justify-center rounded-lg shrink-0">
                        UIM
                      </div>
                    )}
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                          {bm.kategori || 'Koleksi'}
                        </span>
                        <h4 className="font-bold text-xs text-slate-900 line-clamp-2 mt-0.5">{bm.judul}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">{bm.penulis}</p>
                        {bm.lokasi_rak && (
                          <p className="text-[10px] text-slate-400 mt-1">Rak: {bm.lokasi_rak}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 mt-2">
                        <button
                          onClick={() => onSelectBook && onSelectBook(bm)}
                          className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1"
                        >
                          <span>Lihat Koleksi</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleRemoveBookmark(bm)}
                          title="Hapus dari Favorit"
                          className="text-slate-400 hover:text-red-600 transition-colors p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Riwayat Penilaian (Rating) */}
        {activeTab === 'ratings' && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Star className="w-5 h-5 text-amber-500" />
                <span>Riwayat Penilaian & Ulasan Buku</span>
              </h2>
              <span className="text-xs text-slate-500">
                Bahan bakar algoritma Item-Based Collaborative Filtering
              </span>
            </div>

            {userRatings.length === 0 ? (
              <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Star className="w-10 h-10 mx-auto text-amber-300 mb-2" />
                <p className="font-semibold text-sm">Anda belum memberikan rating pada buku apa pun</p>
                <p className="text-xs text-slate-400 mt-1">
                  Beri rating 1–5 bintang pada buku yang Anda baca untuk mendapatkan rekomendasi yang presisi!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {userRatings.map((r) => {
                  const matchedBook = allBooks.find((b) => String(b.id) === String(r.id_buku));
                  return (
                    <div
                      key={r.id || `${r.id_user}_${r.id_buku}`}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <h4 className="font-bold text-sm text-slate-900">
                          {matchedBook?.judul || `Koleksi Buku #${r.id_buku}`}
                        </h4>
                        <p className="text-xs text-slate-500">
                          Penulis: {matchedBook?.penulis || 'Koleksi Perpustakaan UIM'}
                        </p>
                        {r.ulasan && (
                          <p className="text-xs text-slate-700 italic bg-white p-2 rounded-lg border border-slate-200 mt-1">
                            "{r.ulasan}"
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400 pt-0.5">
                          Dinilai pada: {r.updated_at ? new Date(r.updated_at).toLocaleDateString('id-ID') : '-'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg shrink-0">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-4 h-4 ${
                              star <= r.nilai_rating
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-slate-300'
                            }`}
                          />
                        ))}
                        <span className="font-black text-amber-900 text-xs ml-1">
                          {r.nilai_rating}.0
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Rekomendasi Personal IBCF */}
        {activeTab === 'recommendations' && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-500" />
                  <span>Rekomendasi Personal untuk {userName}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dihitung menggunakan algoritma <strong>Item-Based Collaborative Filtering (IBCF)</strong> dan <strong>Cosine Similarity</strong>.
                </p>
              </div>
              <button
                onClick={loadUserData}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 border border-emerald-200"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Hitung Ulang</span>
              </button>
            </div>

            {recommendations.length === 0 ? (
              <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Sparkles className="w-10 h-10 mx-auto text-amber-400 mb-2" />
                <p className="font-semibold text-sm">Belum ada rekomendasi yang dapat dihitung</p>
                <p className="text-xs text-slate-400 mt-1">
                  Mulai berikan rating pada minimal 1 buku agar sistem dapat memetakan minat baca Anda!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl border border-slate-200 hover:border-emerald-600 transition-all flex flex-col justify-between bg-white shadow-sm hover:shadow-md group"
                  >
                    <div className="flex gap-3">
                      {rec.cover_url ? (
                        <img
                          src={rec.cover_url}
                          alt={rec.judul}
                          className="w-16 h-24 object-cover rounded-lg shadow-sm shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-24 bg-[#064e3b] text-amber-300 font-bold text-xs flex items-center justify-center rounded-lg shrink-0">
                          UIM
                        </div>
                      )}
                      <div>
                        <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                          {rec.kategori || 'Koleksi'}
                        </span>
                        <h4 className="font-bold text-xs text-slate-900 line-clamp-2 mt-0.5">{rec.judul}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">{rec.penulis}</p>
                        
                        {rec.predictedScore && (
                          <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-900 border border-amber-200 rounded text-[10px] font-black">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            <span>Prediksi: {rec.predictedScore} / 5.0</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <p className="text-[10px] text-slate-500 italic mb-2 line-clamp-1">
                        {rec.reason || 'Disesuaikan dengan selera baca Anda'}
                      </p>
                      <button
                        onClick={() => onSelectBook && onSelectBook(rec)}
                        className="w-full py-1.5 bg-[#064e3b] hover:bg-[#022c22] text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1"
                      >
                        <span>Lihat Detail Koleksi</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Kartu Anggota (KTM / Dosen) Digital */}
        {activeTab === 'ktm' && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 max-w-xl mx-auto">
            <h2 className="text-base font-bold text-slate-800 mb-4 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-700" />
              <span>{isDosen ? 'Kartu Anggota Dosen Perpustakaan Digital' : 'Kartu Anggota Perpustakaan (KTM Digital)'}</span>
            </h2>

            {/* Visual Member Card */}
            <div className="bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] p-6 rounded-2xl text-white shadow-xl relative overflow-hidden border-2 border-amber-300">
              <div className="flex items-center justify-between border-b border-emerald-500/30 pb-3">
                <div className="flex items-center gap-2.5">
                  <UimLogo className="w-8 h-8" />
                  <div>
                    <h3 className="font-bold text-xs tracking-wider">UNIVERSITAS ISLAM MADURA</h3>
                    <p className="text-[9px] text-amber-300 font-semibold tracking-wide">UPT PERPUSTAKAAN PUSAT</p>
                  </div>
                </div>
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-400 text-emerald-950 font-bold uppercase">
                  {isDosen ? 'Dosen Sivitas' : 'Mahasiswa'}
                </span>
              </div>

              <div className="flex items-center gap-4 py-5">
                <div className="w-16 h-20 bg-emerald-900 border-2 border-amber-300/80 rounded-lg flex items-center justify-center font-bold text-amber-300 text-2xl shrink-0">
                  {userName.charAt(0).toUpperCase()}
                </div>
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-bold text-white">{userName}</p>
                  <p className="text-emerald-200 font-mono">{isDosen ? 'NIDN/NIP' : 'NIM'}: {userNim}</p>
                  <p className="text-[11px] text-emerald-100/90">{userProdi}</p>
                  <p className="text-[10px] text-emerald-300">
                    Berlaku: {isDosen ? 'Sivitas Akademika Aktif UIM' : 'Selama Menjadi Mahasiswa Aktif'}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-emerald-500/30 flex items-center justify-between text-[10px] text-emerald-200">
                <div className="flex items-center gap-1.5">
                  <QrCode className="w-5 h-5 text-amber-300" />
                  <span className="font-mono">{userNim}-UIM-LIB</span>
                </div>
                <span className="text-amber-300 font-semibold">Kampus Bettet, Pamekasan</span>
              </div>
            </div>

            <p className="text-xs text-slate-500 text-center mt-4">
              Tunjukkan Kartu Digital ini kepada pustakawan di Meja Sirkulasi saat mengambil atau mengembalikan buku.
            </p>
          </div>
        )}
      </div>

      {/* ================= MODAL PORTAL JURNAL & KARYA ILMIAH ================= */}
      <JournalPortalModal
        isOpen={isJournalPortalOpen}
        onClose={() => setIsJournalPortalOpen(false)}
        currentUser={currentUser}
      />

      {/* ================= MODAL INPUT KARYA MANDIRI (BUKU/ARTIKEL/JURNAL) ================= */}
      <InputKaryaModal
        isOpen={isInputKaryaOpen}
        onClose={() => setIsInputKaryaOpen(false)}
        currentUser={currentUser}
        onSuccess={(newWork) => {
          showToast(`Karya "${newWork.judul}" berhasil disimpan!`);
        }}
      />
    </div>
  );
}

