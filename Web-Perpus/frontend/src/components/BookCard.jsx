import React, { useState, useEffect } from 'react';
import {
  Star,
  BookmarkPlus,
  CheckCircle2,
  BookMarked,
  Eye,
  X,
  Trash2,
  BookOpen,
  FileText,
  Newspaper,
  GraduationCap,
  Building2,
  ExternalLink,
  Download,
  Globe,
  AlertTriangle,
  Lock
} from 'lucide-react';
import {
  COLLECTION_TYPES,
  classifyCollectionMetadata,
  getCollectionActionCapabilities,
  sanitizeCoverUrl
} from '../lib/collectionService';

/**
 * Deteksi jenis karya ilmiah berbasis metadata: buku, jurnal, artikel, skripsi, atau perlu_verifikasi
 */
export function getKaryaType(book) {
  if (!book) return COLLECTION_TYPES.PERLU_VERIFIKASI;
  if (book.jenis_karya && Object.values(COLLECTION_TYPES).includes(book.jenis_karya)) {
    return book.jenis_karya;
  }
  return classifyCollectionMetadata(book).jenis_karya;
}

/**
 * Periksa apakah koleksi memiliki gambar sampul asli (bukan placeholder stok tak relevan)
 */
export function hasRealCover(book) {
  if (!book || !book.cover_url) return false;
  return Boolean(sanitizeCoverUrl(book.cover_url));
}

export const KARYA_THEME = {
  buku: {
    label: 'Buku Teks',
    icon: BookOpen,
    badgeBg: 'bg-emerald-600',
    badgeText: 'text-white',
    pillBg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    darkPillBg: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
    gradient: 'from-[#064e3b] via-[#0f172a] to-[#022c22]',
    sublabel: 'Monograf & Buku Teks Akademik'
  },
  jurnal: {
    label: 'Jurnal Ilmiah',
    icon: Newspaper,
    badgeBg: 'bg-purple-600',
    badgeText: 'text-white',
    pillBg: 'bg-purple-50 text-purple-800 border-purple-200',
    darkPillBg: 'bg-purple-500/20 text-purple-200 border-purple-500/40',
    gradient: 'from-[#1e1b4b] via-[#0f172a] to-[#312e81]',
    sublabel: 'Publikasi Jurnal Terakreditasi'
  },
  artikel: {
    label: 'Artikel & Prosiding',
    icon: FileText,
    badgeBg: 'bg-sky-600',
    badgeText: 'text-white',
    pillBg: 'bg-sky-50 text-sky-800 border-sky-200',
    darkPillBg: 'bg-sky-500/20 text-sky-200 border-sky-500/40',
    gradient: 'from-[#082f49] via-[#0f172a] to-[#0c4a6e]',
    sublabel: 'Prosiding & Makalah Konferensi'
  },
  skripsi: {
    label: 'Repository Skripsi',
    icon: GraduationCap,
    badgeBg: 'bg-amber-600',
    badgeText: 'text-white',
    pillBg: 'bg-amber-50 text-amber-800 border-amber-200',
    darkPillBg: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
    gradient: 'from-[#451a03] via-[#0f172a] to-[#78350f]',
    sublabel: 'Tugas Akhir Civitas Akademika'
  },
  perlu_verifikasi: {
    label: 'Perlu Verifikasi',
    icon: AlertTriangle,
    badgeBg: 'bg-slate-600',
    badgeText: 'text-white',
    pillBg: 'bg-amber-50 text-amber-900 border-amber-300',
    darkPillBg: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    gradient: 'from-[#334155] via-[#0f172a] to-[#1e293b]',
    sublabel: 'Menunggu Verifikasi Jenis Koleksi'
  }
};

export default function BookCard({
  book,
  userRating,
  onRateBook,
  onBorrowBook,
  isBorrowed = false,
  isRecommendation = false,
  isAdmin = false,
  onDeleteBook,
  isBookmarked = false,
  onToggleBookmark,
  currentUser = null,
  activeLoans = [],
  systemConfig = {},
  onOpenAuth,
  autoOpenNonce = null,
  headless = false,
  onCloseModal,
  onOpenPage
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  const openDetailView = () => {
    if (onOpenPage) {
      onOpenPage(book);
      return;
    }
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenNonce) {
      setIsModalOpen(true);
    }
  }, [autoOpenNonce]);

  const closeDetailModal = () => {
    setIsModalOpen(false);
    if (onCloseModal) onCloseModal();
  };

  const karyaType = getKaryaType(book);
  const theme = KARYA_THEME[karyaType] || KARYA_THEME.perlu_verifikasi;
  const TypeIcon = theme.icon;
  const validCoverUrl = sanitizeCoverUrl(book?.cover_url);
  useEffect(() => {
    setImgFailed(false);
  }, [validCoverUrl]);
  const realCover = Boolean(validCoverUrl) && !imgFailed;

  const actions = getCollectionActionCapabilities(book, {
    currentUser,
    activeLoans,
    systemConfig
  });

  const isUimOwned = book?.is_uim_owned === true;
  const isPhysical = book?.is_physical === true;
  const totalCopies = Number(book?.total_eksemplar ?? book?.salin ?? 0);
  const availableCopies =
    typeof book?.available_copies === 'number'
      ? book.available_copies
      : Math.max(0, totalCopies - (activeLoans?.filter((l) => String(l.bookId) === String(book?.id) && (l.status === 'dipinjam' || l.status === 'terlambat')).length || 0));

  const institutionLabel = book?.owner_institution || book?.universitas || 'Institusi Mitra';
  const sourceLabel = book?.source_name || book?.source || (isUimOwned ? 'Perpustakaan UIM' : 'Sumber Eksternal');

  // Badge status ketersediaan di sudut bawah sampul
  let statusPillText = 'Referensi Luar';
  let statusPillClass = 'bg-sky-700 text-white';
  if (isUimOwned && isPhysical) {
    if (isBorrowed) {
      statusPillText = 'Sedang Anda Pinjam';
      statusPillClass = 'bg-amber-500 text-slate-950';
    } else if (availableCopies > 0) {
      statusPillText = `Tersedia (${availableCopies}/${totalCopies})`;
      statusPillClass = 'bg-emerald-600 text-white';
    } else {
      statusPillText = 'Stok Habis / Dipinjam';
      statusPillClass = 'bg-rose-600 text-white';
    }
  } else if (isUimOwned) {
    statusPillText = 'Digital UIM';
    statusPillClass = 'bg-teal-700 text-white';
  }

  const handleDownloadClick = () => {
    if (actions.requiresLoginForDownload && !actions.canDownloadNow) {
      if (onOpenAuth) onOpenAuth('login');
      else alert('Silakan masuk sebagai anggota UIM terverifikasi untuk mengunduh dokumen ini.');
      return;
    }
    if (actions.pdfUrl) {
      window.open(actions.pdfUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <>
      {!headless && (
      <div
        className={`group bg-white rounded-xl overflow-hidden flex flex-col transition-all duration-300 hover:shadow-lg hover:-translate-y-1 border relative ${
          isRecommendation
            ? 'border-emerald-500/60 ring-1 ring-emerald-500/30 shadow-md'
            : 'border-slate-200 hover:border-[#047857]/60 shadow-xs'
        }`}
      >
        {isRecommendation && (
          <div className="absolute top-0 right-0 z-20 bg-emerald-800 text-white text-[10px] font-semibold px-2.5 py-0.5 rounded-bl-lg shadow-xs flex items-center gap-1">
            <span>Rekomendasi Pilihan</span>
          </div>
        )}

        {/* Cover / Academic Card Container */}
        <div
          className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900 cursor-pointer select-none"
          onClick={openDetailView}
        >
          {realCover ? (
            <>
              <img
                src={validCoverUrl}
                alt={book.judul}
                loading="lazy"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent opacity-80 group-hover:opacity-90 transition-opacity" />
            </>
          ) : (
            <div className={`w-full h-full p-4 flex flex-col justify-between bg-gradient-to-br ${theme.gradient} text-white relative`}>
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
              <div className="absolute -right-6 -bottom-6 opacity-10 pointer-events-none">
                <TypeIcon className="w-40 h-40 text-white" />
              </div>

              <div className="relative z-10 flex items-center justify-between gap-2 pt-6">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase border backdrop-blur-sm ${theme.darkPillBg}`}>
                  <TypeIcon className="w-3 h-3" />
                  <span>{theme.label}</span>
                </span>
                <span className="text-[9px] font-mono tracking-wider text-slate-300/90 uppercase truncate max-w-[90px]">
                  {isUimOwned ? 'UIM PAMEKASAN' : 'REFERENSI'}
                </span>
              </div>

              <div className="relative z-10 my-auto py-2">
                <div className="w-8 h-0.5 bg-amber-400/80 mb-2 rounded-full" />
                <h4 className="font-serif font-bold text-white text-xs sm:text-sm leading-snug line-clamp-4 group-hover:text-amber-200 transition-colors">
                  {book.judul}
                </h4>
                <p className="text-[11px] text-emerald-200/90 font-medium mt-2 line-clamp-2">
                  {book.penulis || 'Penulis Tidak Tercatat'}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                  {book.nama_jurnal || book.kategori || theme.sublabel}
                </p>
              </div>

              <div className="relative z-10 pt-2 pb-6 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-300">
                <span className="font-mono text-amber-300/90">
                  {book.tahun || book.tahun_terbit || '-'}
                </span>
                <span className="truncate max-w-[120px] text-right text-slate-300 text-[9px]">
                  {sourceLabel}
                </span>
              </div>
            </div>
          )}

          {/* Badge Jenis Koleksi */}
          <div className="absolute top-3 left-3 z-20 flex flex-col gap-1 items-start">
            <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded-md text-white shadow-sm flex items-center gap-1 ${theme.badgeBg}`}>
              <TypeIcon className="w-2.5 h-2.5" />
              <span>{theme.label}</span>
            </span>
          </div>

          {/* Admin Quick Delete Action */}
          {isAdmin && onDeleteBook && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`Hapus koleksi "${book.judul}" dari katalog?`)) {
                  onDeleteBook(book.id);
                }
              }}
              title="Hapus Koleksi (Akses Pustakawan)"
              className="absolute top-3 right-3 z-30 p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-md backdrop-blur-sm transition-transform hover:scale-110"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Quick Preview Hover Button */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-20 bg-slate-950/30">
            <span className="px-3.5 py-2 rounded-xl bg-white/95 text-slate-900 text-xs font-bold shadow-xl backdrop-blur-sm flex items-center gap-1.5 transform translate-y-2 group-hover:translate-y-0 transition-all">
              <Eye className="w-4 h-4 text-[#047857]" />
              <span>Lihat Detail</span>
            </span>
          </div>

          {/* Bottom Status Pill */}
          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-white/95 font-medium z-10 gap-1">
            <span className="flex items-center gap-1 bg-black/70 px-2 py-0.5 rounded text-[10px] backdrop-blur-sm font-mono text-slate-200 truncate max-w-[100px]">
              <BookMarked className="w-3 h-3 text-amber-300 shrink-0" />
              <span className="truncate">{isUimOwned ? 'UIM' : sourceLabel}</span>
            </span>
            <span className={`font-bold px-2 py-0.5 rounded text-[10px] shadow-xs shrink-0 ${statusPillClass}`}>
              {statusPillText}
            </span>
          </div>
        </div>

        {/* Book / Collection Card Body */}
        <div className="p-4 flex-1 flex flex-col justify-between bg-white">
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${theme.pillBg}`}>
                {theme.label}
              </span>
              <span className="text-[11px] font-mono text-emerald-800 font-bold">
                {book.tahun || book.tahun_terbit || '-'}
              </span>
            </div>

            <h3
              onClick={openDetailView}
              className="font-extrabold text-slate-900 text-sm leading-snug line-clamp-2 cursor-pointer group-hover:text-[#047857] transition-colors"
              title={book.judul}
            >
              {book.judul}
            </h3>

            <p className="text-xs text-slate-600 mt-1 line-clamp-1">
              Penulis: <span className="font-semibold text-slate-800">{book.penulis || 'Anonim'}</span>
            </p>

            <p className="text-[11px] text-emerald-800 font-medium flex items-center gap-1 mt-1 truncate" title={institutionLabel}>
              <Building2 className="w-3 h-3 text-emerald-700 shrink-0" />
              <span className="truncate">{institutionLabel}</span>
            </p>

            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 gap-2">
              <span className="truncate max-w-[130px]">{book.nama_jurnal || book.penerbit || sourceLabel}</span>
              <span className="font-mono font-medium truncate">
                {book.isbn ? `ISBN: ${book.isbn}` : book.issn ? `ISSN: ${book.issn}` : book.doi ? `DOI` : ''}
              </span>
            </div>
          </div>

          {/* Action Area */}
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-semibold">Rating Pembaca:</span>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => onRateBook && onRateBook(book.id, star)}
                    title={`Beri nilai ${star} bintang`}
                    className="p-0.5 hover:scale-125 transition-transform"
                  >
                    <Star
                      className={`w-4 h-4 transition-colors ${
                        star <= (hoverRating || userRating || 0)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-200 hover:text-amber-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Tombol Aksi Sesuai Aturan Kepemilikan, Stok, & Akses Digital */}
            <div className="flex items-center gap-1.5">
              {isUimOwned && isPhysical ? (
                <button
                  type="button"
                  onClick={() => onBorrowBook && onBorrowBook(book.id)}
                  disabled={isBorrowed || !actions.canBorrow}
                  title={isBorrowed ? 'Sedang Anda pinjam' : actions.borrowReason || 'Pinjam buku fisik UIM'}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm ${
                    isBorrowed || !actions.canBorrow
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                      : 'bg-[#047857] hover:bg-[#064e3b] text-white hover:shadow-md active:scale-98 cursor-pointer'
                  }`}
                >
                  {isBorrowed ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Dipinjam</span>
                    </>
                  ) : actions.canBorrow ? (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Pinjam Buku</span>
                    </>
                  ) : (
                    <span>Stok Habis</span>
                  )}
                </button>
              ) : actions.showDownloadButton ? (
                <button
                  type="button"
                  onClick={handleDownloadClick}
                  className="flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 bg-[#047857] hover:bg-[#064e3b] text-white transition-all shadow-sm cursor-pointer"
                >
                  {actions.requiresLoginForDownload && !actions.canDownloadNow ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{actions.requiresLoginForDownload && !actions.canDownloadNow ? 'Login Download' : 'Download PDF'}</span>
                </button>
              ) : actions.showOnlineButton ? (
                <a
                  href={actions.onlineAccessUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 bg-teal-700 hover:bg-teal-800 text-white transition-all shadow-sm"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Akses Online</span>
                </a>
              ) : actions.showSourceButton ? (
                <a
                  href={actions.externalSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 bg-sky-700 hover:bg-sky-800 text-white transition-all shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Lihat Sumber</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={openDetailView}
                  className="flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Detail Koleksi</span>
                </button>
              )}

              {onToggleBookmark && (
                <button
                  type="button"
                  onClick={() => onToggleBookmark(book)}
                  title={isBookmarked ? 'Hapus dari daftar favorit' : 'Simpan ke koleksi favorit'}
                  className={`p-2 rounded-xl border transition-all ${
                    isBookmarked
                      ? 'bg-amber-50 border-amber-300 text-amber-600 shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-amber-500 hover:bg-amber-50'
                  }`}
                >
                  <BookMarked className={`w-4 h-4 ${isBookmarked ? 'fill-amber-500 text-amber-500' : ''}`} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* ================= MODAL DETAIL KOLEKSI ADAPTIF SESUAI JENIS ================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-100 flex flex-col md:flex-row max-h-[90vh]">
            {/* Modal Cover Left */}
            <div className="md:w-5/12 bg-slate-900 relative min-h-[220px] md:min-h-full flex items-center justify-center">
              {realCover ? (
                <>
                  <img
                    src={validCoverUrl}
                    alt={book.judul}
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent md:hidden" />
                </>
              ) : (
                <div className={`w-full h-full min-h-[220px] p-6 flex flex-col justify-between bg-gradient-to-br ${theme.gradient} text-white relative`}>
                  <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
                  <div className="absolute -right-8 -bottom-8 opacity-15 pointer-events-none">
                    <TypeIcon className="w-48 h-48 text-white" />
                  </div>

                  <div className="relative z-10">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold tracking-wider uppercase border ${theme.darkPillBg}`}>
                      <TypeIcon className="w-3.5 h-3.5" />
                      <span>{theme.label}</span>
                    </span>
                    <p className="text-[10px] text-slate-300 font-mono tracking-widest uppercase mt-2">
                      {institutionLabel}
                    </p>
                  </div>

                  <div className="relative z-10 my-4">
                    <div className="w-10 h-1 bg-amber-400 mb-3 rounded-full" />
                    <h4 className="font-serif font-bold text-white text-base leading-snug line-clamp-4">
                      {book.judul}
                    </h4>
                    <p className="text-xs text-emerald-200 font-medium mt-2">
                      {book.penulis || 'Anonim'}
                    </p>
                  </div>

                  <div className="relative z-10 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300 font-mono">
                    <span>Tahun: {book.tahun || book.tahun_terbit || '-'}</span>
                    <span className="truncate max-w-[120px]">{sourceLabel}</span>
                  </div>
                </div>
              )}

              <span className={`absolute top-4 left-4 px-2.5 py-1 text-white text-xs font-bold rounded-lg shadow ${theme.badgeBg}`}>
                {theme.label}
              </span>
            </div>

            {/* Modal Info Right */}
            <div className="p-6 md:w-7/12 flex flex-col justify-between overflow-y-auto">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${theme.pillBg}`}>
                        {theme.label}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        isUimOwned
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-sky-50 text-sky-800 border-sky-200'
                      }`}>
                        {isUimOwned ? 'Milik UIM' : 'Referensi Eksternal'}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 leading-snug mt-2">
                      {book.judul}
                    </h3>
                  </div>
                  <button
                    onClick={closeDetailModal}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="mt-2 space-y-1 text-xs">
                  <p className="text-slate-600">
                    Penulis: <span className="font-bold text-slate-800">{book.penulis}</span>
                  </p>
                  <p className="text-emerald-800 font-semibold flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Institusi Pemilik: {institutionLabel}</span>
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    Asal Sumber: <strong className="text-slate-700">{sourceLabel}</strong>
                  </p>
                </div>

                {/* Metadata Spesifik Sesuai Jenis Koleksi */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                  {karyaType === COLLECTION_TYPES.BUKU && (
                    <>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">ISBN</span>
                        <span className="font-mono font-semibold text-slate-700">{book.isbn || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Status & Stok UIM</span>
                        <span className={`font-semibold ${isUimOwned ? (availableCopies > 0 ? 'text-emerald-700' : 'text-rose-600') : 'text-sky-700'}`}>
                          {isUimOwned
                            ? isPhysical
                              ? `${availableCopies} dari ${totalCopies} Eksemplar Tersedia`
                              : 'Koleksi Digital UIM'
                            : 'Referensi Luar (Tidak Dipinjam)'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Lokasi / Penempatan</span>
                        <span className="font-semibold text-slate-700">{book.lokasi_rak || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Penerbit & Tahun</span>
                        <span className="font-semibold text-slate-700">
                          {book.penerbit || '-'} ({book.tahun || book.tahun_terbit || '-'})
                        </span>
                      </div>
                    </>
                  )}

                  {karyaType === COLLECTION_TYPES.JURNAL && (
                    <>
                      <div className="col-span-2">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Nama Jurnal</span>
                        <span className="font-semibold text-slate-800">{book.nama_jurnal || book.penerbit || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Volume / Nomor / Tahun</span>
                        <span className="font-semibold text-slate-700">
                          {[book.volume, book.nomor, book.tahun].filter(Boolean).join(' • ') || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">ISSN / DOI</span>
                        <span className="font-mono font-semibold text-slate-700 break-all">
                          {book.issn || book.doi || '-'}
                        </span>
                      </div>
                    </>
                  )}

                  {karyaType === COLLECTION_TYPES.ARTIKEL && (
                    <>
                      <div className="col-span-2">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Prosiding / Forum Seminar</span>
                        <span className="font-semibold text-slate-800">
                          {book.forum_seminar || book.nama_prosiding || book.nama_jurnal || book.penerbit || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Tahun & Halaman</span>
                        <span className="font-semibold text-slate-700">
                          {book.tahun || '-'} {book.halaman ? `• Hal. ${book.halaman}` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">DOI</span>
                        <span className="font-mono font-semibold text-slate-700 break-all">{book.doi || '-'}</span>
                      </div>
                    </>
                  )}

                  {karyaType === COLLECTION_TYPES.SKRIPSI && (
                    <>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Program Studi</span>
                        <span className="font-semibold text-slate-800">{book.prodi || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Jenjang & Tahun Lulus</span>
                        <span className="font-semibold text-slate-700">
                          {book.jenjang || 'S1'} ({book.tahun_lulus || book.tahun || '-'})
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Dosen Pembimbing</span>
                        <span className="font-semibold text-slate-700">
                          {[book.dosen_pembimbing1, book.dosen_pembimbing2].filter(Boolean).join('; ') || '-'}
                        </span>
                      </div>
                    </>
                  )}

                  {karyaType === COLLECTION_TYPES.PERLU_VERIFIKASI && (
                    <div className="col-span-2">
                      <span className="text-amber-700 block text-[10px] uppercase font-bold">Status Klasifikasi</span>
                      <span className="text-slate-700">
                        {book.classification_reason || 'Metadata belum mencukupi untuk memastikan jenis dokumen; menunggu kurasi pustakawan.'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Sinopsis / Abstrak */}
                <div className="mt-4">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    {karyaType === COLLECTION_TYPES.BUKU ? 'Sinopsis Buku' : 'Abstrak & Deskripsi'}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed max-h-36 overflow-y-auto pr-1">
                    {book.sinopsis || book.abstrak_id || 'Deskripsi / abstrak belum tersedia.'}
                  </p>
                </div>

                {/* Ketentuan Kepemilikan & Hak Akses */}
                <div className={`mt-3 p-2.5 rounded-xl text-[11px] border ${
                  isUimOwned
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                    : 'bg-sky-50/80 border-sky-200 text-sky-950'
                }`}>
                  <span className="font-bold block">
                    {isUimOwned ? 'Ketentuan Layanan Perpustakaan UIM:' : 'Informasi Referensi Eksternal:'}
                  </span>
                  <span className="text-slate-700">
                    {isUimOwned && isPhysical
                      ? 'Buku fisik milik UIM. Maks. 2 buku • Durasi 7 hari • Denda Rp 500,-/hari • Bawa KTA UIM.'
                      : isUimOwned
                      ? 'Koleksi digital milik UIM. Akses baca/unduh mengikuti izin hak akses naskah dan status keanggotaan UIM.'
                      : `Koleksi ini berasal dari ${institutionLabel} (${sourceLabel}) sebagai referensi dan tidak dapat dipinjam melalui sirkulasi UIM.`}
                  </span>
                </div>
              </div>

              {/* Modal Footer Controls */}
              <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                {actions.canBorrow && (
                  <button
                    type="button"
                    onClick={() => {
                      onBorrowBook && onBorrowBook(book.id);
                      setIsModalOpen(false);
                    }}
                    disabled={isBorrowed}
                    className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md ${
                      isBorrowed
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'bg-[#047857] hover:bg-[#064e3b] text-white cursor-pointer'
                    }`}
                  >
                    <BookmarkPlus className="w-4 h-4" />
                    <span>{isBorrowed ? 'Sedang Anda Pinjam' : 'Pinjam Buku Ini'}</span>
                  </button>
                )}

                {actions.showSourceButton && (
                  <a
                    href={actions.externalSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-4 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Lihat Sumber</span>
                  </a>
                )}

                {actions.showOnlineButton && (
                  <a
                    href={actions.onlineAccessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Akses Online</span>
                  </a>
                )}

                {actions.showDownloadButton && (
                  <button
                    type="button"
                    onClick={handleDownloadClick}
                    className="py-2.5 px-4 bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  >
                    {actions.requiresLoginForDownload && !actions.canDownloadNow ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{actions.requiresLoginForDownload && !actions.canDownloadNow ? 'Masuk untuk Download' : 'Download PDF'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={closeDetailModal}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
