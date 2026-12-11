import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FileText,
  Newspaper,
  GraduationCap,
  AlertTriangle,
  Building2,
  Bookmark,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Edit2,
  ExternalLink,
  Globe,
  Lock,
  LogIn,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  Check,
  Layers
} from 'lucide-react';
import {
  COLLECTION_TYPES,
  COLLECTION_TYPE_LABELS,
  classifyCollectionMetadata,
  getCollectionActionCapabilities,
  normalizeCollectionRecord,
  sanitizeCoverUrl
} from '../lib/collectionService';

const TYPE_STYLES = {
  [COLLECTION_TYPES.BUKU]: {
    label: COLLECTION_TYPE_LABELS[COLLECTION_TYPES.BUKU] || 'Buku Teks',
    icon: BookOpen,
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    gradient: 'from-[#064e3b] via-[#0f172a] to-[#022c22]'
  },
  [COLLECTION_TYPES.JURNAL]: {
    label: COLLECTION_TYPE_LABELS[COLLECTION_TYPES.JURNAL] || 'Jurnal Ilmiah',
    icon: Newspaper,
    pill: 'bg-purple-50 text-purple-800 border-purple-200',
    gradient: 'from-[#3b0764] via-[#0f172a] to-[#581c87]'
  },
  [COLLECTION_TYPES.ARTIKEL]: {
    label: COLLECTION_TYPE_LABELS[COLLECTION_TYPES.ARTIKEL] || 'Artikel & Prosiding',
    icon: FileText,
    pill: 'bg-sky-50 text-sky-800 border-sky-200',
    gradient: 'from-[#0c4a6e] via-[#0f172a] to-[#0369a1]'
  },
  [COLLECTION_TYPES.SKRIPSI]: {
    label: COLLECTION_TYPE_LABELS[COLLECTION_TYPES.SKRIPSI] || 'Repository Skripsi',
    icon: GraduationCap,
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    gradient: 'from-[#451a03] via-[#0f172a] to-[#78350f]'
  },
  [COLLECTION_TYPES.PERLU_VERIFIKASI]: {
    label: COLLECTION_TYPE_LABELS[COLLECTION_TYPES.PERLU_VERIFIKASI] || 'Perlu Verifikasi',
    icon: AlertTriangle,
    pill: 'bg-slate-100 text-slate-800 border-slate-300',
    gradient: 'from-[#334155] via-[#0f172a] to-[#1e293b]'
  }
};

function sanitizeSourceLabel(rawSource = '', isAdminMode = false) {
  const clean = String(rawSource || '').trim();
  if (!clean) return 'Katalog Perpustakaan UIM';
  if (isAdminMode) return clean;
  if (/trycloudflare\.com|localhost|127\.0\.0\.1|ngrok|loca\.lt/i.test(clean)) {
    return 'Sistem Otomasi Katalog UIM';
  }
  return clean.replace(/\s*\(https?:\/\/[^)]+\)/gi, '').trim() || 'Katalog Perpustakaan UIM';
}

export default function CollectionDetailPage({
  item,
  mode,
  currentUser = null,
  activeLoans = [],
  onBack,
  backLabel = 'Kembali ke Katalog',
  userRating = 0,
  onRateBook,
  isBorrowed = false,
  onBorrowBook,
  isBookmarked = false,
  onToggleBookmark,
  onOpenAuth,
  relatedItems = [],
  onSelectRelated,
  // Aksi khusus admin
  onEditItem,
  onDeleteItem,
  onApproveItem,
  onOpenPublicPreview
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);

  const normalized = normalizeCollectionRecord(item || {}, { activeLoans });
  const jenis =
    normalized.jenis_karya && TYPE_STYLES[normalized.jenis_karya]
      ? normalized.jenis_karya
      : classifyCollectionMetadata(normalized).jenis_karya;
  const theme = TYPE_STYLES[jenis] || TYPE_STYLES[COLLECTION_TYPES.BUKU];
  const TypeIcon = theme.icon;

  const resolvedMode = mode || (currentUser ? 'member' : 'guest');
  const isAdminMode = resolvedMode === 'admin';
  const isMemberMode = resolvedMode === 'member';
  const isGuestMode = resolvedMode === 'guest';

  const validCoverUrl = sanitizeCoverUrl(normalized.cover_url);
  useEffect(() => {
    setImgFailed(false);
  }, [validCoverUrl]);
  const showRealCover = Boolean(validCoverUrl) && !imgFailed;

  const actions = getCollectionActionCapabilities(normalized, {
    currentUser,
    activeLoans
  });

  const isUimOwned = Boolean(normalized.is_uim_owned);
  const isPhysical = Boolean(normalized.is_physical);
  const availableCopies = Number(normalized.available_copies ?? 0);
  const totalCopies = Number(normalized.total_eksemplar ?? normalized.salin ?? 0);
  const institutionLabel =
    normalized.owner_institution ||
    normalized.universitas ||
    (isUimOwned ? 'Universitas Islam Madura' : 'Institusi Mitra');
  const sourceDisplay = sanitizeSourceLabel(
    normalized.source_name || normalized.source,
    isAdminMode
  );

  const keywordsList = Array.isArray(normalized.keywords)
    ? normalized.keywords
    : String(normalized.kata_kunci || '')
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean);

  const handleDownloadClick = () => {
    if (actions.requiresLoginForDownload && !actions.canDownloadNow) {
      if (onOpenAuth) onOpenAuth('login');
      return;
    }
    if (actions.pdfUrl) {
      window.open(actions.pdfUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (!item) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 text-center">
        <p className="text-sm text-slate-500">Data koleksi tidak ditemukan.</p>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mt-4 px-4 py-2 bg-[#047857] text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            {backLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={isAdminMode ? 'space-y-5 max-w-6xl' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6'}>
      {/* Bar Navigasi Atas & Indikator Mode Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </button>
          )}
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <span>{isAdminMode ? 'Administrasi Bibliografi' : 'OPAC Perpustakaan UIM'}</span>
            <span>/</span>
            <span className="font-semibold text-slate-700">{theme.label}</span>
          </div>
        </div>

        {/* Badge Pembeda Konteks Login vs Beranda Luar */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isAdminMode ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Halaman Pengelola (Admin / Pustakawan Aktif)</span>
            </span>
          ) : isMemberMode ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
              <UserCheck className="w-3.5 h-3.5" />
              <span>
                Halaman Anggota Login: {currentUser?.nama || 'Anggota UIM'}
                {currentUser?.role ? ` (${currentUser.role})` : ''}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
              <Globe className="w-3.5 h-3.5" />
              <span>Halaman OPAC Publik (Sebelum Login)</span>
            </span>
          )}
        </div>
      </div>

      {/* Konten Utama Halaman Detail */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Kolom Kiri: Sampul & Ringkasan Status */}
          <div className="lg:col-span-4 xl:col-span-3 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 p-5 sm:p-6 flex flex-col gap-4">
            <div className="w-full max-w-[260px] mx-auto aspect-[3/4] rounded-xl overflow-hidden shadow-md border border-slate-200 bg-slate-900">
              {showRealCover ? (
                <img
                  src={validCoverUrl}
                  alt={normalized.judul}
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className={`w-full h-full p-5 flex flex-col justify-between bg-gradient-to-br ${theme.gradient} text-white relative`}>
                  <div className="relative z-10">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold uppercase tracking-wider">
                      <TypeIcon className="w-3 h-3" />
                      <span>{theme.label}</span>
                    </span>
                  </div>
                  <div className="relative z-10 my-auto">
                    <div className="w-8 h-0.5 bg-amber-400 mb-2 rounded-full" />
                    <h3 className="font-serif font-bold text-base leading-snug line-clamp-5">
                      {normalized.judul}
                    </h3>
                    <p className="text-xs text-emerald-200 mt-2 line-clamp-2">
                      {normalized.penulis || 'Anonim'}
                    </p>
                  </div>
                  <div className="relative z-10 pt-2 border-t border-white/15 flex items-center justify-between text-[11px] text-slate-300 font-mono">
                    <span>{normalized.tahun || normalized.tahun_terbit || '-'}</span>
                    <span>{isUimOwned ? 'UIM' : 'Referensi'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Ringkasan Ketersediaan */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Kepemilikan</span>
                <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  isUimOwned ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'
                }`}>
                  {isUimOwned ? 'Milik UIM' : 'Referensi Luar'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Ketersediaan</span>
                <span className={`font-bold text-[11px] ${
                  isUimOwned
                    ? isPhysical
                      ? availableCopies > 0
                        ? 'text-emerald-700'
                        : 'text-rose-600'
                      : 'text-teal-700'
                    : 'text-sky-700'
                }`}>
                  {isUimOwned
                    ? isPhysical
                      ? `${availableCopies}/${totalCopies} Tersedia`
                      : 'Koleksi Digital UIM'
                    : 'Akses Referensi'}
                </span>
              </div>
              {normalized.lokasi_rak && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">Lokasi Rak</span>
                  <span className="font-mono font-bold text-slate-800 truncate">{normalized.lokasi_rak}</span>
                </div>
              )}
              {(normalized.nomor_panggil || normalized.no_panggil) && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">No. Panggil</span>
                  <span className="font-mono font-bold text-slate-800 truncate">
                    {normalized.nomor_panggil || normalized.no_panggil}
                  </span>
                </div>
              )}
            </div>

            {/* Panel Aksi Halaman: Berbeda antara Admin, Anggota Login, dan Pengunjung Sebelum Login */}
            {isAdminMode ? (
              <div className="space-y-2">
                {onEditItem && (
                  <button
                    type="button"
                    onClick={() => onEditItem(normalized)}
                    className="w-full py-2.5 px-3 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Sunting Metadata Bibliografi</span>
                  </button>
                )}
                {onOpenPublicPreview && (
                  <button
                    type="button"
                    onClick={() => onOpenPublicPreview(normalized)}
                    className="w-full py-2.5 px-3 bg-[#047857] hover:bg-[#064e3b] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Tampilan Portal Publik</span>
                  </button>
                )}
                {normalized.status === 'pending' && onApproveItem && (
                  <button
                    type="button"
                    onClick={() => onApproveItem(normalized)}
                    className="w-full py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Setujui & Terbitkan</span>
                  </button>
                )}
                {onDeleteItem && (
                  <button
                    type="button"
                    onClick={() => onDeleteItem(normalized)}
                    className="w-full py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Koleksi</span>
                  </button>
                )}
              </div>
            ) : isMemberMode ? (
              <div className="space-y-2.5">
                {actions.canBorrow && (
                  <button
                    type="button"
                    onClick={() => onBorrowBook && onBorrowBook(normalized.id)}
                    disabled={isBorrowed}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all ${
                      isBorrowed
                        ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                        : 'bg-[#047857] hover:bg-[#064e3b] text-white cursor-pointer'
                    }`}
                  >
                    {isBorrowed ? <CheckCircle2 className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
                    <span>{isBorrowed ? 'Sedang Anda Pinjam' : 'Pinjam Buku Ini'}</span>
                  </button>
                )}

                {onToggleBookmark && (
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(normalized)}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                      isBookmarked
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-500 text-amber-500' : ''}`} />
                    <span>{isBookmarked ? 'Tersimpan di Favorit' : 'Simpan ke Favorit'}</span>
                  </button>
                )}

                {onRateBook && (
                  <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">Beri Rating</span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => onRateBook(normalized.id, star)}
                          title={`Beri nilai ${star} bintang`}
                          className="p-0.5 hover:scale-110 transition-transform cursor-pointer"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              star <= (hoverRating || userRating || 0)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-200 hover:text-amber-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {actions.showDownloadButton && (
                  <button
                    type="button"
                    onClick={handleDownloadClick}
                    className="w-full py-2.5 px-3 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download / Baca PDF</span>
                  </button>
                )}

                {actions.showOnlineButton && (
                  <a
                    href={actions.onlineAccessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-3 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Akses Online</span>
                  </a>
                )}

                {actions.showSourceButton && (
                  <a
                    href={actions.externalSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-3 bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Lihat Sumber Resmi</span>
                  </a>
                )}
              </div>
            ) : (
              /* MODE BERANDA LUAR SEBELUM LOGIN (TAMU OPAC) */
              <div className="space-y-2.5">
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Akses Terbatas (Sebelum Login)</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-900/90">
                    Masuk sebagai anggota UIM (NIM/NIDN) untuk meminjam buku, memberi rating, menyimpan ke favorit, atau mengunduh berkas PDF internal.
                  </p>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="w-full py-2 px-3 bg-[#047857] hover:bg-[#064e3b] text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Masuk / Daftar Anggota</span>
                    </button>
                  )}
                </div>

                {actions.showOnlineButton && (
                  <a
                    href={actions.onlineAccessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-3 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Akses Tautan Publik</span>
                  </a>
                )}

                {actions.showSourceButton && (
                  <a
                    href={actions.externalSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-3 bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Lihat Sumber Eksternal</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Kolom Kanan: Detail Lengkap Bibliografi & Abstrak */}
          <div className="lg:col-span-8 xl:col-span-9 p-5 sm:p-8 space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border ${theme.pill}`}>
                  <TypeIcon className="w-3.5 h-3.5" />
                  <span>{theme.label}</span>
                </span>
                <span className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                  isUimOwned ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-50 text-sky-800 border border-sky-200'
                }`}>
                  {isUimOwned ? 'Koleksi Resmi UIM' : 'Referensi Eksternal'}
                </span>
                {normalized.bahasa && (
                  <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                    {normalized.bahasa}
                  </span>
                )}
                {isAdminMode && (
                  <>
                    <span className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                      normalized.sembunyikan_opac === 'sembunyikan' || normalized.isHiddenInOpac
                        ? 'bg-slate-800 text-white'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}>
                      {normalized.sembunyikan_opac === 'sembunyikan' || normalized.isHiddenInOpac
                        ? 'Tersembunyi di OPAC'
                        : 'Tampil di OPAC'}
                    </span>
                    {(normalized.promosikan_beranda === 'promosikan' || normalized.isPromoted) && (
                      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-[#06b6d4] text-white">
                        Dipromosikan ke Beranda
                      </span>
                    )}
                  </>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
                {normalized.judul}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
                <div>
                  <span className="text-slate-400">Pengarang: </span>
                  <span className="font-bold text-slate-900">{normalized.penulis || 'Anonim'}</span>
                </div>
                <div className="inline-flex items-center gap-1.5 text-emerald-800 font-semibold">
                  <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{institutionLabel}</span>
                </div>
              </div>
            </div>

            {/* Tabel Metadata Katalog */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50 p-4 sm:p-5 rounded-xl border border-slate-200 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">ISBN / ISSN / DOI</span>
                <span className="font-mono font-semibold text-slate-800 break-all">
                  {normalized.isbn || normalized.issn || normalized.doi || normalized.isbn_issn || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Penerbit & Tempat Terbit</span>
                <span className="font-semibold text-slate-800">
                  {[normalized.penerbit || normalized.nama_jurnal || normalized.forum_seminar, normalized.tempat_terbit]
                    .filter(Boolean)
                    .join(' • ') || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Tahun & Edisi</span>
                <span className="font-semibold text-slate-800">
                  {[normalized.tahun || normalized.tahun_terbit, normalized.edisi].filter(Boolean).join(' • ') || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Subjek / Topik</span>
                <span className="font-semibold text-slate-800">{normalized.subjek || normalized.kategori || '-'}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Lokasi & Tipe Koleksi</span>
                <span className="font-semibold text-slate-800">
                  {[normalized.lokasi, normalized.tipe_koleksi].filter(Boolean).join(' • ') || '-'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Klasifikasi / Deskripsi Fisik</span>
                <span className="font-semibold text-slate-800">
                  {[normalized.klasifikasi, normalized.deskripsi_fisik || normalized.kolasi].filter(Boolean).join(' • ') || '-'}
                </span>
              </div>

              {jenis === COLLECTION_TYPES.SKRIPSI && (normalized.prodi || normalized.dosen_pembimbing1) && (
                <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Program Studi & Jenjang</span>
                    <span className="font-semibold text-slate-800">
                      {normalized.prodi || '-'} ({normalized.jenjang || 'S1'})
                    </span>
                  </div>
                  {(normalized.dosen_pembimbing1 || normalized.dosen_pembimbing2) && (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Dosen Pembimbing</span>
                      <span className="font-semibold text-slate-800">
                        {[normalized.dosen_pembimbing1, normalized.dosen_pembimbing2].filter(Boolean).join(' ; ')}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {isAdminMode && (
                <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Kode Eksemplar & Sumber</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {[normalized.kode_eksemplar || '-', normalized.sumber_perolehan || '-'].join(' • ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Asal Input / Integrasi</span>
                    <span className="font-mono text-slate-700 break-all">{sourceDisplay}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">ID Rekaman & Diperbarui</span>
                    <span className="font-mono text-slate-700 break-all">
                      {normalized.id || '-'} {normalized.updatedAt ? `• ${normalized.updatedAt}` : ''}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Abstrak / Sinopsis */}
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                {jenis === COLLECTION_TYPES.BUKU ? 'Sinopsis / Abstrak Koleksi' : 'Abstrak'}
              </h2>
              <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 sm:p-5 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {normalized.abstrak || normalized.sinopsis || normalized.abstrak_id || normalized.abstract || 'Abstrak atau sinopsis koleksi belum tersedia.'}
              </div>

              {normalized.abstrak_en && (
                <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 leading-relaxed italic whitespace-pre-line">
                  <span className="not-italic font-bold text-slate-700 block mb-1 text-[11px] uppercase">
                    Abstract (English)
                  </span>
                  {normalized.abstrak_en}
                </div>
              )}

              {keywordsList.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Kata Kunci:</span>
                  {keywordsList.map((kw, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Informasi Sirkulasi UIM */}
            <div className={`rounded-xl p-4 border text-xs ${
              isUimOwned
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-sky-50/70 border-sky-200 text-sky-900'
            }`}>
              <p className="font-bold mb-0.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Ketentuan Layanan Koleksi</span>
              </p>
              <p className="opacity-90 leading-relaxed">
                {isUimOwned
                  ? isPhysical
                    ? 'Koleksi fisik milik Perpustakaan Universitas Islam Madura. Maksimal peminjaman 2 buku, durasi 7 hari, denda keterlambatan Rp 500/hari. Tunjukkan KTA UIM di meja sirkulasi.'
                    : 'Koleksi digital milik UIM. Anggota terverifikasi dapat membaca atau mengunduh dokumen ini langsung setelah login.'
                  : 'Rekaman referensi eksternal (Open Access / Mitra). Tautan resmi menuju penerbit atau repositori asal tersedia pada panel tindakan.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Koleksi Terkait (Ditampilkan di Halaman Publik / Anggota) */}
      {!isAdminMode && relatedItems.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-sm font-extrabold text-slate-800">Koleksi Terkait Lainnya</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {relatedItems.slice(0, 4).map((rel) => {
              const relCover = sanitizeCoverUrl(rel.cover_url);
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectRelated && onSelectRelated(rel)}
                  className="text-left bg-white border border-slate-200 hover:border-[#047857] rounded-xl p-3 flex items-start gap-3 transition-all hover:shadow-sm cursor-pointer"
                >
                  <div className="w-12 h-16 rounded border border-slate-200 bg-slate-100 shrink-0 overflow-hidden flex items-center justify-center">
                    {relCover ? (
                      <img src={relCover} alt={rel.judul} className="w-full h-full object-cover" />
                    ) : (
                      <BookOpen className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">{rel.judul}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-1">{rel.penulis || 'Anonim'}</div>
                    <div className="text-[10px] font-mono text-emerald-700 mt-1">{rel.tahun || rel.tahun_terbit || '-'}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
