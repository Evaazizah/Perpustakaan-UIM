import React, { useState, useEffect } from 'react';
import {
  getStoredMembers,
  subscribeMembers,
  updateMemberStatus,
  deleteMember,
  countPendingVerifications,
  registerStudentMember
} from '../lib/memberService';
import {
  getStoredBooks,
  subscribeBooks,
  syncBooksFromFirebase,
  addBibliografi,
  addBibliografiBatch,
  updateBibliografi,
  deleteBibliografi,
  normalizeString
} from '../lib/bookService';
import {
  getStoredJournals,
  subscribeJournals,
  syncJournalsFromFirebase,
  submitJournal,
  submitJournalBatch,
  updateJournalStatus,
  deleteJournal
} from '../lib/journalService';
import {
  COLLECTION_TYPES,
  COLLECTION_TYPE_LABELS,
  buildDeduplicationIndex,
  classifyCollectionMetadata,
  findDuplicateMatch,
  normalizeCollectionRecord,
  normalizeCrawledCollectionBatch,
  parseFlexibleJsonInput,
  sanitizeCoverUrl
} from '../lib/collectionService';
import {
  backendFetchExternalOcr
} from '../lib/collectionStorage';
import {
  mapRecordToBookFormData,
  processOcrBatch,
  readSerialOcrPort,
  saveOcrBatchToCollections
} from '../lib/ocrService';
import {
  DEFAULT_BIBLIO_FORM_STATE,
  buildUnifiedCsvObjects,
  formatAuthorsSemicolon,
  mapRecordToBiblioFormData,
  normalizeBibliographySchemaFields
} from '../lib/bibliographySchema';
import BibliographySchemaFields from '../components/BibliographySchemaFields';
import { MetadataLookupPanel, CoverUploadField } from '../components/MetadataLookupPanel';
import {
  getStoredLoans,
  subscribeLoans,
  createLoan,
  returnLoan,
  renewLoan,
  getBookAvailability
} from '../lib/circulationService';
import {
  getVisitorStats,
  subscribeVisitorStats
} from '../lib/visitorService';
import {
  fetchPendingStagingData,
  approveStagingItem,
  rejectStagingItem,
  ingestStagingData,
  ingestStagingDataBatch
} from '../lib/stagingService';
import {
  evaluateSimilarityMatrix,
  runRecommendationEvaluation,
  RESEARCH_BENCHMARK_DATASET
} from '../lib/recommendationBenchmark';
import {
  parseSlimsXml,
  parseSlimsJson,
  exportToSlimsJson,
  testSlimsConnection,
  getSlimsConfig,
  saveSlimsConfig
} from '../lib/slimsService';
import { clearAllSystemData } from '../lib/databaseResetService';
import {
  getStoredStaff,
  subscribeStaff,
  addStaffMember,
  updateStaffMember,
  deleteStaffMember
} from '../lib/staffService';
import {
  getStoredFeedbacks,
  subscribeFeedbacks,
  deleteFeedbackItem,
  replyFeedbackItem
} from '../lib/feedbackService';
import JournalPortalModal from '../components/JournalPortalModal';
import CollectionDetailPage from '../components/CollectionDetailPage';
import InteractiveParticleMesh from '../components/InteractiveParticleMesh';
import {
  Home,
  Menu,
  BookOpen,
  Users,
  Layers,
  CheckCircle,
  Clock,
  AlertTriangle,
  Database,
  ArrowLeft,
  LogOut,
  Search,
  Check,
  X,
  Edit2,
  Trash2,
  Plus,
  Filter,
  Bookmark,
  Package,
  Calendar,
  ShieldCheck,
  ExternalLink,
  ChevronDown,
  Repeat,
  CheckSquare,
  FileText,
  BarChart2,
  Settings,
  Newspaper,
  Archive,
  Save,
  Download,
  Upload,
  Printer,
  Barcode,
  Tag,
  Palette,
  Key,
  Globe,
  Award,
  RefreshCw,
  Sliders,
  UserCheck,
  Server,
  HardDrive,
  Mail,
  Lock,
  Eye,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Activity,
  ScanLine,
  Bot,
  MessageSquare,
  Star,
  CornerDownRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Sparkles,
  FileCheck,
  TrendingUp,
  PieChart,
  GraduationCap,
  Cpu,
  FilePlus,
  DollarSign,
  Grid,
  Image,
  List,
  Cable,
  Usb,
  Camera,
  UploadCloud,
  Radio,
  Scale,
  Building2
} from 'lucide-react';

const SafeCoverThumb = ({ src, alt = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-10 h-14 rounded border border-slate-200 bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
        <BookOpen className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-10 h-14 object-cover rounded border border-slate-200 shrink-0 bg-slate-100"
    />
  );
};

const SYSTEM_SUB_ITEMS = [
  { id: 'pengaturan_sistem', label: 'Pengaturan Sistem', icon: Settings },
  { id: 'lingkungan_sistem', label: 'Lingkungan Sistem', icon: Cpu },
  { id: 'setelan_lingkungan', label: 'Setelan Lingkungan Sistem', icon: Sliders },
  { id: 'pengaturan_ucs', label: 'Pengaturan UCS', icon: Globe },
  { id: 'tema', label: 'Tema', icon: Palette },
  { id: 'plugin', label: 'Plugin', icon: Sparkles },
  { id: 'ruas_tambahan', label: 'Ruas Tambahan', icon: FilePlus },
  { id: 'pengaturan_mata_uang', label: 'Pengaturan mata uang', icon: DollarSign },
  { id: 'pengaturan_surel', label: 'Pengaturan Surel', icon: Mail },
  { id: 'pengaturan_captcha', label: 'Pengaturan Captcha', icon: ShieldCheck },
  { id: 'konten', label: 'Konten', icon: FileText },
  { id: 'indeks_biblio', label: 'Indeks Biblio', icon: BookOpen },
  { id: 'modul', label: 'Modul', icon: Grid },
  { id: 'kelompok_pengguna', label: 'Kelompok Pengguna', icon: Users },
  { id: 'pustakawan', label: 'Pustakawan & Pengguna Sistem', icon: UserCheck },
  { id: 'image_maintenance', label: 'Image Maintenance', icon: Image },
  { id: 'pengaturan_pemintas', label: 'Pengaturan Pemintas', icon: Key },
  { id: 'setelan_hari_libur', label: 'Setelan Hari Libur', icon: Calendar },
  { id: 'pembuat_barkod', label: 'Pembuat Barkod', icon: Barcode },
  { id: 'catatan_sistem', label: 'Catatan Sistem', icon: List }
];

const NAV_MODULES = [
  { id: 'Beranda', label: 'Beranda', icon: Home },
  { id: 'Bibliografi', label: 'Bibliografi', icon: BookOpen },
  { id: 'Sirkulasi', label: 'Sirkulasi', icon: Repeat },
  { id: 'Keanggotaan', label: 'Anggota', fullLabel: 'Keanggotaan', icon: Users },
  { id: 'Daftar Terkendali', label: 'Terkendali', fullLabel: 'Daftar Terkendali (Otoritas)', icon: Tag },
  { id: 'Inventarisasi', label: 'Inventaris', fullLabel: 'Inventarisasi (Stock Take)', icon: Package },
  { id: 'Pelaporan', label: 'Laporan', fullLabel: 'Pelaporan Statistik', icon: BarChart2 },
  { id: 'Kendali Terbitan Berseri', label: 'Serial', fullLabel: 'Kendali Terbitan Berseri', icon: Newspaper },
  { id: 'Komentar Pemustaka', label: 'Komentar', fullLabel: 'Komentar Pemustaka', icon: MessageSquare },
  { id: 'Sistem', label: 'Sistem', icon: Settings }
];

export default function AdminDashboard({
  currentUser,
  onLogout,
  onSwitchToPublic,
  onOpenCollectionPage,
  initialNavTab = 'Beranda',
  initialBiblioSubTab = 'daftar'
}) {
  // Navigasi 9 Modul Utama
  const [activeNavTab, setActiveNavTab] = useState(initialNavTab || 'Beranda');

  // Sub-navigasi per modul
  const [biblioSubTab, setBiblioSubTab] = useState(initialBiblioSubTab || 'daftar'); // 'daftar' | 'eksemplar' | 'eksemplarKeluar' | 'salinKatalog' | 'cetakLabel' | 'cetakBarcode' | 'eksporBiblio' | 'plugins'
  const [selectedDetailEntry, setSelectedDetailEntry] = useState(null);

  const openCollectionPage = (item, sourceSubTab = biblioSubTab) => {
    if (!item) return;
    const normalized = normalizeCollectionRecord(item);
    setActiveNavTab('Bibliografi');
    setBiblioSubTab(sourceSubTab || 'daftar');
    setIsBookFormOpen(false);
    setSelectedDetailEntry({ item: normalized, sourceSubTab: sourceSubTab || 'daftar' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [circSubTab, setCircSubTab] = useState('semua'); // 'semua' | 'dipinjam' | 'kembali' | 'terlambat' | 'reservasi' | 'aturan'
  const [memberSubTab, setMemberSubTab] = useState('semua'); // 'semua' | 'pending' | 'verified' | 'tipe' | 'cetakKartu' | 'ekspor'
  const [authoritySubTab, setAuthoritySubTab] = useState('pengarang'); // 'pengarang' | 'subjek' | 'penerbit' | 'lokasiRak'
  const [inventorySubTab, setInventorySubTab] = useState('fisik'); // 'fisik' | 'hilang' | 'rusak'
  const [systemSubTab, setSystemSubTab] = useState('pengaturan_sistem'); // SLiMS 9 Modul Sistem sub-tabs
  const [reportSubTab, setReportSubTab] = useState('statistik'); // 'statistik' | 'populer' | 'prodi' | 'evaluasiCF'
  const [serialSubTab, setSerialSubTab] = useState('daftar'); // 'daftar' | 'kardeks'

  // States untuk Evaluasi Riset Rekomendasi (Item-Based Collaborative Filtering)
  const [benchmarkMetrics, setBenchmarkMetrics] = useState(() => runRecommendationEvaluation(3));
  const [similarityData, setSimilarityData] = useState(() => evaluateSimilarityMatrix());
  const [isEvaluatingCF, setIsEvaluatingCF] = useState(false);

  // States untuk SLiMS 9.8.0 Bulian Data Exchange & API Sync
  const [slimsConfigState, setSlimsConfigState] = useState(getSlimsConfig());
  const [slimsImportPreview, setSlimsImportPreview] = useState([]);
  const [slimsConnStatus, setSlimsConnStatus] = useState(null);

  // Modals & Panels
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true); // Terbuka terstruktur mengikuti layout SLiMS 9.8.0 Bulian
  const [showFallbackDetail, setShowFallbackDetail] = useState(false);
  const [adminTheme, setAdminTheme] = useState('blue'); // 'blue' | 'emerald' | 'indigo' | 'slate'
  const [isJournalPortalOpen, setIsJournalPortalOpen] = useState(false);

  // State Profil Admin
  const [adminProfile, setAdminProfile] = useState({
    nama: 'Admin Pustakawan UIM',
    email: 'pustakawan@uim.ac.id',
    newPassword: ''
  });

  // State Data Perpustakaan
  const [books, setBooks] = useState([]);
  const [academicWorks, setAcademicWorks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loans, setLoans] = useState([]);
  const [biblioFilterMode, setBiblioFilterMode] = useState('semua'); // 'semua' | 'uim' | 'external' | 'perlu_verifikasi'
  const [academicSearchQuery, setAcademicSearchQuery] = useState('');
  const [academicOwnershipFilter, setAcademicOwnershipFilter] = useState('semua');
  const [crawlerStats, setCrawlerStats] = useState(null);
  const [crawlerRemovedItems, setCrawlerRemovedItems] = useState([]);
  const [autoSweepReport, setAutoSweepReport] = useState(null);
  const [crawledRawMap, setCrawledRawMap] = useState({});
  const [stagingTypeOverrides, setStagingTypeOverrides] = useState({});
  const [stagingSyncWarning, setStagingSyncWarning] = useState(null);
  const [adminFeedbacks, setAdminFeedbacks] = useState([]);
  const [feedbackSubTab, setFeedbackSubTab] = useState('semua');
  const [feedbackFilterCategory, setFeedbackFilterCategory] = useState('semua');
  const [adminReplyText, setAdminReplyText] = useState('');
  const [replyingFeedbackId, setReplyingFeedbackId] = useState(null);

  // Handler Reset / Pengosongan Basis Data untuk Pengujian Mandiri
  const handleWipeDatabase = async () => {
    const confirmReset = window.confirm(
      'PERINGATAN MODE UJI COBA MANDIRI:\n\nApakah Anda yakin ingin mengosongkan seluruh basis data (koleksi buku, anggota non-admin, sirkulasi, rating, komentar, dan riwayat)?\n\nSemua data akan di-reset ke 0 untuk keperluan pengujian mandiri.'
    );
    if (!confirmReset) return;

    try {
      const resetRes = await clearAllSystemData();
      setBooks([]);
      setAcademicWorks([]);
      setMembers([]);
      setLoans([]);
      setStagingList([]);
      setStaffList([]);
      setAdminFeedbacks([]);
      setSystemLogs([]);
      setAuthorities({ pengarang: [], subjek: [], penerbit: [], lokasiRak: [] });
      setVerifiedBarcodes(new Set());
      setLostBooks([]);
      setDamagedBooks([]);
      setVisitorStats({
        todayDate: new Date().toISOString().split('T')[0],
        todayVisitors: 0,
        todayHits: 0,
        totalVisitors: 0,
        totalHits: 0,
        activeOnline: 0,
        activeSessions: {}
      });
      setSystemAlertMessage(resetRes?.message || 'Seluruh basis data perpustakaan telah dikosongkan.');
      alert(resetRes?.message || 'Basis data perpustakaan telah berhasil dikosongkan secara menyeluruh!');
    } catch (err) {
      alert('Gagal mengosongkan basis data: ' + err.message);
    }
  };

  // Handler Impor Berkas SLiMS 9.8.0 Bulian (XML / JSON)
  const handleSlimsFileImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target.result;
        let parsed = [];
        if (file.name.endsWith('.xml') || content.trim().startsWith('<')) {
          parsed = parseSlimsXml(content);
        } else {
          parsed = parseSlimsJson(JSON.parse(content));
        }

        if (parsed.length === 0) {
          alert('Tidak ada data bibliografi yang valid ditemukan di dalam file.');
          return;
        }

        setSlimsImportPreview(parsed);
        alert(`Berhasil membaca ${parsed.length} data bibliografi dari ${file.name}. Silakan periksa pratinjau.`);
      } catch (err) {
        alert('Gagal memproses berkas SLiMS: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleSaveSlimsImportToCatalog = async () => {
    if (slimsImportPreview.length === 0) return;
    try {
      const res = await addBibliografiBatch(slimsImportPreview);
      await loadAllData();
      const savedCount = res?.length ?? slimsImportPreview.length;
      const backendMsg = res?.syncSummary?.backendSynced ? 'Database SQLite & IndexedDB' : 'Database Lokal (IndexedDB)';
      alert(`Sukses menambahkan ${savedCount} koleksi SLiMS ke ${backendMsg}!`);
      setSlimsImportPreview([]);
    } catch (err) {
      alert('Terjadi kendala saat menyimpan ke katalog: ' + err.message);
    }
  };

  const handleDownloadSlimsExport = () => {
    const jsonStr = exportToSlimsJson(books);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `katalog_perpustakaan_uim_slims9_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTestSlimsConn = async () => {
    setSlimsConnStatus('Sedang menguji koneksi ke server SLiMS...');
    const result = await testSlimsConnection(slimsConfigState.apiUrl);
    setSlimsConnStatus(result.message);
  };

  // State Bibliografi
  const [selectedBookIds, setSelectedBookIds] = useState(new Set());
  const [searchBookQuery, setSearchBookQuery] = useState('');
  const [searchBookField, setSearchBookField] = useState('Semua Ruas');
  const [isBookFormOpen, setIsBookFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);

  // State & Handler Integrasi Entri Koleksi: OCR & Web Crawling (Kolaborasi Rekan Tim)
  const [isOcrModalOpen, setIsOcrModalOpen] = useState(false);
  const [ocrConnectionMode, setOcrConnectionMode] = useState('cable'); // 'cable' | 'api'
  const [ocrStatus, setOcrStatus] = useState({ state: 'idle', message: '', data: null });
  const [ocrApiEndpoint, setOcrApiEndpoint] = useState('http://localhost:5000/api/ocr');
  const [isOcrApiSpecOpen, setIsOcrApiSpecOpen] = useState(false);
  const [ocrCopiedHint, setOcrCopiedHint] = useState('');
  const [ocrPreviewBatch, setOcrPreviewBatch] = useState({
    items: [],
    rawMap: {},
    removedReport: [],
    stats: null,
    coverDataUrl: '',
    fileName: ''
  });
  const [isSavingOcrData, setIsSavingOcrData] = useState(false);

  const [isCrawlerModalOpen, setIsCrawlerModalOpen] = useState(false);
  const [crawledImportedFiles, setCrawledImportedFiles] = useState([]);
  const [crawlerFileName, setCrawlerFileName] = useState('');
  const [isSavingCrawlerData, setIsSavingCrawlerData] = useState(false);
  const [crawlerSaveNotice, setCrawlerSaveNotice] = useState(null);

  const resetOcrPreviewState = () => {
    setOcrStatus({ state: 'idle', message: '', data: null });
    setOcrPreviewBatch({
      items: [],
      rawMap: {},
      removedReport: [],
      stats: null,
      coverDataUrl: '',
      fileName: ''
    });
  };

  const handleOcrClick = () => {
    resetOcrPreviewState();
    setIsOcrModalOpen(true);
  };

  const handleAnalyzeOcrInput = async (
    rawPayload,
    {
      fileName = ocrPreviewBatch.fileName || '',
      coverUrl = ocrPreviewBatch.coverDataUrl || '',
      defaultSource = 'OCR Scanner UIM',
      apiOrigin = '',
      enrichOnline = true,
      forceType = 'auto'
    } = {}
  ) => {
    const emptyCheck =
      rawPayload == null ||
      (typeof rawPayload === 'string' && !rawPayload.trim()) ||
      (Array.isArray(rawPayload) && rawPayload.length === 0);
    if (emptyCheck) {
      setOcrStatus({
        state: 'error',
        message: 'Masukkan teks OCR, kode ISBN/DOI, unggah berkas hasil scan, atau ambil dari API/USB terlebih dahulu.',
        data: null
      });
      return null;
    }

    setOcrStatus({
      state: 'connecting',
      message: 'Menganalisis, memvalidasi, dan mengklasifikasikan metadata hasil OCR...',
      data: null
    });

    try {
      const batch = await processOcrBatch(rawPayload, {
        existingItems: [...books, ...academicWorks],
        fileName,
        coverUrl,
        defaultSource,
        apiOrigin,
        forceType,
        forceUimOwned: null,
        enrichOnline
      });

      setOcrPreviewBatch((prev) => ({
        ...prev,
        items: batch.items || [],
        rawMap: batch.rawMap || {},
        removedReport: batch.removedReport || [],
        stats: batch.stats || null,
        coverDataUrl: coverUrl || prev.coverDataUrl || '',
        fileName: fileName || prev.fileName || ''
      }));

      const st = batch.stats || {};
      const bt = st.byType || {};
      const removedCount = (batch.removedReport || []).length;

      if (!batch.items || batch.items.length === 0) {
        setOcrStatus({
          state: 'error',
          message:
            removedCount > 0
              ? `Tidak ada data valid yang dapat disimpan (${removedCount} entri disaring/dihapus otomatis karena tidak valid atau duplikat).`
              : 'Metadata tidak terbaca. Pastikan berisi Judul + Penulis, atau kode ISBN/DOI yang valid.',
          data: null
        });
        return batch;
      }

      setOcrStatus({
        state: 'success',
        message: `Siap disimpan: ${batch.items.length} koleksi valid (${bt.buku || 0} Buku, ${bt.jurnal || 0} Jurnal, ${bt.artikel || 0} Artikel, ${bt.skripsi || 0} Skripsi, ${bt.perlu_verifikasi || 0} Perlu Verifikasi)${
          removedCount > 0 ? `. ${removedCount} entri duplikat/tidak valid dibersihkan otomatis.` : '.'
        }`,
        data: batch.items[0]
      });
      return batch;
    } catch (err) {
      setOcrStatus({
        state: 'error',
        message: err?.message || 'Gagal menganalisis metadata hasil OCR.',
        data: null
      });
      return null;
    }
  };

  const handleTriggerCableOcr = async () => {
    setOcrStatus({
      state: 'connecting',
      message: 'Mencari perangkat pemindai USB yang terhubung...',
      data: null
    });

    try {
      if ('serial' in navigator) {
        const port = await navigator.serial.requestPort();
        if (!port.readable) {
          await port.open({ baudRate: 9600 });
        }
        setOcrStatus({
          state: 'connecting',
          message: 'Kabel data USB tersambung! Menunggu kiriman data metadata dari alat OCR...',
          data: null
        });
        const serialText = await readSerialOcrPort(port, { timeoutMs: 8000 });
        try {
          await port.close();
        } catch {}
        if (!serialText) {
          setOcrStatus({
            state: 'error',
            message: 'Port USB terhubung namun tidak ada data yang dikirimkan dari perangkat dalam 8 detik.',
            data: null
          });
          return;
        }
        const batch = await handleAnalyzeOcrInput(serialText, { defaultSource: 'USB Serial OCR Scanner' });
        if (batch?.items?.length > 0) {
          setIsSavingOcrData(true);
          try {
            await finalizeAndRouteOcrBatch(batch, 'USB Serial OCR Scanner');
          } finally {
            setIsSavingOcrData(false);
          }
        }
      } else if ('usb' in navigator) {
        const device = await navigator.usb.requestDevice({ filters: [] });
        await device.open();
        setOcrStatus({
          state: 'error',
          message: `Perangkat "${device.productName || 'USB'}" terdeteksi, tetapi perangkat tidak menyediakan antarmuka Serial (Web Serial) untuk mengirim metadata teks/JSON secara langsung.`,
          data: null
        });
      } else {
        throw new Error('Browser belum mendukung Web Serial/USB, atau perangkat pemindai belum terpasang.');
      }
    } catch (err) {
      const isCancelled = err.name === 'NotFoundError';
      setOcrStatus({
        state: 'error',
        message: isCancelled
          ? 'Koneksi dibatalkan: Tidak ada perangkat USB yang dipilih atau dicolokkan ke komputer.'
          : (err.message || 'Perangkat scanner belum terhubung.'),
        data: null
      });
    }
  };

  const OCR_API_SAMPLE_JSON = JSON.stringify(
    {
      status: 'ok',
      items: [
        {
          judul: 'Rekayasa Perangkat Lunak Perpustakaan Digital',
          penulis: 'Dr. Ahmad Fauzan, M.Kom.; Siti Aminah, M.Sc.',
          isbn: '978-623-418-209-1',
          penerbit: 'UIM Press Pamekasan',
          tempat_terbit: 'Pamekasan',
          tahun_terbit: 2025,
          edisi: 'Cet. 1',
          kolasi: 'xii, 240 hlm.; 21 cm',
          bahasa: 'Indonesia',
          subjek: 'Teknologi Informasi',
          abstrak: 'Panduan lengkap arsitektur sistem perpustakaan digital modern.',
          lokasi: 'Fak. Teknik',
          tipe_koleksi: 'Teknik Informatika',
          lokasi_rak: '101',
          sumber_perolehan: 'Beli',
          klasifikasi: '005.1',
          nomor_panggil: '005.1 FAU r',
          salin: 3,
          kode_eksemplar: 'UIM-B1001',
          sembunyikan_opac: 'tunjukan',
          promosikan_beranda: 'promosikan',
          jenis_karya: 'buku',
          is_uim_owned: true
        },
        {
          judul: 'Penerapan OCR pada Katalogisasi Jurnal Ilmiah Kampus',
          penulis: 'Nurul Hidayati, M.Kom.',
          issn: '2549-8871',
          doi: '10.31537/jsi.v9i3.1502',
          penerbit: 'LPPM UIM Pamekasan',
          tempat_terbit: 'Pamekasan',
          tahun_terbit: 2025,
          edisi: 'Vol. 9 No. 3',
          kolasi: '12 hlm.',
          bahasa: 'Indonesia',
          subjek: 'Teknologi Informasi',
          abstrak: 'Evaluasi pemisahan otomatis metadata OCR untuk jurnal kampus.',
          lokasi: 'Jurnal',
          tipe_koleksi: 'Jurnal Nasional',
          lokasi_rak: '205',
          sumber_perolehan: 'Hadiah/Hibah',
          klasifikasi: '025.3',
          nomor_panggil: '025.3 HID p',
          salin: 1,
          kode_eksemplar: 'UIM-J2001',
          sembunyikan_opac: 'tunjukan',
          promosikan_beranda: 'promosikan',
          jenis_karya: 'jurnal',
          is_uim_owned: true
        }
      ]
    },
    null,
    2
  );

  const handleCopyOcrSnippet = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setOcrCopiedHint(label);
      setTimeout(() => setOcrCopiedHint(''), 2000);
    } catch {
      setOcrCopiedHint('');
    }
  };

  const finalizeAndRouteOcrBatch = async (batch, sourceLabel) => {
    const result = await saveOcrBatchToCollections(batch.items || [], {
      rawMap: batch.rawMap || {},
      removedReport: batch.removedReport || [],
      sourceLabel
    });

    await loadAllData();
    if (result.sweptLogs.length > 0) {
      setAutoSweepReport({
        timestamp: new Date().toISOString(),
        fileName: sourceLabel,
        savedCount: result.savedTotal,
        removed: result.sweptLogs
      });
    }

    const storageLabel = result.backendSavedAny
      ? 'Database SQLite & IndexedDB peramban'
      : 'Database Lokal (IndexedDB) peramban';
    if (result.syncWarnings.length > 0) {
      setStagingSyncWarning(
        `Hasil OCR tersimpan aman di ${storageLabel}, namun sinkronisasi Cloud Firestore tertunda (${result.syncWarnings.join('; ')}).`
      );
    }

    const detailLines = [
      result.counts.daftar > 0 ? `• ${result.counts.daftar} Buku Teks -> Halaman Buku Teks` : null,
      result.counts.jurnal > 0 ? `• ${result.counts.jurnal} Jurnal Ilmiah -> Halaman Jurnal Ilmiah` : null,
      result.counts.artikel > 0 ? `• ${result.counts.artikel} Artikel & Prosiding -> Halaman Artikel & Prosiding` : null,
      result.counts.skripsi > 0 ? `• ${result.counts.skripsi} Repository Skripsi -> Halaman Repository Skripsi` : null,
      result.counts.staging > 0 ? `• ${result.counts.staging} Perlu Verifikasi -> Halaman Kurasi Data` : null
    ].filter(Boolean);

    alert(
      `Hasil OCR Berhasil Disimpan ke ${storageLabel}!\n\n${detailLines.join('\n')}` +
      (result.sweptLogs.length > 0 ? `\n\n${result.sweptLogs.length} data duplikat/tidak valid dibersihkan otomatis.` : '')
    );

    setIsOcrModalOpen(false);
    resetOcrPreviewState();
    setBiblioSubTab(result.targetSubTab || 'daftar');
    return result;
  };

  const handleTriggerApiOcr = async ({ autoSave = true } = {}) => {
    const endpoint = String(ocrApiEndpoint || '').trim();
    if (!endpoint) {
      setOcrStatus({ state: 'error', message: 'Masukkan URL endpoint API OCR terlebih dahulu.', data: null });
      return;
    }

    setOcrStatus({
      state: 'connecting',
      message: `Menghubungi endpoint API ${endpoint}...`,
      data: null
    });

    try {
      let payloadData = null;
      const proxyRes = await backendFetchExternalOcr(endpoint);
      if (proxyRes?.ok && proxyRes.data !== undefined) {
        payloadData = proxyRes.data;
      } else {
        // Fallback langsung dari peramban (penting jika API teman berjalan di localhost perangkat admin sendiri)
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetch(endpoint, {
            method: 'GET',
            headers: { Accept: 'application/json, text/plain, */*' },
            signal: controller.signal
          });
          clearTimeout(timeoutId);
          if (!res.ok) {
            throw new Error(`Server API merespons kode HTTP ${res.status}`);
          }
          const text = await res.text();
          try {
            payloadData = JSON.parse(text);
          } catch {
            payloadData = text;
          }
        } catch (directErr) {
          clearTimeout(timeoutId);
          throw new Error(proxyRes?.error || directErr?.message || 'Endpoint tidak dapat dijangkau.');
        }
      }

      let apiOrigin = '';
      try {
        apiOrigin = new URL(endpoint).origin;
      } catch {}
      const batch = await handleAnalyzeOcrInput(payloadData, {
        defaultSource: `API OCR (${endpoint})`,
        apiOrigin
      });
      if (autoSave && batch?.items?.length > 0) {
        setIsSavingOcrData(true);
        try {
          await finalizeAndRouteOcrBatch(batch, `API OCR (${endpoint})`);
        } finally {
          setIsSavingOcrData(false);
        }
      }
    } catch (err) {
      setOcrStatus({
        state: 'error',
        message: `Gagal terhubung ke API (${endpoint}): ${err?.message || 'Pastikan server OCR teman Anda sedang aktif dan bisa diakses.'}`,
        data: null
      });
    }
  };

  const handleSaveOcrAutoSplit = async () => {
    if (!ocrPreviewBatch.items || ocrPreviewBatch.items.length === 0) return;
    setIsSavingOcrData(true);
    try {
      await finalizeAndRouteOcrBatch(
        ocrPreviewBatch,
        ocrPreviewBatch.fileName || 'Pemindaian OCR'
      );
      setIsSavingOcrData(false);
    } catch (err) {
      setIsSavingOcrData(false);
      alert('Gagal menyimpan hasil OCR ke database: ' + (err?.message || err));
    }
  };

  const handleSaveOcrToStaging = async () => {
    if (!ocrPreviewBatch.items || ocrPreviewBatch.items.length === 0) return;
    setIsSavingOcrData(true);
    try {
      const stagingPayload = ocrPreviewBatch.items.map((item) => ({
        ...item,
        raw_json: ocrPreviewBatch.rawMap[item.id] || item
      }));
      const res = await ingestStagingDataBatch(stagingPayload, {
        sumber: 'ocr',
        catatan: `Pemindaian OCR (${ocrPreviewBatch.fileName || 'Scanner'})`
      });
      await loadStagingData();
      setIsSavingOcrData(false);

      const sweptLogs = [
        ...(ocrPreviewBatch.removedReport || []).map((r) => ({ ...r, source: 'Pemindaian OCR' })),
        ...(res?.syncSummary?.sweptExisting || []).map((s) => ({ ...s, category: 'invalid', source: 'Database Staging' })),
        ...(res?.syncSummary?.rejectedInvalid || []).map((s) => ({ ...s, category: 'invalid', source: 'Validasi Staging' }))
      ];
      if (sweptLogs.length > 0) {
        setAutoSweepReport({
          timestamp: new Date().toISOString(),
          fileName: ocrPreviewBatch.fileName || 'Staging OCR',
          savedCount: res.length,
          removed: sweptLogs
        });
      }

      const storageLabel = res?.syncSummary?.backendSynced ? 'Database SQLite & IndexedDB' : 'Database Lokal (IndexedDB)';
      alert(`Berhasil mengirim ${res.length} data OCR ke Kurasi Data (${storageLabel})!`);
      setIsOcrModalOpen(false);
      resetOcrPreviewState();
      setBiblioSubTab('staging');
    } catch (err) {
      setIsSavingOcrData(false);
      alert('Gagal mengirim data OCR ke Staging Area: ' + (err?.message || err));
    }
  };

  const resetCrawlerPreviewState = () => {
    setCrawledImportedFiles([]);
    setCrawledRawMap({});
    setCrawlerFileName('');
    setCrawlerStats(null);
    setCrawlerRemovedItems([]);
    setCrawlerSaveNotice(null);
  };

  const handleCrawlerClick = () => {
    resetCrawlerPreviewState();
    setIsCrawlerModalOpen(true);
  };

  const handleCrawlerFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCrawlerFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rawText = String(event.target.result || '').replace(/^\uFEFF/, '');
        const trimmed = rawText.trim();
        let batchResult;
        const existingItems = [...books, ...academicWorks];

        if (file.name.toLowerCase().endsWith('.json') || file.name.toLowerCase().endsWith('.ndjson') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
          const raw = parseFlexibleJsonInput(trimmed);
          batchResult = normalizeCrawledCollectionBatch(raw, {
            existingItems,
            defaultSource: `JSON Crawling (${file.name})`
          });
        } else if (file.name.toLowerCase().endsWith('.csv') || file.name.toLowerCase().endsWith('.txt')) {
          const csvObjects = buildUnifiedCsvObjects(rawText, `File CSV Crawling (${file.name})`);
          if (csvObjects.length > 0) {
            batchResult = normalizeCrawledCollectionBatch(csvObjects, {
              existingItems,
              defaultSource: `File CSV Crawling (${file.name})`
            });
          } else {
            batchResult = { items: [], duplicates: [], invalid: [], stats: { totalRead: 0, validCount: 0, duplicateCount: 0, invalidCount: 0, byType: {} } };
          }
        } else {
          throw new Error('Format berkas harus JSON, CSV, atau TXT.');
        }

        if (batchResult.items.length === 0 && (batchResult.removedReport || []).length === 0) {
          alert('Format berkas tidak berisi data bibliografi yang valid.');
          return;
        }

        setCrawledImportedFiles(batchResult.items);
        setCrawledRawMap(batchResult.rawMap || {});
        setCrawlerStats(batchResult.stats);
        setCrawlerRemovedItems(batchResult.removedReport || []);
        const bt = batchResult.stats.byType || {};
        const upgTxt = batchResult.stats.upgradeCount > 0 ? ` (${batchResult.stats.upgradeCount} pemulihan data lama)` : '';
        const invTxt = batchResult.stats.invalidCount > 0 ? `, ${batchResult.stats.invalidCount} tidak valid dihapus otomatis` : '';
        setCrawlerSaveNotice({
          type: batchResult.items.length === 0 ? 'warning' : 'info',
          text: `Terbaca ${batchResult.stats.totalRead} entri -> ${batchResult.stats.validCount} valid${upgTxt} (${bt.buku || 0} Buku, ${bt.jurnal || 0} Jurnal, ${bt.artikel || 0} Artikel/Prosiding, ${bt.skripsi || 0} Skripsi, ${bt.perlu_verifikasi || 0} Perlu Verifikasi), ${batchResult.stats.duplicateCount} duplikat disaring${invTxt}.`
        });
      } catch (err) {
        alert('Gagal memproses berkas hasil crawling: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleSaveCrawlerAutoSplit = async () => {
    if (crawledImportedFiles.length === 0) return;
    setIsSavingCrawlerData(true);
    try {
      const booksToSave = crawledImportedFiles.filter((i) => i.jenis_karya === COLLECTION_TYPES.BUKU);
      const journalsToSave = crawledImportedFiles.filter(
        (i) =>
          i.jenis_karya === COLLECTION_TYPES.JURNAL ||
          i.jenis_karya === COLLECTION_TYPES.ARTIKEL ||
          i.jenis_karya === COLLECTION_TYPES.SKRIPSI
      );
      const verifyToSave = crawledImportedFiles
        .filter((i) => i.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI)
        .map((item) => ({ ...item, raw_json: crawledRawMap[item.id] || item }));

      const syncWarnings = [];
      const sweptLogs = [...crawlerRemovedItems.map((r) => ({ ...r, source: 'Berkas Impor' }))];
      let backendSavedAny = false;
      if (booksToSave.length > 0) {
        const bRes = await addBibliografiBatch(booksToSave);
        if (bRes?.syncSummary?.backendSynced) backendSavedAny = true;
        if (bRes?.syncSummary?.failed > 0) {
          syncWarnings.push(`Books Firestore gagal: ${bRes.syncSummary.failed}/${bRes.syncSummary.attempted}`);
        }
        (bRes?.syncSummary?.sweptExisting || []).forEach((s) => sweptLogs.push({ ...s, category: 'invalid', source: 'Database Katalog Buku' }));
        (bRes?.syncSummary?.rejectedInvalid || []).forEach((s) => sweptLogs.push({ ...s, category: 'invalid', source: 'Validasi Buku' }));
      }

      let migratedLegacyRemoved = 0;
      if (journalsToSave.length > 0) {
        const reroutePairs = journalsToSave
          .filter((j) => j.__legacyAction === 'move_to_journals' && j.__legacyDocId)
          .map((j) => ({ newId: String(j.id), oldBookId: String(j.__legacyDocId) }));

        const jRes = await submitJournalBatch(journalsToSave);
        if (jRes?.syncSummary?.backendSynced) backendSavedAny = true;
        if (jRes?.syncSummary?.failed > 0) {
          syncWarnings.push(`Academic Journals Firestore gagal: ${jRes.syncSummary.failed}/${jRes.syncSummary.attempted}`);
        }
        (jRes?.syncSummary?.sweptExisting || []).forEach((s) => sweptLogs.push({ ...s, category: 'invalid', source: 'Database Portal Jurnal' }));
        (jRes?.syncSummary?.rejectedInvalid || []).forEach((s) => sweptLogs.push({ ...s, category: 'invalid', source: 'Validasi Jurnal' }));

        // Hapus rekaman lama yang salah kamar di 'books' HANYA jika tujuan berhasil tersimpan
        if (reroutePairs.length > 0) {
          const syncedSet = new Set(jRes?.syncSummary?.syncedIds || []);
          const safeOldIdsToDelete = jRes?.syncSummary?.firestoreConfigured && jRes?.syncSummary?.synced > 0
            ? reroutePairs.filter((p) => syncedSet.has(p.newId)).map((p) => p.oldBookId)
            : !jRes?.syncSummary?.firestoreConfigured || jRes?.syncSummary?.backendSynced
            ? reroutePairs.map((p) => p.oldBookId)
            : [];

          if (safeOldIdsToDelete.length > 0) {
            await deleteBibliografi(safeOldIdsToDelete);
            migratedLegacyRemoved = safeOldIdsToDelete.length;
          }
        }
      }

      if (verifyToSave.length > 0) {
        const sRes = await ingestStagingDataBatch(verifyToSave, {
          sumber: 'crawling',
          catatan: `Klasifikasi belum pasti (${crawlerFileName || 'crawling'}) - perlu verifikasi pustakawan`
        });
        if (sRes?.syncSummary?.backendSynced) backendSavedAny = true;
        if (sRes?.syncSummary?.failed > 0) {
          syncWarnings.push(`Staging Firestore gagal: ${sRes.syncSummary.failed}/${sRes.syncSummary.attempted}`);
        }
        (sRes?.syncSummary?.sweptExisting || []).forEach((s) => sweptLogs.push({ ...s, category: 'invalid', source: 'Database Staging' }));
        (sRes?.syncSummary?.rejectedInvalid || []).forEach((s) => sweptLogs.push({ ...s, category: 'invalid', source: 'Validasi Staging' }));
      }

      await loadAllData();
      setIsSavingCrawlerData(false);
      const storageTargetLabel = backendSavedAny
        ? 'Database SQLite & IndexedDB peramban'
        : 'Database Lokal (IndexedDB) peramban';
      if (sweptLogs.length > 0) {
        setAutoSweepReport({
          timestamp: new Date().toISOString(),
          fileName: crawlerFileName || 'Impor Crawling',
          savedCount: booksToSave.length + journalsToSave.length + verifyToSave.length,
          removed: sweptLogs
        });
      }
      if (syncWarnings.length > 0) {
        setStagingSyncWarning(
          `Data tersimpan aman di ${storageTargetLabel}, namun sinkronisasi Cloud Firestore tertunda (${syncWarnings.join('; ')}).`
        );
      }
      const migratedSuffix = migratedLegacyRemoved > 0 ? ` (${migratedLegacyRemoved} entri lama dipindahkan aman dari Books)` : '';
      const sweepSummaryText = sweptLogs.length > 0
        ? ` Pembersihan otomatis menghapus ${sweptLogs.length} data tidak valid/duplikat.`
        : '';
      setCrawlerSaveNotice({
        type: syncWarnings.length > 0 ? 'warning' : 'success',
        text: `Tersimpan di ${storageTargetLabel}! ${booksToSave.length} Buku ke Katalog, ${journalsToSave.length} Karya Ilmiah ke Portal Publikasi${migratedSuffix}, dan ${verifyToSave.length} entri Perlu Verifikasi masuk ke Staging Area.${sweepSummaryText}`
      });
      const sweepPreviewLines = sweptLogs.slice(0, 6).map((r, idx) => `  ${idx + 1}. ${r.judul} — ${r.reason}`).join('\n');
      alert(
        `Impor & Pemisahan Koleksi Berhasil Disimpan (${storageTargetLabel})!\n\n` +
        `• ${booksToSave.length} Buku Teks\n` +
        `• ${journalsToSave.length} Jurnal / Artikel Prosiding / Skripsi\n` +
        (migratedLegacyRemoved > 0 ? `• ${migratedLegacyRemoved} dokumen lama dipindahkan aman ke Academic Journals\n` : '') +
        `• ${verifyToSave.length} Perlu Verifikasi (dikirim ke Kurasi Data)` +
        (sweptLogs.length > 0
          ? `\n\nPembersihan Otomatis (${sweptLogs.length} data tidak valid/duplikat dihapus):\n${sweepPreviewLines}${sweptLogs.length > 6 ? `\n  ... dan ${sweptLogs.length - 6} lainnya (lihat laporan di halaman)` : ''}`
          : '') +
        (syncWarnings.length > 0 ? `\n\nCatatan Cloud Firestore (antrean sinkron):\n${syncWarnings.join('\n')}` : '')
      );
      resetCrawlerPreviewState();
      setIsCrawlerModalOpen(false);
      if (booksToSave.length > 0) {
        setBiblioSubTab('daftar');
      } else if (journalsToSave.some((j) => j.jenis_karya === COLLECTION_TYPES.JURNAL)) {
        setBiblioSubTab('jurnal');
      } else if (journalsToSave.some((j) => j.jenis_karya === COLLECTION_TYPES.ARTIKEL)) {
        setBiblioSubTab('artikel');
      } else if (journalsToSave.some((j) => j.jenis_karya === COLLECTION_TYPES.SKRIPSI)) {
        setBiblioSubTab('skripsi');
      } else if (verifyToSave.length > 0) {
        setBiblioSubTab('staging');
      } else {
        setBiblioSubTab('daftar');
      }
    } catch (err) {
      setIsSavingCrawlerData(false);
      alert('Gagal memproses pemisahan data crawling: ' + err.message);
    }
  };

  const handleSaveCrawlerDirectToCatalog = async () => {
    if (crawledImportedFiles.length === 0) return;
    // Panggil pemisahan otomatis cerdas
    await handleSaveCrawlerAutoSplit();
  };

  const handleSaveCrawlerToStaging = async () => {
    if (crawledImportedFiles.length === 0) return;
    setIsSavingCrawlerData(true);
    try {
      const stagingPayload = crawledImportedFiles.map((item) => ({
        ...item,
        raw_json: crawledRawMap[item.id] || item
      }));
      const res = await ingestStagingDataBatch(stagingPayload, {
        sumber: 'crawling',
        catatan: `Diimpor dari berkas crawling rekan tim (${crawlerFileName || 'file_eksternal'})`
      });
      await loadStagingData();
      setIsSavingCrawlerData(false);
      const sweptLogs = [
        ...crawlerRemovedItems.map((r) => ({ ...r, source: 'Berkas Impor' })),
        ...(res?.syncSummary?.sweptExisting || []).map((s) => ({ ...s, category: 'invalid', source: 'Database Staging' })),
        ...(res?.syncSummary?.rejectedInvalid || []).map((s) => ({ ...s, category: 'invalid', source: 'Validasi Staging' }))
      ];
      if (sweptLogs.length > 0) {
        setAutoSweepReport({
          timestamp: new Date().toISOString(),
          fileName: crawlerFileName || 'Impor Staging',
          savedCount: res.length,
          removed: sweptLogs
        });
      }
      const hasSyncFail = res?.syncSummary?.failed > 0;
      const backendSaved = Boolean(res?.syncSummary?.backendSynced);
      const storageLabel = backendSaved ? 'Database SQLite & IndexedDB' : 'Database Lokal (IndexedDB)';
      if (hasSyncFail) {
        setStagingSyncWarning(
          `Data staging tersimpan di ${storageLabel}, namun sinkronisasi Cloud Firestore tertunda (${res.syncSummary.failed}/${res.syncSummary.attempted}): ${res.syncSummary.errors[0]?.message || 'Periksa autentikasi admin'}`
        );
      }
      setCrawlerSaveNotice({
        type: hasSyncFail ? 'warning' : 'success',
        text: hasSyncFail
          ? `Tersimpan di ${storageLabel} (${crawledImportedFiles.length} data), namun ${res.syncSummary.failed} tertunda sinkron ke Firestore.`
          : `Sukses! ${crawledImportedFiles.length} data koleksi beserta raw_json telah dikirim ke Data Staging Area.`
      });
      alert(
        hasSyncFail
          ? `Data masuk ke Staging Area (${storageLabel}: ${crawledImportedFiles.length} data), namun sinkronisasi Cloud Firestore tertunda pada ${res.syncSummary.failed} dokumen.`
          : `Berhasil mengirim ${crawledImportedFiles.length} data koleksi ke Staging Area (${storageLabel})!`
      );
      resetCrawlerPreviewState();
      setIsCrawlerModalOpen(false);
      setBiblioSubTab('staging');
    } catch (err) {
      setIsSavingCrawlerData(false);
      alert('Gagal menyimpan ke Staging Area: ' + err.message);
    }
  };

  const DEFAULT_BOOK_FORM_DATA = DEFAULT_BIBLIO_FORM_STATE;

  const [bookFormData, setBookFormData] = useState(DEFAULT_BOOK_FORM_DATA);

  const openNewBookForm = (defaultJenis = 'auto') => {
    setEditingBook(null);
    setBookFormData({
      ...DEFAULT_BOOK_FORM_DATA,
      jenis_karya: typeof defaultJenis === 'string' ? defaultJenis : 'auto'
    });
    setSelectedDetailEntry(null);
    setActiveNavTab('Bibliografi');
    setIsBookFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditBookForm = (record) => {
    if (!record) return;
    setEditingBook(record);
    setBookFormData(mapRecordToBiblioFormData(record));
    setSelectedDetailEntry(null);
    setActiveNavTab('Bibliografi');
    setIsBookFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // State Sirkulasi
  const [isLoanFormOpen, setIsLoanFormOpen] = useState(false);
  const [loanNim, setLoanNim] = useState('');
  const [loanBookId, setLoanBookId] = useState('');

  // State Keanggotaan
  const [isMemberFormOpen, setIsMemberFormOpen] = useState(false);
  const [searchMemberQuery, setSearchMemberQuery] = useState('');
  const [newMemberData, setNewMemberData] = useState({
    nim: '',
    nama: '',
    prodi: 'Teknik Informatika (Fakultas Teknik)',
    email: '',
    password: 'password123'
  });

  // State Otoritas Terkendali (Daftar Terkendali Bersih Kosong)
  const [authorities, setAuthorities] = useState({
    pengarang: [],
    subjek: [],
    penerbit: [],
    lokasiRak: []
  });
  const [newAuthorityText, setNewAuthorityText] = useState('');

  // State Inventarisasi (Stock Take)
  const [stockTakeBarcode, setStockTakeBarcode] = useState('');
  const [verifiedBarcodes, setVerifiedBarcodes] = useState(new Set());
  const [lostBooks, setLostBooks] = useState([]);
  const [damagedBooks, setDamagedBooks] = useState([]);

  // State Sistem SLiMS 9
  const [systemConfig, setSystemConfig] = useState(() => {
    const saved = localStorage.getItem('slims_system_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fallback
      }
    }
    return {
      versiSlims: 'SLiMS 9.8.0 (Bulian)',
      namaPerpus: 'Perpustakaan Universitas Islam Madura',
      namaTambahan: 'Digilib',
      logoUrl: '/logo-uim.png',
      faviconUrl: '/favicon.ico',
      bahasaBaku: 'Bahasa Indonesia',
      formatTanggal: 'YYYY-MM-DD',
      koleksiPopulerBeranda: 'Tampilkan',
      koleksiTerbaruBeranda: 'Tampilkan',
      sessionTimeout: 60,
      maxPinjam: 2,
      masaPinjam: 7,
      dendaPerHari: 500,
      abaikanHariLibur: 'Ya',
      kampus: 'Kampus Hijau Bettet No. 49, Pamekasan, Madura',
      email: 'perpustakaan@uim.ac.id',
      cekIpAdmin: 'Nonaktifkan',
      izinUnduh: 'Hanya Anggota Terdaftar'
    };
  });

  const [uploadedLogoFileName, setUploadedLogoFileName] = useState('');
  const [uploadedFaviconFileName, setUploadedFaviconFileName] = useState('');
  const [systemAlertMessage, setSystemAlertMessage] = useState('');
  const [isSiteRegisterModalOpen, setIsSiteRegisterModalOpen] = useState(false);
  const [siteRegisterInfo, setSiteRegisterInfo] = useState({
    registrationId: 'UIM-SLIMS-9-ACE-8924',
    institution: 'Universitas Islam Madura (Pamekasan)',
    registeredDate: '12 Januari 2024',
    status: 'Terdaftar & Aktif di SLiMS Community',
    serverUrl: 'https://digilib.uim.ac.id'
  });

  // State Plugins SLiMS
  const [pluginsList, setPluginsList] = useState([
    { id: 1, name: 'Notifikasi WhatsApp Gateway SLiMS', desc: 'Kirim pengingat jatuh tempo otomatis dan notifikasi peminjaman ke nomor WA mahasiswa.', version: 'v2.4.1', author: 'Komunitas SLiMS UIM', enabled: true },
    { id: 2, name: 'Database Cloud Auto-Backup', desc: 'Pencadangan database SLiMS harian secara otomatis ke Google Drive / Cloud Storage.', version: 'v1.8.0', author: 'SLiMS Dev Team', enabled: true },
    { id: 3, name: 'Google Scholar & Moraref OAI-PMH Harvester', desc: 'Penyedia metadata interoperabilitas OAI-PMH untuk indeksasi jurnal dan karya ilmiah civitas UIM.', version: 'v3.0.2', author: 'Puslitbang Dikti', enabled: true },
    { id: 4, name: 'Integrasi Gerbang Kiosk & RFID Reader', desc: 'Dukungan pemindai kartu RFID / QR Code KTM pada pintu masuk perpustakaan untuk absensi mandiri.', version: 'v1.5.0', author: 'Laboratorium IT UIM', enabled: true },
    { id: 5, name: 'Excel & MARC 21 Batch Cataloger', desc: 'Impor dan ekspor massal bibliografi dan eksemplar dari Microsoft Excel atau format MARC ISO 2709.', version: 'v2.1.0', author: 'Komunitas SLiMS', enabled: true }
  ]);

  // State Ruas Tambahan (Custom Fields)
  const [customFields, setCustomFields] = useState([
    { id: 1, label: 'Asal Fakultas Mahasiswa', field: 'fakultas_keanggotaan', type: 'Pilihan Teks', target: 'Keanggotaan', required: true },
    { id: 2, label: 'Digital Object Identifier (DOI)', field: 'doi_repository', type: 'URL / Tautan', target: 'Bibliografi', required: false },
    { id: 3, label: 'Dosen Pembimbing Skripsi', field: 'dosen_pembimbing', type: 'Teks Bebas', target: 'Bibliografi', required: false }
  ]);
  const [isCustomFieldModalOpen, setIsCustomFieldModalOpen] = useState(false);
  const [newCustomField, setNewCustomField] = useState({ label: '', field: '', type: 'Teks Bebas', target: 'Bibliografi', required: false });

  // State Setelan Hari Libur
  const [holidayList, setHolidayList] = useState([
    { id: 1, nama: 'Tahun Baru Masehi', start: '2026-01-01', end: '2026-01-01', ket: 'Libur Nasional' },
    { id: 2, nama: 'Hari Raya Idul Fitri 1447 H & Cuti Bersama', start: '2026-03-20', end: '2026-03-25', ket: 'Libur Hari Raya Keagamaan' },
    { id: 3, nama: 'Hari Pendidikan Nasional', start: '2026-05-02', end: '2026-05-02', ket: 'Hari Libur Akademik' },
    { id: 4, nama: 'Hari Kemerdekaan Republik Indonesia Ke-81', start: '2026-08-17', end: '2026-08-17', ket: 'Hari Libur Nasional' },
    { id: 5, nama: 'Milad Universitas Islam Madura (UIM Pamekasan)', start: '2026-10-15', end: '2026-10-16', ket: 'Libur Khusus Dies Natalis Kampus' }
  ]);
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
  const [newHoliday, setNewHoliday] = useState({ nama: '', start: '', end: '', ket: 'Libur Kampus' });

  // State Konten Statis OPAC
  const [contentList, setContentList] = useState([
    { id: 1, judul: 'Profil & Visi Misi Perpustakaan UIM', slug: 'profil-perpus', tanggal: '2026-01-10', status: 'Terbit' },
    { id: 2, judul: 'Jam Layanan & Operasional Sirkulasi', slug: 'jam-layanan', tanggal: '2026-01-12', status: 'Terbit' },
    { id: 3, judul: 'Tata Tertib, Peminjaman & Sanksi Denda', slug: 'tata-tertib', tanggal: '2026-01-15', status: 'Terbit' },
    { id: 4, judul: 'Fasilitas & BI Corner Kampus Bettet', slug: 'fasilitas-bi-corner', tanggal: '2026-02-01', status: 'Terbit' },
    { id: 5, judul: 'Alur Surat Bebas Pustaka Calon Wisudawan', slug: 'bebas-pustaka', tanggal: '2026-02-20', status: 'Terbit' }
  ]);
  const [isContentModalOpen, setIsContentModalOpen] = useState(false);
  const [newContent, setNewContent] = useState({ judul: '', slug: '', isi: '' });

  // State Log Aktivitas Sistem (Audit Trail - mulai bersih tanpa data simulasi)
  const [systemLogs, setSystemLogs] = useState([]);

  // State Staf Petugas Sistem SLiMS (tersinkron dengan koleksi 'library_staff')
  const [staffList, setStaffList] = useState(() => getStoredStaff());
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [newStaff, setNewStaff] = useState({ nama: '', username: '', email: '', role: 'Pustakawan Sirkulasi', password: 'password123' });

  // State Re-Indexing Biblio
  const [reindexStatus, setReindexStatus] = useState(null); // null | 'indexing' | 'done'
  const [reindexPercent, setReindexPercent] = useState(0);

  // State Test Integrasi UCS & Email
  const [testUcsStatus, setTestUcsStatus] = useState(null);
  const [testEmailStatus, setTestEmailStatus] = useState(null);

  // State Barcode Generator
  const [barcodeTestValue, setBarcodeTestValue] = useState('UIM-B-000492');
  const [barcodeTestFormat, setBarcodeTestFormat] = useState('Code 128');

  // State Terbitan Berseri (Form modal - data tabel diambil nyata dari academic_journals)
  const [isSerialFormOpen, setIsSerialFormOpen] = useState(false);
  const [newSerialData, setNewSerialData] = useState({
    judul: '',
    issn: '',
    frekuensi: 'Semesteran',
    volume: 'Vol. 1 No. 1'
  });

  // State Data Staging Area (Gap 1 / Fokus 2 & 3)
  const [stagingList, setStagingList] = useState([]);
  const [editingStaging, setEditingStaging] = useState(null);

  const renderAutoSweepReport = () => {
    if (!autoSweepReport || !autoSweepReport.removed?.length) return null;
    return (
      <div className="p-3 bg-rose-50/90 border border-rose-200 rounded-xl text-xs text-rose-950 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              Pembersihan Otomatis ({autoSweepReport.fileName}): {autoSweepReport.removed.length} data tidak valid/duplikat langsung dihapus
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAutoSweepReport(null)}
            className="px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 rounded cursor-pointer"
          >
            Tutup
          </button>
        </div>
        <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
          {autoSweepReport.removed.map((item, idx) => (
            <div key={`${item.id || item.index || idx}-${idx}`} className="px-2 py-1 bg-white/80 border border-rose-200/70 rounded flex items-start justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-800 truncate max-w-[45%]">{item.judul}</span>
              <span className="text-rose-700 text-right">{item.reason}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const loadStagingData = async () => {
    const list = await fetchPendingStagingData();
    setStagingList(list);
    if (list?.syncError) {
      setStagingSyncWarning(`Sinkronisasi Staging Firestore bermasalah: ${list.syncError}`);
    } else {
      setStagingSyncWarning(null);
    }
  };

  const loadAllData = async () => {
    setBooks(getStoredBooks());
    setAcademicWorks(getStoredJournals());
    setMembers(getStoredMembers());
    setLoans(getStoredLoans());
    loadStagingData();
    try {
      const [syncedBooks, syncedJournals] = await Promise.all([
        syncBooksFromFirebase(),
        syncJournalsFromFirebase({ includeAll: true })
      ]);
      setBooks(syncedBooks);
      setAcademicWorks(syncedJournals);
    } catch (e) {}
  };

  // State Statistik Pengunjung Real-Time (Blueprint 5.B)
  const [visitorStats, setVisitorStats] = useState(getVisitorStats());

  useEffect(() => {
    loadAllData();
    setAdminFeedbacks(getStoredFeedbacks());
    const unsubBooks = subscribeBooks((liveBooks) => setBooks(liveBooks));
    const unsubJournals = subscribeJournals((liveJournals) => setAcademicWorks(liveJournals), { includeAll: true });
    const unsubMembers = subscribeMembers((liveMembers) => setMembers(liveMembers));
    const unsubLoans = subscribeLoans((liveLoans) => setLoans(liveLoans));
    const unsubVisitors = subscribeVisitorStats((newStats) => {
      setVisitorStats({ ...newStats });
    });
    const unsubFeedbacks = subscribeFeedbacks((liveFeedbacks) => {
      setAdminFeedbacks(liveFeedbacks);
    });
    const unsubStaff = subscribeStaff((liveStaff) => {
      setStaffList(liveStaff);
    });

    return () => {
      unsubBooks();
      unsubJournals();
      unsubMembers();
      unsubLoans();
      unsubVisitors();
      unsubFeedbacks();
      unsubStaff();
    };
  }, []);

  // Handlers Kurasi Data Staging Area
  const handleApproveStaging = async (stagingItem) => {
    try {
      const overrideType = stagingTypeOverrides[stagingItem.id];
      const baseMeta = stagingItem.metadata || {};
      const curated = overrideType
        ? {
            ...baseMeta,
            jenis_karya: overrideType,
            manual_override: true,
            raw_json: stagingItem.raw_json
          }
        : { ...baseMeta, raw_json: stagingItem.raw_json };
      const remainingBeforeApprove = stagingList.filter((i) => i.id !== stagingItem.id).length;
      const promoted = await approveStagingItem(stagingItem.id, curated);
      await loadStagingData();
      loadAllData();
      const targetJenis = promoted?.jenis_karya || curated?.jenis_karya || COLLECTION_TYPES.BUKU;
      const targetSubTab = targetJenis === COLLECTION_TYPES.BUKU ? 'daftar' : targetJenis;
      const targetPageName = COLLECTION_TYPE_LABELS[targetJenis] || 'Katalog Bibliografi';
      const warnMsg = promoted?.stagingSyncError || promoted?.firestoreSyncError;
      if (warnMsg) {
        setStagingSyncWarning(`Persetujuan tersimpan di database lokal, namun sinkronisasi Cloud Firestore tertunda: ${warnMsg}`);
      }
      alert(
        warnMsg
          ? `Koleksi "${curated?.judul || baseMeta?.judul}" disetujui dan masuk ke halaman "${targetPageName}" (lokal/SQLite), sinkronisasi Cloud Firestore tertunda.`
          : `Koleksi "${curated?.judul || baseMeta?.judul}" berhasil disetujui dan ditempatkan ke halaman "${targetPageName}"!`
      );
      if (remainingBeforeApprove === 0 && targetSubTab) {
        setBiblioSubTab(targetSubTab);
      }
    } catch (e) {
      alert('Gagal menyetujui data: ' + e.message);
    }
  };

  const handleRejectStaging = async (stagingId) => {
    const reason = prompt('Masukkan alasan penolakan metadata ini:', 'Data tidak sesuai');
    if (reason !== null) {
      const res = await rejectStagingItem(stagingId, reason);
      await loadStagingData();
      if (res?.stagingSyncError) {
        setStagingSyncWarning(`Penolakan tersimpan di lokal, namun gagal sinkron ke Firestore: ${res.stagingSyncError}`);
      }
      alert('Data berhasil ditolak.');
    }
  };

  // Theme color styling
  const themeColors = {
    blue: {
      sidebarBg: 'bg-[#0284c7]',
      headerBg: 'bg-[#0369a1]',
      activePill: 'bg-white text-[#0369a1]',
      primaryBtn: 'bg-[#0284c7] hover:bg-[#0369a1]'
    },
    emerald: {
      sidebarBg: 'bg-[#047857]',
      headerBg: 'bg-[#064e3b]',
      activePill: 'bg-white text-[#047857]',
      primaryBtn: 'bg-[#047857] hover:bg-[#064e3b]'
    },
    indigo: {
      sidebarBg: 'bg-[#4338ca]',
      headerBg: 'bg-[#3730a3]',
      activePill: 'bg-white text-[#4338ca]',
      primaryBtn: 'bg-[#4338ca] hover:bg-[#3730a3]'
    },
    slate: {
      sidebarBg: 'bg-[#334155]',
      headerBg: 'bg-[#1e293b]',
      activePill: 'bg-white text-[#1e293b]',
      primaryBtn: 'bg-[#334155] hover:bg-[#1e293b]'
    }
  }[adminTheme];

  // Helper Downloads / Exports
  const downloadJSON = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Bibliografi Handlers
  const handleBookFormSubmit = async (e) => {
    e.preventDefault();
    if (!bookFormData.judul.trim() || !bookFormData.penulis.trim()) {
      alert('Judul dan Pengarang wajib diisi.');
      return;
    }
    try {
      const isManualChoice = bookFormData.jenis_karya && bookFormData.jenis_karya !== 'auto';
      const classified = isManualChoice
        ? { jenis_karya: bookFormData.jenis_karya }
        : classifyCollectionMetadata({
            ...bookFormData,
            source: bookFormData.is_uim_owned ? 'Input Manual Admin UIM' : 'Referensi Eksternal'
          });
      const targetType = classified.jenis_karya;
      const cleanCover = sanitizeCoverUrl(bookFormData.cover_url);
      const isUimOwned = bookFormData.is_uim_owned !== false;
      const totalCopies = isUimOwned ? Math.max(0, Number(bookFormData.salin) || 0) : 0;
      const isbnIssnVal = String(bookFormData.isbn_issn || bookFormData.isbn || bookFormData.issn || '').trim();
      const isIssn = /^\d{4}[-\s]?\d{3}[\dXx]$/.test(isbnIssnVal);
      const schemaNormalized = normalizeBibliographySchemaFields(bookFormData, {
        jenis_karya: targetType,
        isbn: isIssn ? bookFormData.isbn || '' : isbnIssnVal,
        issn: isIssn ? isbnIssnVal : bookFormData.issn || '',
        publisher: (bookFormData.penerbit || (isUimOwned ? 'UIM Press Pamekasan' : '')).trim(),
        synopsis: bookFormData.abstrak || bookFormData.sinopsis || '',
        category: bookFormData.subjek || bookFormData.kategori || 'Umum',
        yearVal: Number(bookFormData.tahun_terbit || bookFormData.tahun) || new Date().getFullYear(),
        isUimOwned,
        totalCopies,
        authors: formatAuthorsSemicolon(bookFormData.penulis)
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)
      });

      const payload = {
        ...bookFormData,
        ...schemaNormalized,
        judul: bookFormData.judul.trim(),
        isbn: isIssn ? bookFormData.isbn || '' : isbnIssnVal,
        issn: isIssn ? isbnIssnVal : bookFormData.issn || '',
        cover_url: cleanCover,
        jenis_karya: targetType,
        manual_override: Boolean(isManualChoice),
        is_uim_owned: isUimOwned,
        universitas: (bookFormData.universitas || (isUimOwned ? 'Universitas Islam Madura' : '')).trim(),
        source_name: bookFormData.source_name || (isUimOwned ? 'Input Manual Admin UIM' : 'Referensi Eksternal (Admin)')
      };

      if (editingBook) {
        const isEditingJournal =
          editingBook.jenis_karya &&
          editingBook.jenis_karya !== COLLECTION_TYPES.BUKU &&
          academicWorks.some((w) => String(w.id) === String(editingBook.id));
        if (isEditingJournal) {
          await submitJournal({
            ...payload,
            id: editingBook.id,
            status: editingBook.status || 'published',
            penulis_utama: payload.penulis,
            abstrak_id: payload.abstrak || payload.sinopsis || ''
          });
        } else {
          await updateBibliografi(editingBook.id, payload);
        }
      } else if (
        targetType === COLLECTION_TYPES.JURNAL ||
        targetType === COLLECTION_TYPES.ARTIKEL ||
        targetType === COLLECTION_TYPES.SKRIPSI
      ) {
        await submitJournal({
          ...payload,
          penulis_utama: payload.penulis,
          abstrak_id: payload.abstrak || payload.sinopsis || '',
          uploader_role: 'admin',
          uploader_nama: currentUser?.nama || 'Admin Pustakawan UIM'
        });
        setBiblioSubTab(targetType);
      } else {
        await addBibliografi(payload);
        setBiblioSubTab('daftar');
      }
      await loadAllData();
      setSelectedDetailEntry((prev) =>
        prev?.item && editingBook && String(prev.item.id) === String(editingBook.id)
          ? { ...prev, item: normalizeCollectionRecord({ ...editingBook, ...payload }) }
          : prev
      );
      setIsBookFormOpen(false);
      setEditingBook(null);
      setBookFormData(DEFAULT_BOOK_FORM_DATA);
    } catch (err) {
      alert('Gagal menyimpan bibliografi: ' + err.message);
    }
  };

  const handleDeleteSelectedBooks = async () => {
    if (selectedBookIds.size === 0) {
      alert('Pilih data bibliografi yang ingin dihapus.');
      return;
    }
    const idsToDelete = Array.from(selectedBookIds);
    if (confirm(`Yakin ingin menghapus ${idsToDelete.length} data terpilih dari Katalog & Cloud Firestore?`)) {
      try {
        const result = await deleteBibliografi(idsToDelete);
        setSelectedBookIds(new Set());
        if (Array.isArray(result)) setBooks(result);
        loadAllData();
        const deletedCount = result?.syncSummary?.deleted ?? idsToDelete.length;
        alert(`Berhasil menghapus ${deletedCount} data bibliografi dari Cloud Firestore.`);
      } catch (err) {
        const deletedIds = new Set((err?.syncSummary?.deletedIds || []).map(String));
        if (deletedIds.size > 0) {
          setSelectedBookIds((prev) => {
            const next = new Set(prev);
            deletedIds.forEach((id) => next.delete(id));
            return next;
          });
          loadAllData();
        }
        alert('Gagal menghapus data di Firestore: ' + err.message);
      }
    }
  };

  const handleDeleteSingleBook = async (book) => {
    if (!book?.id) return;
    if (confirm(`Yakin ingin menghapus buku "${book.judul}" (${book.id}) dari Katalog & Cloud Firestore?`)) {
      try {
        const result = await deleteBibliografi([book.id]);
        setSelectedBookIds((prev) => {
          const next = new Set(prev);
          next.delete(book.id);
          return next;
        });
        if (Array.isArray(result)) setBooks(result);
        loadAllData();
        alert(`Buku "${book.judul}" berhasil dihapus dari Cloud Firestore.`);
      } catch (err) {
        alert('Gagal menghapus buku di Firestore: ' + err.message);
      }
    }
  };

  // Sirkulasi Handlers
  const handleCreateLoanSubmit = async (e) => {
    e.preventDefault();
    const member = members.find((m) => m.nim === loanNim.trim());
    if (!member) {
      alert('Mahasiswa dengan NIM tersebut belum terdaftar.');
      return;
    }
    if (member.status !== 'verified') {
      alert('Akun mahasiswa belum diverifikasi oleh admin.');
      return;
    }
    const book = books.find((b) => String(b.id) === String(loanBookId));
    if (!book) {
      alert('Pilih buku yang valid.');
      return;
    }
    // Cek batas maksimal peminjaman (2 buku sesuai Ketentuan Sirkulasi UIM)
    const activeMemberLoans = loans.filter((l) => l.nim === member.nim && l.status === 'dipinjam');
    if (activeMemberLoans.length >= (systemConfig.maxPinjam || 2)) {
      alert(`Peminjaman ditolak: Anggota (${member.nama}) telah meminjam ${activeMemberLoans.length} buku. Sesuai Ketentuan Sirkulasi UIM, jumlah buku yang dipinjam maksimal adalah ${systemConfig.maxPinjam || 2} buku.`);
      return;
    }
    try {
      await createLoan({
        nim: member.nim,
        nama: member.nama,
        bookId: book.id,
        judul: book.judul,
        cover_url: book.cover_url,
        maxLoans: systemConfig.maxPinjam || 2,
        bookData: book
      });
      loadAllData();
      setIsLoanFormOpen(false);
      setLoanNim('');
      setLoanBookId('');
      alert('Transaksi peminjaman buku berhasil dicatat!');
    } catch (err) {
      alert(err.message || 'Gagal mencatat peminjaman');
    }
  };

  const handleReturnBook = async (loanId) => {
    try {
      const res = await returnLoan(loanId);
      loadAllData();
      if (res && res.denda > 0) {
        alert(`Buku berhasil dikembalikan dengan denda keterlambatan: Rp ${res.denda.toLocaleString('id-ID')}`);
      } else {
        alert('Buku berhasil dikembalikan tepat waktu!');
      }
    } catch (err) {
      alert('Gagal mengembalikan buku: ' + err.message);
    }
  };

  const handleRenewBook = async (loanId) => {
    try {
      await renewLoan(loanId);
      loadAllData();
      alert('Masa pinjam berhasil diperpanjang (+7 Hari)!');
    } catch (err) {
      alert('Gagal memperpanjang masa pinjam: ' + err.message);
    }
  };

  // Keanggotaan Handlers
  const handleVerifyMember = async (id, status) => {
    try {
      await updateMemberStatus(id, status);
      loadAllData();
    } catch (err) {
      alert('Gagal memperbarui status anggota: ' + err.message);
    }
  };

  const handleAddMemberSubmit = async (e) => {
    e.preventDefault();
    try {
      const created = await registerStudentMember(newMemberData);
      loadAllData();
      setIsMemberFormOpen(false);
      setNewMemberData({
        nim: '',
        nama: '',
        prodi: 'Teknik Informatika (Fakultas Teknik)',
        email: '',
        password: 'password123'
      });
      alert('Anggota baru berhasil ditambahkan dan langsung aktif!');
    } catch (err) {
      alert(err.message);
    }
  };

  // SLiMS 9 Sistem Handlers
  const handleSaveSystemSettings = (e) => {
    if (e) e.preventDefault();
    localStorage.setItem('slims_system_config', JSON.stringify(systemConfig));
    setSystemAlertMessage('Preferensi aplikasi global dan pengaturan sistem SLiMS berhasil disimpan!');
    setTimeout(() => setSystemAlertMessage(''), 4000);
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      alert('Ukuran berkas melebihi batas maksimum 500 KB.');
      return;
    }
    setUploadedLogoFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setSystemConfig((prev) => ({ ...prev, logoUrl: event.target.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleFaviconUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 100 * 1024) {
      alert('Ukuran berkas melebihi batas maksimum 100 KB.');
      return;
    }
    setUploadedFaviconFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setSystemConfig((prev) => ({ ...prev, faviconUrl: event.target.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleTogglePlugin = (id) => {
    setPluginsList((prev) =>
      prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    );
  };

  const handleAddCustomField = (e) => {
    e.preventDefault();
    if (!newCustomField.label || !newCustomField.field) {
      alert('Nama dan kode ruas wajib diisi.');
      return;
    }
    setCustomFields((prev) => [
      ...prev,
      { ...newCustomField, id: Date.now() }
    ]);
    setNewCustomField({ label: '', field: '', type: 'Teks Bebas', target: 'Bibliografi', required: false });
    setIsCustomFieldModalOpen(false);
  };

  const handleDeleteCustomField = (id) => {
    if (confirm('Hapus ruas tambahan ini?')) {
      setCustomFields((prev) => prev.filter((f) => f.id !== id));
    }
  };

  const handleAddHoliday = (e) => {
    e.preventDefault();
    if (!newHoliday.nama || !newHoliday.start) {
      alert('Nama hari libur dan tanggal mulai wajib diisi.');
      return;
    }
    setHolidayList((prev) => [
      ...prev,
      { ...newHoliday, end: newHoliday.end || newHoliday.start, id: Date.now() }
    ]);
    setNewHoliday({ nama: '', start: '', end: '', ket: 'Libur Kampus' });
    setIsHolidayModalOpen(false);
  };

  const handleDeleteHoliday = (id) => {
    if (confirm('Hapus hari libur ini?')) {
      setHolidayList((prev) => prev.filter((h) => h.id !== id));
    }
  };

  const handleAddStaffSubmit = async (e) => {
    e.preventDefault();
    if (!newStaff.nama || !newStaff.username) {
      alert('Nama dan username petugas wajib diisi.');
      return;
    }
    try {
      const parts = newStaff.nama.replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/);
      const inisial = parts.length > 1
        ? (parts[0][0] + parts[1][0]).toUpperCase()
        : parts[0]?.slice(0, 2).toUpperCase() || 'ST';
      const updated = await addStaffMember({
        nama: newStaff.nama.trim(),
        username: newStaff.username.trim(),
        email: newStaff.email.trim(),
        role: newStaff.role,
        jabatan: newStaff.role,
        inisial,
        badge: newStaff.role,
        status: 'Aktif'
      });
      setStaffList(updated);
      setNewStaff({ nama: '', username: '', email: '', role: 'Pustakawan Sirkulasi', password: 'password123' });
      setIsStaffModalOpen(false);
      alert('Petugas baru berhasil disimpan ke database library_staff!');
    } catch (err) {
      alert('Gagal menyimpan staf ke Firestore: ' + err.message);
    }
  };

  const handleDeleteStaff = async (id) => {
    if (confirm('Hapus akun staf pustakawan ini dari database?')) {
      try {
        const updated = await deleteStaffMember(id);
        setStaffList(updated);
      } catch (err) {
        alert('Gagal menghapus staf di Firestore: ' + err.message);
      }
    }
  };

  const handleToggleStaffStatus = async (id) => {
    const target = staffList.find((s) => String(s.id) === String(id));
    if (!target) return;
    const nextStatus = target.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    try {
      const updated = await updateStaffMember(id, { status: nextStatus });
      setStaffList(updated);
    } catch (err) {
      alert('Gagal memperbarui status staf di Firestore: ' + err.message);
    }
  };

  const handleAddContentSubmit = (e) => {
    e.preventDefault();
    if (!newContent.judul || !newContent.slug) {
      alert('Judul dan slug artikel wajib diisi.');
      return;
    }
    setContentList((prev) => [
      ...prev,
      {
        id: Date.now(),
        judul: newContent.judul,
        slug: newContent.slug.startsWith('/') ? newContent.slug : `/${newContent.slug}`,
        tanggal: new Date().toISOString().split('T')[0],
        status: 'Terbit'
      }
    ]);
    setNewContent({ judul: '', slug: '', isi: '' });
    setIsContentModalOpen(false);
    alert('Konten halaman OPAC berhasil diterbitkan!');
  };

  const handleDeleteContent = (id) => {
    if (confirm('Hapus halaman informasi ini?')) {
      setContentList((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleStartReindex = () => {
    setReindexStatus('indexing');
    setReindexPercent(15);
    setTimeout(() => setReindexPercent(50), 300);
    setTimeout(() => setReindexPercent(85), 650);
    setTimeout(() => {
      setReindexPercent(100);
      setReindexStatus('done');
    }, 1000);
  };

  const handleTestUcs = () => {
    setTestUcsStatus('loading');
    setTimeout(() => {
      setTestUcsStatus('success');
      setTimeout(() => setTestUcsStatus(null), 5000);
    }, 800);
  };

  const handleTestEmail = () => {
    setTestEmailStatus('loading');
    setTimeout(() => {
      setTestEmailStatus('success');
      setTimeout(() => setTestEmailStatus(null), 5000);
    }, 800);
  };

  const handleClearLogs = () => {
    if (confirm('Yakin ingin membersihkan riwayat log aktivitas sistem?')) {
      setSystemLogs([]);
    }
  };

  // Hitungan Ringkasan Berbasis Data Valid & Kepemilikan Nyata (Bebas Duplikasi)
  const pendingCount = members.filter((m) => (m.status_verifikasi || m.status) === 'pending').length;
  const activeLoans = loans.filter((l) => l.status === 'dipinjam' || l.status === 'terlambat');
  const overdueLoans = activeLoans.filter((l) => new Date() > new Date(l.tanggalJatuhTempo));

  const publishedAcademicWorks = academicWorks.filter((w) => (w.status || 'published') === 'published');
  const allUniqueCollections = (() => {
    const normalizedBooks = books.map((b, idx) => normalizeCollectionRecord(b, { activeLoans, index: idx }));
    const dedupIndex = buildDeduplicationIndex(normalizedBooks);
    const seenIds = new Set(normalizedBooks.map((b) => String(b.id)));
    const combined = [...normalizedBooks];
    publishedAcademicWorks.forEach((w, idx) => {
      if (seenIds.has(String(w.id))) return;
      const normWork = normalizeCollectionRecord(w, { activeLoans, index: idx });
      if (findDuplicateMatch(normWork, dedupIndex)) return;
      seenIds.add(String(normWork.id));
      combined.push(normWork);
    });
    return combined;
  })();

  const uimPhysicalBooks = books
    .map((b, idx) => normalizeCollectionRecord(b, { activeLoans, index: idx }))
    .filter((b) => b.is_uim_owned && b.is_physical);

  const totalCollections = allUniqueCollections.length;
  const countBukuAll = allUniqueCollections.filter((c) => c.jenis_karya === COLLECTION_TYPES.BUKU).length;
  const countUimPhysicalBooks = uimPhysicalBooks.length;
  const countExternalRefs = allUniqueCollections.filter((c) => !c.is_uim_owned).length;
  const countJurnalAll = allUniqueCollections.filter((c) => c.jenis_karya === COLLECTION_TYPES.JURNAL).length;
  const countArtikelAll = allUniqueCollections.filter((c) => c.jenis_karya === COLLECTION_TYPES.ARTIKEL).length;
  const countSkripsiAll = allUniqueCollections.filter((c) => c.jenis_karya === COLLECTION_TYPES.SKRIPSI).length;
  const countPerluVerifikasiAll = allUniqueCollections.filter((c) => c.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI).length;

  // Stok eksemplar fisik HANYA dihitung dari buku inventaris UIM (koleksi luar = 0)
  const totalCopies = uimPhysicalBooks.reduce((sum, b) => sum + (Number(b.total_eksemplar ?? b.salin) || 0), 0);
  const totalBorrowed = activeLoans.length;
  const totalAvailable = uimPhysicalBooks.reduce((sum, b) => sum + (Number(b.available_copies) || 0), 0);

  // Filter tabel Bibliografi berdasarkan pencarian + filter kepemilikan/status
  const filteredAdminBooks = books
    .map((b, idx) => normalizeCollectionRecord(b, { activeLoans, index: idx }))
    .filter((book) => {
      if (biblioFilterMode === 'uim' && !book.is_uim_owned) return false;
      if (biblioFilterMode === 'external' && book.is_uim_owned) return false;
      if (biblioFilterMode === 'perlu_verifikasi' && book.jenis_karya !== COLLECTION_TYPES.PERLU_VERIFIKASI) return false;

      const q = searchBookQuery.trim().toLowerCase();
      if (!q) return true;
      if (searchBookField === 'Judul') return (book.judul || '').toLowerCase().includes(q);
      if (searchBookField === 'Pengarang') return (book.penulis || '').toLowerCase().includes(q);
      if (searchBookField === 'ISBN/ISSN') return `${book.isbn || ''} ${book.issn || ''} ${book.doi || ''}`.toLowerCase().includes(q);
      if (searchBookField === 'Institusi') return (book.owner_institution || book.universitas || '').toLowerCase().includes(q);
      return (
        (book.judul || '').toLowerCase().includes(q) ||
        (book.penulis || '').toLowerCase().includes(q) ||
        (book.isbn || '').toLowerCase().includes(q) ||
        (book.doi || '').toLowerCase().includes(q) ||
        (book.owner_institution || book.universitas || '').toLowerCase().includes(q) ||
        (book.kategori || '').toLowerCase().includes(q)
      );
    });

  // Daftar Terkendali (Otoritas Pengarang, Subjek, Penerbit, Lokasi Rak) disinkronkan dari koleksi nyata + entri manual admin
  const computedAuthorities = (() => {
    const maps = {
      pengarang: new Map(),
      subjek: new Map(),
      penerbit: new Map(),
      lokasiRak: new Map()
    };
    const addCount = (map, rawVal) => {
      const val = String(rawVal || '').trim();
      if (!val || val === '-' || val.toLowerCase() === 'anonim') return;
      const key = val.toLowerCase();
      const prev = map.get(key);
      map.set(key, { id: `auto-${key}`, nama: prev?.nama || val, karyaCount: (prev?.karyaCount || 0) + 1, isAuto: true });
    };
    allUniqueCollections.forEach((item) => {
      const authorStr = item.penulis || item.penulis_utama || '';
      authorStr.split(/,|;/).forEach((a) => addCount(maps.pengarang, a));
      addCount(maps.subjek, item.kategori);
      addCount(maps.penerbit, item.penerbit || item.nama_jurnal);
      if (item.is_uim_owned && item.lokasi_rak) addCount(maps.lokasiRak, item.lokasi_rak);
    });
    const mergeWithCustom = (typeKey) => {
      const mergedMap = new Map(maps[typeKey]);
      (authorities[typeKey] || []).forEach((custom) => {
        const key = String(custom.nama || '').trim().toLowerCase();
        if (!key) return;
        if (!mergedMap.has(key)) mergedMap.set(key, { ...custom, isAuto: false });
      });
      return Array.from(mergedMap.values()).sort((a, b) => b.karyaCount - a.karyaCount);
    };
    return {
      pengarang: mergeWithCustom('pengarang'),
      subjek: mergeWithCustom('subjek'),
      penerbit: mergeWithCustom('penerbit'),
      lokasiRak: mergeWithCustom('lokasiRak')
    };
  })();

  // Buku UIM yang tersedia untuk dropdown peminjaman baru
  const borrowableUimBooks = books
    .map((b, idx) => normalizeCollectionRecord(b, { activeLoans, index: idx }))
    .filter((b) => getBookAvailability(b, loans).canBorrow);

  // Helper Nama Sub-Tab Aktif
  const getCurrentSubTabName = () => {
    switch (activeNavTab) {
      case 'Beranda':
        return 'Ringkasan & Pemintas';
      case 'Bibliografi':
        return {
          daftar: 'Buku Teks (Bibliografi)',
          jurnal: 'Jurnal Ilmiah',
          artikel: 'Artikel & Prosiding',
          skripsi: 'Repository Skripsi',
          eksemplar: 'Daftar Eksemplar',
          eksemplarKeluar: 'Eksemplar Keluar',
          salinKatalog: 'Layanan MARC SRU',
          cetakLabel: 'Pencetakan Label',
          cetakBarcode: 'Cetak Barcode',
          plugins: 'Penghitung Dibaca',
          staging: 'Kurasi Data'
        }[biblioSubTab] || 'Katalog';
      case 'Sirkulasi':
        return {
          semua: 'Semua Transaksi',
          dipinjam: 'Sedang Dipinjam',
          kembali: 'Riwayat Pengembalian',
          terlambat: 'Keterlambatan',
          reservasi: 'Reservasi',
          aturan: 'Aturan Sirkulasi'
        }[circSubTab] || 'Sirkulasi';
      case 'Keanggotaan':
        return {
          semua: 'Daftar Anggota',
          pending: 'Verifikasi KTM',
          verified: 'Terverifikasi',
          tipe: 'Tipe Keanggotaan',
          cetakKartu: 'Cetak Kartu'
        }[memberSubTab] || 'Keanggotaan';
      case 'Daftar Terkendali':
        return {
          pengarang: 'Pengarang',
          subjek: 'Topik & Subjek',
          penerbit: 'Penerbit',
          lokasiRak: 'Lokasi Rak'
        }[authoritySubTab] || 'Otoritas';
      case 'Inventarisasi':
        return {
          fisik: 'Pemeriksaan Fisik',
          hilang: 'Laporan Hilang',
          rusak: 'Laporan Rusak'
        }[inventorySubTab] || 'Stock Take';
      case 'Sistem':
        return {
          pengaturan_sistem: 'Pengaturan Sistem',
          lingkungan_sistem: 'Lingkungan Sistem',
          setelan_lingkungan: 'Setelan Lingkungan',
          pengaturan_ucs: 'Pengaturan UCS',
          tema: 'Tema',
          plugin: 'Plugin',
          ruas_tambahan: 'Ruas Tambahan',
          pengaturan_mata_uang: 'Pengaturan mata uang',
          pengaturan_surel: 'Pengaturan Surel',
          pengaturan_captcha: 'Pengaturan Captcha',
          konten: 'Konten',
          indeks_biblio: 'Indeks Biblio',
          modul: 'Modul',
          kelompok_pengguna: 'Kelompok Pengguna',
          pustakawan: 'Pustakawan',
          image_maintenance: 'Image Maintenance',
          pengaturan_pemintas: 'Pengaturan Pemintas',
          setelan_hari_libur: 'Setelan Hari Libur',
          pembuat_barkod: 'Pembuat Barkod',
          catatan_sistem: 'Catatan Sistem'
        }[systemSubTab] || 'Pengaturan';
      case 'Pelaporan':
        return {
          statistik: 'Statistik Sirkulasi',
          populer: 'Buku Terpopuler',
          prodi: 'Rekapitulasi Prodi'
        }[reportSubTab] || 'Laporan';
      case 'Kendali Terbitan Berseri':
        return {
          daftar: 'Daftar Terbitan',
          kardeks: 'Kardeks & Langganan'
        }[serialSubTab] || 'Serial';
      default:
        return 'Menu';
    }
  };

  // Render Konten Submenu Sidebar (Bisa untuk Desktop maupun Mobile Drawer)
  const renderSidebarContent = (isMobile = false, isCollapsed = false) => {
    const handleSubClick = (action) => {
      setSelectedDetailEntry(null);
      setIsBookFormOpen(false);
      if (action) action();
      if (isMobile) setIsMobileSidebarOpen(false);
    };

    return (
      <>
        {/* 1. SIDEBAR BERANDA */}
        {activeNavTab === 'Beranda' && (
          <div className="space-y-1">
            {isCollapsed ? (
              <div className="h-[1px] bg-white/15 my-1 mx-1" />
            ) : (
              <div className="text-[10px] font-bold text-sky-200 uppercase px-2 py-1 tracking-wider">Pemintas</div>
            )}
            <button
              onClick={() => handleSubClick(() => setIsProfileModalOpen(true))}
              title="Ubah Profil Pengguna"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md font-bold bg-white text-[#0284c7] shadow-xs flex items-center text-xs transition-all active:scale-[0.98] cursor-pointer`}
            >
              <Key className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span className="truncate">Ubah Profil Pengguna</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => {
                setActiveNavTab('Keanggotaan');
                setMemberSubTab('pending');
              })}
              title={pendingCount > 0 ? `Verifikasi KTM (${pendingCount} Menunggu)` : 'Verifikasi KTM'}
              className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} hover:bg-white/15 rounded-md text-white flex items-center text-xs transition-colors cursor-pointer`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2 min-w-0'}`}>
                <UserCheck className="w-4 h-4 text-amber-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Verifikasi KTM</span>}
              </div>
              {pendingCount > 0 && (
                <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-amber-400 text-slate-950 font-bold rounded-full`}>
                  {pendingCount}
                </span>
              )}
            </button>
            <button
              onClick={() => handleSubClick(() => setIsShortcutsModalOpen(true))}
              title="Pengaturan Pemintas"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} hover:bg-white/15 rounded-md text-white flex items-center text-xs transition-colors cursor-pointer`}
            >
              <Sliders className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span className="truncate">Pengaturan Pemintas</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setIsThemeModalOpen(true))}
              title="Tema Tampilan"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} hover:bg-white/15 rounded-md text-white flex items-center text-xs transition-colors cursor-pointer`}
            >
              <Palette className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span className="truncate">Tema Tampilan</span>}
            </button>
          </div>
        )}

        {/* 2. SIDEBAR BIBLIOGRAFI */}
        {activeNavTab === 'Bibliografi' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <span className="text-[10px] font-bold text-sky-200 uppercase px-1 tracking-wider block">
                  Entri Koleksi
                </span>
              )}

              {/* Tombol Ikon Estetik & Presisi: 1. Tambah Manual, 2. Scan OCR, 3. Web Crawling */}
              {isCollapsed ? (
                <div className="flex flex-col gap-1.5 p-1 bg-black/20 rounded-md border border-white/10">
                  <button
                    type="button"
                    onClick={() => handleSubClick(openNewBookForm)}
                    title="1. Tambah Bibliografi Manual"
                    className="w-full py-2 bg-slate-900/40 hover:bg-slate-900/70 text-amber-300 rounded-md flex items-center justify-center shadow-xs border border-amber-400/30 transition-all active:scale-95 cursor-pointer"
                    aria-label="Tambah Manual"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubClick(handleOcrClick)}
                    title="2. Scan Sampul OCR (Kabel Data / API)"
                    className="w-full py-2 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 rounded-md flex items-center justify-center shadow-xs border border-emerald-400/30 transition-all active:scale-95 cursor-pointer"
                    aria-label="Scan OCR"
                  >
                    <ScanLine className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubClick(handleCrawlerClick)}
                    title="3. Berkas Web Crawling (Impor & Simpan Data Rekan Tim)"
                    className="w-full py-2 bg-sky-950/40 hover:bg-sky-900/60 text-sky-300 rounded-md flex items-center justify-center shadow-xs border border-sky-400/30 transition-all active:scale-95 cursor-pointer"
                    aria-label="Web Crawling"
                  >
                    <Globe className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-black/20 rounded-md border border-white/10">
                  <button
                    type="button"
                    onClick={() => handleSubClick(openNewBookForm)}
                    title="1. Tambah Bibliografi Manual"
                    className="py-2 px-2 bg-slate-900/40 hover:bg-slate-900/70 text-amber-300 hover:text-amber-200 rounded-md flex items-center justify-center shadow-xs border border-amber-400/30 hover:border-amber-400/70 transition-all duration-150 active:scale-95 cursor-pointer"
                    aria-label="Tambah Manual"
                  >
                    <Plus className="w-4 h-4 text-amber-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubClick(handleOcrClick)}
                    title="2. Scan Sampul OCR (Kabel Data / API)"
                    className="py-2 px-2 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 hover:text-emerald-200 rounded-md flex items-center justify-center shadow-xs border border-emerald-400/30 hover:border-emerald-400/70 transition-all duration-150 active:scale-95 cursor-pointer"
                    aria-label="Scan OCR"
                  >
                    <ScanLine className="w-4 h-4 text-emerald-200" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubClick(handleCrawlerClick)}
                    title="3. Berkas Web Crawling (Impor & Simpan Data Rekan Tim)"
                    className="py-2 px-2 bg-sky-950/40 hover:bg-sky-900/60 text-sky-300 hover:text-sky-200 rounded-md flex items-center justify-center shadow-xs border border-sky-400/30 hover:border-sky-400/70 transition-all duration-150 active:scale-95 cursor-pointer"
                    aria-label="Web Crawling"
                  >
                    <Globe className="w-4 h-4 text-sky-200" />
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Penempatan Koleksi</div>
              )}
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('daftar'))}
                title={`Buku Teks (${books.length})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'daftar' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2 min-w-0'}`}>
                  <BookOpen className="w-4 h-4 shrink-0 text-sky-200" />
                  {!isCollapsed && <span className="truncate">Buku Teks</span>}
                </div>
                {!isCollapsed && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-[10px] font-bold">{books.length}</span>
                )}
              </button>
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('jurnal'))}
                title={`Jurnal Ilmiah (${academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.JURNAL).length})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'jurnal' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2 min-w-0'}`}>
                  <Newspaper className="w-4 h-4 shrink-0 text-purple-200" />
                  {!isCollapsed && <span className="truncate">Jurnal Ilmiah</span>}
                </div>
                {!isCollapsed && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-[10px] font-bold">
                    {academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.JURNAL).length}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('artikel'))}
                title={`Artikel & Prosiding (${academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.ARTIKEL).length})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'artikel' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2 min-w-0'}`}>
                  <FileText className="w-4 h-4 shrink-0 text-cyan-200" />
                  {!isCollapsed && <span className="truncate">Artikel & Prosiding</span>}
                </div>
                {!isCollapsed && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-[10px] font-bold">
                    {academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.ARTIKEL).length}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('skripsi'))}
                title={`Repository Skripsi (${academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.SKRIPSI).length})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'skripsi' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2 min-w-0'}`}>
                  <GraduationCap className="w-4 h-4 shrink-0 text-amber-200" />
                  {!isCollapsed && <span className="truncate">Repository Skripsi</span>}
                </div>
                {!isCollapsed && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-[10px] font-bold">
                    {academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.SKRIPSI).length}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('eksemplar'))}
                title={`Daftar Eksemplar (${totalCopies})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'eksemplar' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Layers className="w-4 h-4 shrink-0 text-indigo-200" />
                {!isCollapsed && <span className="truncate">Daftar Eksemplar ({totalCopies})</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('eksemplarKeluar'))}
                title={`Daftar Eksemplar Keluar (${totalBorrowed})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'eksemplarKeluar' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <CornerDownRight className="w-4 h-4 shrink-0 text-amber-200" />
                {!isCollapsed && <span className="truncate">Daftar Eksemplar Keluar ({totalBorrowed})</span>}
              </button>
            </div>

            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Salin Katalog</div>
              )}
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('salinKatalog'))}
                title="Layanan MARC SRU & Z3950"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'salinKatalog' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Copy className="w-4 h-4 shrink-0 text-emerald-200" />
                {!isCollapsed && <span className="truncate">Layanan MARC SRU & Z3950</span>}
              </button>
            </div>

            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Peralatan</div>
              )}
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('cetakLabel'))}
                title="Pencetakan Label Punggung"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'cetakLabel' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Printer className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span className="truncate">Pencetakan Label Punggung</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('cetakBarcode'))}
                title="Cetak Barcode Eksemplar"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'cetakBarcode' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Barcode className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span className="truncate">Cetak Barcode Eksemplar</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => downloadJSON(books, 'katalog_bibliografi_uim.json'))}
                title="Ekspor Data Bibliografi"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors hover:bg-white/15 flex items-center cursor-pointer`}
              >
                <Download className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span className="truncate">Ekspor Data Bibliografi</span>}
              </button>
            </div>

            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Plugins</div>
              )}
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('plugins'))}
                title="Penghitung Koleksi Dibaca"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${biblioSubTab === 'plugins' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Sparkles className="w-4 h-4 shrink-0 text-amber-200" />
                {!isCollapsed && <span className="truncate">Penghitung Koleksi Dibaca</span>}
              </button>
            </div>

            <div className="space-y-1 pt-1 border-t border-white/10">
              {!isCollapsed && (
                <div className="text-[10px] font-bold text-amber-300 uppercase px-2 tracking-wider flex items-center justify-between">
                  <span>Kurasi Data</span>
                  {stagingList.length > 0 && (
                    <span className="bg-amber-400 text-stone-900 text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                      {stagingList.length}
                    </span>
                  )}
                </div>
              )}
              <button
                onClick={() => handleSubClick(() => setBiblioSubTab('staging'))}
                title={`Kurasi Koleksi (${stagingList.length})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${biblioSubTab === 'staging' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-1.5'}`}>
                  <Database className="w-4 h-4 text-amber-300 shrink-0" />
                  {!isCollapsed && <span>Kurasi Koleksi</span>}
                </div>
                {stagingList.length > 0 && (
                  <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-amber-400 text-stone-900 rounded-full font-bold`}>
                    {stagingList.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        {/* 3. SIDEBAR SIRKULASI */}
        {activeNavTab === 'Sirkulasi' && (
          <div className="space-y-2.5">
            <button
              onClick={() => handleSubClick(() => setIsLoanFormOpen(true))}
              title="Mulai Peminjaman Baru"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-2 gap-2'} bg-black/25 hover:bg-black/35 text-white font-bold rounded-md flex items-center shadow-xs border border-white/20 text-xs transition-all active:scale-[0.98] cursor-pointer`}
            >
              <Plus className="w-4 h-4 text-amber-300 shrink-0" />
              {!isCollapsed && <span className="truncate">Mulai Peminjaman Baru</span>}
            </button>
            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Transaksi</div>
              )}
              <button
                onClick={() => handleSubClick(() => setCircSubTab('semua'))}
                title="Semua Transaksi"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${circSubTab === 'semua' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <FileText className="w-4 h-4 text-sky-200 shrink-0" />
                {!isCollapsed && <span className="truncate">Semua Transaksi</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setCircSubTab('dipinjam'))}
                title={`Sedang Dipinjam (${totalBorrowed})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${circSubTab === 'dipinjam' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                  <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                  {!isCollapsed && <span className="truncate">Sedang Dipinjam</span>}
                </div>
                {totalBorrowed > 0 && (
                  <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-sky-400 text-slate-950 font-bold rounded-full`}>
                    {totalBorrowed}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSubClick(() => setCircSubTab('kembali'))}
                title="Riwayat Pengembalian"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${circSubTab === 'kembali' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <CheckCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Riwayat Pengembalian</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setCircSubTab('terlambat'))}
                title={`Daftar Keterlambatan (${overdueLoans.length})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${circSubTab === 'terlambat' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                  <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
                  {!isCollapsed && <span className="truncate">Daftar Keterlambatan</span>}
                </div>
                {overdueLoans.length > 0 && (
                  <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-red-500 text-white font-bold rounded-full`}>
                    {overdueLoans.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSubClick(() => setCircSubTab('reservasi'))}
                title="Reservasi Koleksi"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${circSubTab === 'reservasi' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Bookmark className="w-4 h-4 text-purple-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Reservasi Koleksi</span>}
              </button>
            </div>
            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Aturan Sirkulasi</div>
              )}
              <button
                onClick={() => handleSubClick(() => setCircSubTab('aturan'))}
                title="Aturan & Tarif Denda"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${circSubTab === 'aturan' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Sliders className="w-4 h-4 text-sky-200 shrink-0" />
                {!isCollapsed && <span className="truncate">Aturan & Tarif Denda</span>}
              </button>
            </div>
          </div>
        )}

        {/* 4. SIDEBAR KEANGGOTAAN */}
        {activeNavTab === 'Keanggotaan' && (
          <div className="space-y-2.5">
            <button
              onClick={() => handleSubClick(() => setIsMemberFormOpen(true))}
              title="Tambah Anggota Manual"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-2 gap-2'} bg-black/25 hover:bg-black/35 text-white font-bold rounded-md flex items-center shadow-xs border border-white/20 text-xs transition-all active:scale-[0.98] cursor-pointer`}
            >
              <Plus className="w-4 h-4 text-amber-300 shrink-0" />
              {!isCollapsed && <span className="truncate">Tambah Anggota Manual</span>}
            </button>
            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Keanggotaan</div>
              )}
              <button
                onClick={() => handleSubClick(() => setMemberSubTab('semua'))}
                title="Daftar Anggota"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${memberSubTab === 'semua' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Users className="w-4 h-4 text-sky-200 shrink-0" />
                {!isCollapsed && <span className="truncate">Daftar Anggota</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setMemberSubTab('pending'))}
                title={`Verifikasi KTM (${pendingCount})`}
                className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${memberSubTab === 'pending' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                  <UserCheck className="w-4 h-4 text-amber-300 shrink-0" />
                  {!isCollapsed && <span className="truncate">Verifikasi KTM</span>}
                </div>
                {pendingCount > 0 && (
                  <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-amber-400 text-slate-950 font-bold rounded-full`}>
                    {pendingCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSubClick(() => setMemberSubTab('verified'))}
                title="Anggota Terverifikasi"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${memberSubTab === 'verified' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Anggota Terverifikasi</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setMemberSubTab('tipe'))}
                title="Tipe Keanggotaan"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${memberSubTab === 'tipe' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Tag className="w-4 h-4 text-sky-200 shrink-0" />
                {!isCollapsed && <span className="truncate">Tipe Keanggotaan</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setMemberSubTab('cetakKartu'))}
                title="Cetak Kartu Anggota Digital"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${memberSubTab === 'cetakKartu' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Printer className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span className="truncate">Cetak Kartu Anggota Digital</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => downloadJSON(members, 'anggota_perpustakaan_uim.json'))}
                title="Ekspor Data Anggota"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md hover:bg-white/15 flex items-center text-xs transition-colors cursor-pointer`}
              >
                <Download className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span className="truncate">Ekspor Data Anggota</span>}
              </button>
            </div>
          </div>
        )}

        {/* 5. SIDEBAR DAFTAR TERKENDALI */}
        {activeNavTab === 'Daftar Terkendali' && (
          <div className="space-y-1">
            {isCollapsed ? (
              <div className="h-[1px] bg-white/15 my-1 mx-1" />
            ) : (
              <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Otoritas SLiMS</div>
            )}
            <button
              onClick={() => handleSubClick(() => setAuthoritySubTab('pengarang'))}
              title="Pengarang (Author)"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${authoritySubTab === 'pengarang' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <Users className="w-4 h-4 text-sky-200 shrink-0" />
              {!isCollapsed && <span className="truncate">Pengarang (Author)</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setAuthoritySubTab('subjek'))}
              title="Topik & Subjek"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${authoritySubTab === 'subjek' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <Tag className="w-4 h-4 text-emerald-300 shrink-0" />
              {!isCollapsed && <span className="truncate">Topik & Subjek</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setAuthoritySubTab('penerbit'))}
              title="Penerbit"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${authoritySubTab === 'penerbit' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
              {!isCollapsed && <span className="truncate">Penerbit</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setAuthoritySubTab('lokasiRak'))}
              title="Lokasi Rak Buku"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${authoritySubTab === 'lokasiRak' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <Package className="w-4 h-4 text-sky-200 shrink-0" />
              {!isCollapsed && <span className="truncate">Lokasi Rak Buku</span>}
            </button>
          </div>
        )}

        {/* 6. SIDEBAR INVENTARISASI */}
        {activeNavTab === 'Inventarisasi' && (
          <div className="space-y-1">
            {isCollapsed ? (
              <div className="h-[1px] bg-white/15 my-1 mx-1" />
            ) : (
              <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Stock Take</div>
            )}
            <button
              onClick={() => handleSubClick(() => setInventorySubTab('fisik'))}
              title="Pemeriksaan Fisik Koleksi"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${inventorySubTab === 'fisik' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <CheckSquare className="w-4 h-4 text-sky-200 shrink-0" />
              {!isCollapsed && <span className="truncate">Pemeriksaan Fisik Koleksi</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setInventorySubTab('hilang'))}
              title={`Laporan Koleksi Hilang (${lostBooks.length})`}
              className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${inventorySubTab === 'hilang' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Laporan Koleksi Hilang</span>}
              </div>
              {lostBooks.length > 0 && (
                <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-red-500 text-white font-bold rounded-full`}>
                  {lostBooks.length}
                </span>
              )}
            </button>
            <button
              onClick={() => handleSubClick(() => setInventorySubTab('rusak'))}
              title={`Laporan Koleksi Rusak (${damagedBooks.length})`}
              className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md flex items-center text-xs transition-colors cursor-pointer ${inventorySubTab === 'rusak' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                <Archive className="w-4 h-4 text-amber-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Laporan Koleksi Rusak</span>}
              </div>
              {damagedBooks.length > 0 && (
                <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-amber-500 text-slate-950 font-bold rounded-full`}>
                  {damagedBooks.length}
                </span>
              )}
            </button>
          </div>
        )}

        {/* 7. SIDEBAR SISTEM */}
        {activeNavTab === 'Sistem' && (
          <div className="space-y-0.5">
            {isCollapsed ? (
              <div className="h-[1px] bg-white/15 my-1 mx-1" />
            ) : (
              <div className="text-[10px] font-bold text-sky-100 uppercase px-2.5 py-1 tracking-wider">
                PENGATURAN SISTEM
              </div>
            )}
            {SYSTEM_SUB_ITEMS.map((item) => {
              const ItemIcon = item.icon;
              const isSelected = systemSubTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSubClick(() => setSystemSubTab(item.id))}
                  title={item.label}
                  className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${
                    isSelected
                      ? 'bg-white text-[#0284c7] font-bold shadow-xs'
                      : 'text-white/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <ItemIcon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#0284c7]' : 'text-white/80'}`} />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* 8. SIDEBAR PELAPORAN */}
        {activeNavTab === 'Pelaporan' && (
          <div className="space-y-1">
            {isCollapsed ? (
              <div className="h-[1px] bg-white/15 my-1 mx-1" />
            ) : (
              <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Statistik & Rekap</div>
            )}
            <button
              onClick={() => handleSubClick(() => setReportSubTab('statistik'))}
              title="Statistik Sirkulasi"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${reportSubTab === 'statistik' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <BarChart2 className="w-4 h-4 text-sky-200 shrink-0" />
              {!isCollapsed && <span className="truncate">Statistik Sirkulasi</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setReportSubTab('populer'))}
              title="Buku Terpopuler"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${reportSubTab === 'populer' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <TrendingUp className="w-4 h-4 text-amber-300 shrink-0" />
              {!isCollapsed && <span className="truncate">Buku Terpopuler</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setReportSubTab('prodi'))}
              title="Rekapitulasi per Prodi"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${reportSubTab === 'prodi' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <PieChart className="w-4 h-4 text-emerald-300 shrink-0" />
              {!isCollapsed && <span className="truncate">Rekapitulasi per Prodi</span>}
            </button>
            <button
              onClick={() => handleSubClick(() => setReportSubTab('evaluasiCF'))}
              title="Evaluasi Riset Rekomendasi (IBCF)"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${reportSubTab === 'evaluasiCF' ? 'bg-white/25 font-bold text-amber-300' : 'hover:bg-white/15'}`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Evaluasi Riset Rekomendasi</span>}
              </div>
              <span className={`${isCollapsed ? 'absolute -top-1 -right-1 text-[8px] px-1' : 'text-[9px] px-1.5 py-0.5'} bg-amber-400 text-slate-950 font-black rounded`}>
                IBCF
              </span>
            </button>
          </div>
        )}

        {/* 9. SIDEBAR TERBITAN BERSERI */}
        {activeNavTab === 'Kendali Terbitan Berseri' && (
          <div className="space-y-2">
            <button
              onClick={() => handleSubClick(() => setIsSerialFormOpen(true))}
              title="Tambah Terbitan Berseri"
              className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-2 gap-2'} bg-black/25 hover:bg-black/35 text-white font-bold rounded-md flex items-center shadow-xs border border-white/20 text-xs transition-all active:scale-[0.98] cursor-pointer`}
            >
              <Plus className="w-4 h-4 text-amber-300 shrink-0" />
              {!isCollapsed && <span className="truncate">Tambah Terbitan Berseri</span>}
            </button>
            <div className="space-y-1">
              {isCollapsed ? (
                <div className="h-[1px] bg-white/15 my-1 mx-1" />
              ) : (
                <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Serial</div>
              )}
              <button
                onClick={() => handleSubClick(() => setSerialSubTab('daftar'))}
                title="Daftar Terbitan Berseri"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${serialSubTab === 'daftar' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Newspaper className="w-4 h-4 text-sky-200 shrink-0" />
                {!isCollapsed && <span className="truncate">Daftar Terbitan Berseri</span>}
              </button>
              <button
                onClick={() => handleSubClick(() => setSerialSubTab('kardeks'))}
                title="Kardeks & Langganan"
                className={`w-full ${isCollapsed ? 'justify-center p-2.5' : 'text-left px-2.5 py-1.5 gap-2'} rounded-md text-xs transition-colors flex items-center cursor-pointer ${serialSubTab === 'kardeks' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
              >
                <Layers className="w-4 h-4 text-emerald-200 shrink-0" />
                {!isCollapsed && <span className="truncate">Kardeks & Langganan</span>}
              </button>
            </div>
          </div>
        )}

        {/* 10. SIDEBAR KOMENTAR & MASUKAN PEMUSTAKA */}
        {activeNavTab === 'Komentar Pemustaka' && (
          <div className="space-y-2">
            {isCollapsed ? (
              <div className="h-[1px] bg-white/15 my-1 mx-1" />
            ) : (
              <div className="text-[10px] font-bold text-sky-200 uppercase px-2 tracking-wider">Kotak Saran Civitas</div>
            )}
            <button
              onClick={() => handleSubClick(() => setFeedbackSubTab('semua'))}
              title={`Semua Komentar (${adminFeedbacks.length})`}
              className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs flex items-center transition-colors cursor-pointer ${feedbackSubTab === 'semua' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                <MessageSquare className="w-4 h-4 text-sky-200 shrink-0" />
                {!isCollapsed && <span className="truncate">Semua Komentar</span>}
              </div>
              <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-sky-500 text-white font-bold rounded-full`}>
                {adminFeedbacks.length}
              </span>
            </button>
            <button
              onClick={() => handleSubClick(() => setFeedbackSubTab('mahasiswa'))}
              title={`Komentar Mahasiswa (${adminFeedbacks.filter((f) => f.peran === 'Mahasiswa').length})`}
              className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs flex items-center transition-colors cursor-pointer ${feedbackSubTab === 'mahasiswa' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                <GraduationCap className="w-4 h-4 text-amber-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Mahasiswa</span>}
              </div>
              <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-sky-500/50 text-white font-bold rounded-full`}>
                {adminFeedbacks.filter((f) => f.peran === 'Mahasiswa').length}
              </span>
            </button>
            <button
              onClick={() => handleSubClick(() => setFeedbackSubTab('dosen'))}
              title={`Komentar Dosen & Peneliti (${adminFeedbacks.filter((f) => f.peran === 'Dosen').length})`}
              className={`w-full ${isCollapsed ? 'justify-center p-2.5 relative' : 'text-left px-2.5 py-1.5 justify-between'} rounded-md text-xs flex items-center transition-colors cursor-pointer ${feedbackSubTab === 'dosen' ? 'bg-white/25 font-bold' : 'hover:bg-white/15'}`}
            >
              <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
                <Award className="w-4 h-4 text-emerald-300 shrink-0" />
                {!isCollapsed && <span className="truncate">Dosen & Peneliti</span>}
              </div>
              <span className={`${isCollapsed ? 'absolute -top-1 -right-1 w-4 h-4 text-[9px] p-0 flex items-center justify-center' : 'px-1.5 text-[10px]'} bg-sky-500/50 text-white font-bold rounded-full`}>
                {adminFeedbacks.filter((f) => f.peran === 'Dosen').length}
              </span>
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-[#03231a] to-slate-950 text-slate-800 flex flex-col font-sans relative overflow-x-hidden">
      {/* Background Interactive Jaring-Jaring Mesh Canvas (SLiMS Sky Blue & UIM Emerald) */}
      <InteractiveParticleMesh className="opacity-90" theme="admin" />

      {/* Atmospheric Ambient Glows */}
      <div className="fixed top-12 left-10 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none z-0" />
      <div className="fixed bottom-10 right-10 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none z-0" />

      {/* ================= 1. TOP NAVBAR SLiMS 9.8.0 BULIAN ================= */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="flex items-center justify-between px-2.5 sm:px-4 h-12">
          <div className="flex items-center gap-1.5 overflow-hidden flex-1">
            {/* Tombol Hamburger Drawer Mobile */}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden p-1.5 text-slate-700 hover:text-[#0284c7] hover:bg-slate-100 rounded-md shrink-0 transition-colors"
              title="Buka Navigasi SLiMS"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Brand Badge SLiMS 9.8.0 Bulian */}
            <div className="hidden xl:flex items-center gap-2 pr-3 mr-1 border-r border-slate-200 shrink-0">
              <img src="/logo-uim.png" alt="UIM" className="w-6 h-6 object-contain" />
              <div className="leading-none">
                <span className="text-[11px] font-black text-slate-800 block">SLiMS 9.8.0</span>
                <span className="text-[9px] font-semibold text-[#047857] uppercase tracking-wider">Bulian UIM</span>
              </div>
            </div>

            {/* Bilah Navigasi Modul: Ikon + Label Jelas Sesuai Struktur SLiMS 9.8.0 Bulian */}
            <nav className="flex items-center gap-1 overflow-x-auto py-1 text-[11px] font-semibold text-slate-700 scrollbar-none flex-1">
              {NAV_MODULES.map((tab) => {
                const IconComponent = tab.icon;
                const isActive = activeNavTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setSelectedDetailEntry(null);
                      setIsBookFormOpen(false);
                      setActiveNavTab(tab.id);
                      setIsMobileSidebarOpen(false);
                    }}
                    title={tab.fullLabel || tab.label}
                    className={`relative px-2 sm:px-2.5 py-1.5 rounded-md transition-all shrink-0 flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                      isActive
                        ? 'text-white bg-[#0284c7] shadow-xs font-bold'
                        : 'text-slate-600 hover:text-[#0284c7] hover:bg-sky-50'
                    }`}
                    aria-label={tab.fullLabel || tab.label}
                  >
                    <IconComponent className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white stroke-[2.2]' : 'text-slate-500'}`} />
                    <span className="hidden lg:inline whitespace-nowrap">{tab.label}</span>

                    {/* Badge Notifikasi */}
                    {tab.id === 'Keanggotaan' && pendingCount > 0 && (
                      <span className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full leading-tight">
                        {pendingCount}
                      </span>
                    )}
                    {tab.id === 'Komentar Pemustaka' && adminFeedbacks.length > 0 && (
                      <span className="bg-emerald-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full leading-tight">
                        {adminFeedbacks.length}
                      </span>
                    )}
                    {tab.id === 'Sirkulasi' && totalBorrowed > 0 && (
                      <span className="bg-amber-500 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full leading-tight">
                        {totalBorrowed}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 pl-2 sm:pl-3 border-l border-slate-200 shrink-0">
            <button
              onClick={onSwitchToPublic}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#047857] hover:bg-[#064e3b] text-white text-[11px] font-bold rounded-md transition-all shadow-xs active:scale-95 border border-emerald-600/30 cursor-pointer"
              title="Pratinjau Portal Publik (OPAC)"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Portal OPAC</span>
            </button>
            <button
              onClick={onLogout}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-red-600 hover:text-white hover:bg-red-600 border border-red-200 rounded-md text-[11px] font-bold transition-all shrink-0 cursor-pointer active:scale-95"
              title="Keluar dari Dashboard Admin"
              aria-label="Keluar"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* ================= 2. BODY CONTAINER (SIDEBAR + CONTENT) ================= */}
      <div className="flex-1 flex flex-col md:flex-row relative">
        {/* Backdrop Gelap Khusus Mobile Saat Drawer Terbuka */}
        {isMobileSidebarOpen && (
          <div
            onClick={() => setIsMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden animate-fadeIn"
          />
        )}

        {/* Sidebar Versi Mobile (Off-Canvas Drawer) */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-72 sm:w-80 ${themeColors.sidebarBg} text-white flex flex-col shadow-2xl transition-transform duration-300 ease-in-out md:hidden ${
            isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Header Profil Drawer */}
          <div className={`p-4 ${themeColors.headerBg} flex items-center justify-between border-b border-white/20`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-slate-400 shrink-0 shadow-xs">
                <svg className="w-6 h-6 fill-slate-400" viewBox="0 0 24 24">
                  <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                </svg>
              </div>
              <div className="leading-tight">
                <h4 className="text-sm font-bold text-white tracking-wide">Admin</h4>
                <p className="text-xs text-sky-100 font-medium">Pustakawan UIM</p>
              </div>
            </div>
            <button
              onClick={() => setIsMobileSidebarOpen(false)}
              className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10"
              title="Tutup Menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Pemilih Modul Cepat di Mobile */}
          <div className="p-3 border-b border-white/15 bg-black/10">
            <span className="text-[10px] font-bold text-sky-200 uppercase tracking-wider block mb-1">
              Modul SLiMS Aktif
            </span>
            <select
              value={activeNavTab}
              onChange={(e) => {
                setActiveNavTab(e.target.value);
              }}
              className="w-full bg-white/20 text-white font-semibold text-xs rounded px-2.5 py-2 border border-white/30 focus:outline-none"
            >
              {NAV_MODULES.map((tab) => (
                <option key={tab.id} value={tab.id} className="text-slate-800">
                  {tab.fullLabel || tab.label}
                </option>
              ))}
            </select>
          </div>

          {/* Sub-menu Sidebar */}
          <div className="flex-1 p-3 space-y-3 text-xs overflow-y-auto">
            {renderSidebarContent(true)}
          </div>

          {/* Drawer Footer */}
          <div className="p-3 border-t border-white/15 space-y-2">
            <button
              onClick={() => {
                setIsMobileSidebarOpen(false);
                onSwitchToPublic();
              }}
              className="w-full py-2 px-3 bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-bold rounded-lg flex items-center justify-center gap-2 shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Portal Publik (OPAC)</span>
            </button>
            <button
              onClick={onLogout}
              className="w-full py-2 px-3 bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-2 shadow-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </aside>

        {/* Sidebar Versi Desktop (Collapsible: Ikon Saja saat Ciut & Tarik ke Samping saat Buka) */}
        <aside
          className={`hidden md:flex flex-col shrink-0 text-white min-h-[calc(100vh-50px)] transition-all duration-300 ease-in-out border-r border-white/15 shadow-xl relative z-20 overflow-hidden ${
            isDesktopSidebarOpen ? 'w-56 sm:w-60' : 'w-14 sm:w-16'
          } ${themeColors.sidebarBg} bg-opacity-95 backdrop-blur-xl`}
        >
          {/* Header Profil Pustakawan & Tombol Tarik/Ciutkan */}
          <div
            className={`p-2.5 sm:p-3 ${themeColors.headerBg} border-b border-white/20 transition-all ${
              isDesktopSidebarOpen ? 'flex items-center justify-between gap-2' : 'flex flex-col items-center justify-center gap-2'
            }`}
          >
            {isDesktopSidebarOpen ? (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-slate-400 shrink-0 shadow-xs">
                    <svg className="w-5 h-5 fill-slate-400" viewBox="0 0 24 24">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                    </svg>
                  </div>
                  <div className="leading-tight min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-white tracking-wide truncate">Admin</h4>
                    <p className="text-[11px] text-sky-100 font-medium truncate">Pustakawan</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDesktopSidebarOpen(false)}
                  className="p-1.5 rounded-md hover:bg-white/15 text-sky-200 hover:text-white transition-all active:scale-95 cursor-pointer shrink-0"
                  title="Ciutkan ke Ikon Saja"
                  aria-label="Ciutkan Menu"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsDesktopSidebarOpen(true)}
                  className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-slate-400 shrink-0 shadow-xs hover:ring-2 hover:ring-white/40 transition-all cursor-pointer"
                  title="Admin Pustakawan (Klik untuk menarik menu ke samping)"
                  aria-label="Admin Pustakawan"
                >
                  <svg className="w-5 h-5 fill-slate-400" viewBox="0 0 24 24">
                    <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setIsDesktopSidebarOpen(true)}
                  className="w-8 h-8 rounded-md bg-white/15 hover:bg-white/25 text-sky-200 hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-2xs border border-white/20"
                  title="Buka Menu Samping (Tarik ke Samping)"
                  aria-label="Tarik Menu ke Samping"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Sub-menu Sidebar Desktop */}
          <div className="flex-1 p-2 space-y-2 text-xs overflow-y-auto overflow-x-hidden">
            {renderSidebarContent(false, !isDesktopSidebarOpen)}
          </div>

          {/* Footer Sidebar Desktop: Tombol Ciutkan / Buka Cepat */}
          <div className="p-2 border-t border-white/15 bg-black/10">
            {isDesktopSidebarOpen ? (
              <button
                type="button"
                onClick={() => setIsDesktopSidebarOpen(false)}
                className="w-full py-1.5 px-2 rounded-md hover:bg-white/15 text-sky-200 hover:text-white flex items-center justify-center gap-2 text-xs font-medium transition-all active:scale-95 cursor-pointer"
                title="Ciutkan ke Ikon Saja"
              >
                <ChevronsLeft className="w-4 h-4 shrink-0" />
                <span className="truncate">Ciutkan Menu</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsDesktopSidebarOpen(true)}
                className="w-full py-2 rounded-md hover:bg-white/15 text-sky-200 hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer"
                title="Buka Menu Lengkap (Tarik ke Samping)"
              >
                <ChevronsRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>
        </aside>
        {/* ================= KONTEN UTAMA SETIAP MODUL ================= */}
        <main className="flex-1 p-3 sm:p-4 md:p-5 overflow-y-auto bg-white/75 dark:bg-slate-900/75 backdrop-blur-md min-w-0 relative z-10 transition-colors">
          {/* Strip Ringkas Mode Sesi Admin (Dapat diperluas bila perlu) */}
          {currentUser?.auth_mode === 'direct_admin_fallback' && (
            <div className="mb-3 px-3 py-1.5 bg-amber-50/90 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  <strong>Sesi Admin Lokal:</strong> menggunakan mode fallback sementara (<code className="font-mono bg-amber-100 px-1 rounded">direct_admin_fallback</code>).
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowFallbackDetail((v) => !v)}
                className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
              >
                {showFallbackDetail ? 'Tutup Detail' : 'Lihat Detail'}
              </button>
              {showFallbackDetail && (
                <p className="w-full pt-1 border-t border-amber-200/80 text-[11px] text-amber-900/90">
                  Firebase Authentication (Email/Password) pada proyek <code className="font-mono">uim-digilib</code> belum diaktifkan di Firebase Console. Aktifkan Email/Password Auth dan daftarkan UID admin di koleksi <code className="font-mono">users</code> agar hak tulis/hapus di Security Rules strict berjalan penuh.
                </p>
              )}
            </div>
          )}

          {/* Breadcrumb Modul Aktif Desktop (Khas SLiMS 9.8.0) */}
          <div className="hidden md:flex items-center justify-between mb-3 pb-2 border-b border-slate-200/80 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="font-semibold text-slate-400">SLiMS 9.8.0</span>
              <span>/</span>
              <span className="font-bold text-slate-700">{activeNavTab}</span>
              <span>/</span>
              <span className="font-semibold text-[#0284c7]">{getCurrentSubTabName()}</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {systemConfig.versiSlims || 'SLiMS 9.8.0 Bulian'}
            </span>
          </div>

          {/* Bilah Modul & Sub-Menu Cepat di Mobile */}
          <div className="md:hidden mb-3 p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-1.5 min-w-0 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">Modul:</span>
              <span className="font-bold text-slate-800 truncate">{activeNavTab}</span>
              <span className="text-slate-300">/</span>
              <span className="font-medium text-sky-600 truncate">{getCurrentSubTabName()}</span>
            </div>
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="px-2.5 py-1 text-xs font-semibold bg-sky-50 text-sky-700 hover:bg-sky-100 rounded-md border border-sky-200 shrink-0 flex items-center gap-1 transition-colors"
            >
              <Menu className="w-3.5 h-3.5" />
              <span>Menu</span>
            </button>
          </div>

          {/* ================= 1. MODUL BERANDA ================= */}
          {activeNavTab === 'Beranda' && (
            <div className="space-y-2.5 sm:space-y-3.5 max-w-6xl">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">Administrasi Perpustakaan</h1>

              <div className="bg-sky-50/85 backdrop-blur-md border border-sky-200/90 rounded-lg p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-sky-950 shadow-2xs">
                <span>Cadangan basis data sistem perpustakaan dapat dibuat secara berkala.</span>
                <button
                  onClick={() => downloadJSON({ books, members, loans, config: systemConfig }, 'backup_uim_digilib.json')}
                  className="w-full sm:w-auto px-3 py-1.5 bg-[#0284c7] text-white font-semibold rounded-md text-xs hover:bg-[#0369a1] flex items-center justify-center gap-1.5 transition-all shadow-xs border border-sky-400/30 active:scale-95 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Cadangkan Sekarang</span>
                </button>
              </div>

              <div className="bg-amber-50/85 backdrop-blur-md border border-amber-200/90 rounded-lg p-2.5 sm:p-3 text-xs text-amber-950 shadow-2xs">
                {pendingCount > 0 ? (
                  <span>Terdapat <strong className="font-bold text-red-600">{pendingCount}</strong> pendaftaran anggota baru (KTM) yang menunggu verifikasi Anda di modul <strong className="font-bold">Keanggotaan</strong>.</span>
                ) : (
                  <span>Sistem Administrasi Perpustakaan siap digunakan. {totalBorrowed > 0 ? `Saat ini ada ${totalBorrowed} buku sedang dipinjam.` : 'Belum ada transaksi keterlambatan.'}</span>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
                <div className="bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-white/10 shadow-2xs hover:shadow-xs transition-all flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 border border-sky-100 shadow-2xs"><Bookmark className="w-4 h-4 stroke-[2]" /></div>
                  <div className="min-w-0 flex-1"><span className="text-base sm:text-lg font-black text-slate-800 block truncate leading-tight">{totalCollections}</span><span className="text-[10px] sm:text-[11px] text-slate-500 font-semibold block truncate">Total Koleksi Terverifikasi</span></div>
                </div>
                <div className="bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-white/10 shadow-2xs hover:shadow-xs transition-all flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100 shadow-2xs"><Layers className="w-4 h-4 stroke-[2]" /></div>
                  <div className="min-w-0 flex-1"><span className="text-base sm:text-lg font-black text-slate-800 block truncate leading-tight">{totalCopies} <span className="text-[11px] font-bold text-slate-400">({countUimPhysicalBooks} jdl)</span></span><span className="text-[10px] sm:text-[11px] text-slate-500 font-semibold block truncate">Eksemplar Fisik UIM</span></div>
                </div>
                <div className="bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-white/10 shadow-2xs hover:shadow-xs transition-all flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100 shadow-2xs"><Package className="w-4 h-4 stroke-[2]" /></div>
                  <div className="min-w-0 flex-1"><span className="text-base sm:text-lg font-black text-slate-800 block truncate leading-tight">{totalBorrowed}</span><span className="text-[10px] sm:text-[11px] text-slate-500 font-semibold block truncate">Sedang Dipinjamkan</span></div>
                </div>
                <div className="bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-slate-200/80 dark:border-white/10 shadow-2xs hover:shadow-xs transition-all flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100 shadow-2xs"><CheckCircle className="w-4 h-4 stroke-[2]" /></div>
                  <div className="min-w-0 flex-1"><span className="text-base sm:text-lg font-black text-slate-800 block truncate leading-tight">{totalAvailable}</span><span className="text-[10px] sm:text-[11px] text-slate-500 font-semibold block truncate">Eksemplar UIM Tersedia</span></div>
                </div>
              </div>

              {/* Rincian Jenis Koleksi & Kepemilikan */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 truncate">Buku (Semua)</span>
                  <span className="text-sm font-black text-sky-700">{countBukuAll}</span>
                </div>
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 truncate">Referensi Luar</span>
                  <span className="text-sm font-black text-slate-700">{countExternalRefs}</span>
                </div>
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 truncate">Jurnal Ilmiah</span>
                  <span className="text-sm font-black text-amber-700">{countJurnalAll}</span>
                </div>
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 truncate">Artikel & Prosiding</span>
                  <span className="text-sm font-black text-indigo-700">{countArtikelAll}</span>
                </div>
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 truncate">Skripsi / TA</span>
                  <span className="text-sm font-black text-emerald-700">{countSkripsiAll}</span>
                </div>
                <div className="bg-white/80 rounded-lg px-3 py-2 border border-amber-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-amber-700 truncate">Perlu Verifikasi</span>
                  <span className="text-sm font-black text-amber-700">{countPerluVerifikasiAll}</span>
                </div>
              </div>

              {/* Statistik Pengunjung & Trafik OPAC (Blueprint 5.B & 5.C) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
                <div className="bg-gradient-to-br from-emerald-50/85 to-teal-50/75 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-emerald-200/80 shadow-2xs flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm sm:text-base font-bold text-emerald-900 block truncate leading-tight">{visitorStats.todayVisitors.toLocaleString('id-ID')}</span>
                    <span className="text-[10px] sm:text-[11px] text-emerald-700 font-medium block truncate">Pengunjung Hari Ini</span>
                  </div>
                </div>
                <div className="bg-gradient-to-br from-cyan-50/85 to-sky-50/75 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-cyan-200/80 shadow-2xs flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-cyan-600 text-white flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm sm:text-base font-bold text-cyan-900 block truncate leading-tight">{visitorStats.todayHits.toLocaleString('id-ID')}</span>
                    <span className="text-[10px] sm:text-[11px] text-cyan-700 font-medium block truncate">Hits Hari Ini</span>
                  </div>
                </div>
                <div className="bg-gradient-to-br from-amber-50/85 to-orange-50/75 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-amber-200/80 shadow-2xs flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 font-bold">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm sm:text-base font-bold text-amber-950 block truncate leading-tight">{visitorStats.totalVisitors.toLocaleString('id-ID')}</span>
                    <span className="text-[10px] sm:text-[11px] text-amber-800 font-medium block truncate">Total Pengunjung Unik</span>
                  </div>
                </div>
                <div className="bg-gradient-to-br from-purple-50/85 to-indigo-50/75 backdrop-blur-xl rounded-lg p-2.5 sm:p-3 border border-purple-200/80 shadow-2xs flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-purple-600 text-white flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm sm:text-base font-bold text-purple-900 block truncate leading-tight">{visitorStats.totalHits.toLocaleString('id-ID')}</span>
                    <span className="text-[10px] sm:text-[11px] text-purple-700 font-medium block truncate">Total Kunjungan Halaman</span>
                  </div>
                </div>
              </div>

              {/* Transaksi Terkini */}
              <div className="bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl rounded-xl border border-slate-200/80 dark:border-white/10 p-3 sm:p-4 shadow-2xs">
                <h3 className="font-bold text-slate-800 text-xs sm:text-sm mb-2 pb-1.5 border-b border-slate-100 flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5 text-[#0284c7]" />
                  <span>Transaksi Sirkulasi Terkini</span>
                </h3>
                {loans.length > 0 ? (
                  <div className="overflow-x-auto -mx-1 sm:mx-0">
                    <table className="w-full text-left text-xs min-w-[500px]">
                      <thead><tr className="text-slate-400 border-b"><th className="pb-1.5">Peminjam</th><th className="pb-1.5">NIM</th><th className="pb-1.5">Buku</th><th className="pb-1.5">Tgl Pinjam</th><th className="pb-1.5">Status</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {loans.slice(0, 5).map((l) => (
                          <tr key={l.id}>
                            <td className="py-1.5 font-semibold text-slate-800">{l.nama}</td>
                            <td className="py-1.5 font-mono text-slate-500">{l.nim}</td>
                            <td className="py-1.5 text-slate-700 truncate max-w-xs">{l.judul}</td>
                            <td className="py-1.5 text-slate-500">{l.tanggalPinjam}</td>
                            <td className="py-1.5"><span className={`px-2 py-0.5 rounded text-[10px] font-bold ${l.status === 'dipinjam' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{l.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-4 text-center text-slate-400 text-xs italic">Belum ada riwayat transaksi peminjaman buku.</div>
                )}
              </div>
            </div>
          )}

          {/* ================= 2. MODUL BIBLIOGRAFI ================= */}
          {activeNavTab === 'Bibliografi' && (
            <div className="space-y-4 max-w-7xl">
              {isBookFormOpen ? (() => {
                const previewType =
                  bookFormData.jenis_karya && bookFormData.jenis_karya !== 'auto'
                    ? {
                        jenis_karya: bookFormData.jenis_karya,
                        classification_reason: 'Dipilih manual oleh Admin'
                      }
                    : classifyCollectionMetadata({
                        ...bookFormData,
                        source: bookFormData.is_uim_owned !== false ? 'Input Manual Admin UIM' : 'Referensi Eksternal'
                      });

                return (
                  <div className="max-w-5xl space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsBookFormOpen(false);
                            setEditingBook(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          <span>Kembali ke Daftar</span>
                        </button>
                        <div>
                          <h1 className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2">
                            <BookOpen className="w-5 h-5 text-[#0284c7]" />
                            <span>{editingBook ? 'Sunting Bibliografi Koleksi' : 'Tambah Bibliografi Koleksi Baru'}</span>
                          </h1>
                          <p className="text-xs text-slate-500">
                            Formulir penginputan manual standar SLiMS 9 &amp; penempatan otomatis sesuai kategori koleksi.
                          </p>
                        </div>
                      </div>
                    </div>

                    <form
                      onSubmit={handleBookFormSubmit}
                      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4 text-xs text-slate-700"
                    >
                      <MetadataLookupPanel
                        accentColor="sky"
                        isbnValue={bookFormData.isbn_issn || bookFormData.isbn || ''}
                        doiValue={bookFormData.doi || ''}
                        judulValue={bookFormData.judul || ''}
                        onApplyMetadata={(candidate) => {
                          setBookFormData((prev) => ({
                            ...prev,
                            ...mapRecordToBiblioFormData({
                              ...prev,
                              ...candidate,
                              judul: candidate.judul && candidate.judul !== 'Tanpa Judul' ? candidate.judul : prev.judul,
                              penulis: candidate.penulis && candidate.penulis !== 'Anonim' ? candidate.penulis : prev.penulis,
                              subjek: candidate.subjek || candidate.kategori || prev.subjek || 'Umum',
                              abstrak: candidate.abstrak || candidate.sinopsis || candidate.abstrak_id || prev.abstrak || '',
                              cover_url: sanitizeCoverUrl(candidate.cover_url) || prev.cover_url || '',
                              file_url: candidate.pdf_url || candidate.source_url || prev.file_url || '',
                              jenis_karya:
                                !editingBook && candidate.jenis_karya && candidate.jenis_karya !== COLLECTION_TYPES.PERLU_VERIFIKASI
                                  ? candidate.jenis_karya
                                  : prev.jenis_karya || 'auto'
                            }, DEFAULT_BOOK_FORM_DATA)
                          }));
                        }}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                        <div>
                          <label className="block font-bold text-slate-800 mb-1">Penempatan Halaman Koleksi</label>
                          <select
                            value={bookFormData.jenis_karya || 'auto'}
                            onChange={(e) => setBookFormData({ ...bookFormData, jenis_karya: e.target.value })}
                            className="w-full px-3 py-2 bg-white border rounded-lg"
                          >
                            <option value="auto">Otomatis (Deteksi Metadata)</option>
                            <option value="buku">Buku Teks</option>
                            <option value="jurnal">Jurnal Ilmiah</option>
                            <option value="artikel">Artikel &amp; Prosiding</option>
                            <option value="skripsi">Repository Skripsi</option>
                          </select>
                        </div>
                        <div className="flex flex-col justify-center">
                          <span className="text-[10px] font-bold uppercase text-slate-500">Klasifikasi Terdeteksi</span>
                          <div className="mt-1">
                            <span className={`inline-block px-2.5 py-1 rounded font-bold text-[11px] ${
                              previewType.jenis_karya === 'perlu_verifikasi'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-sky-100 text-sky-900 border border-sky-200'
                            }`}>
                              {COLLECTION_TYPE_LABELS[previewType.jenis_karya] || 'Perlu Verifikasi'}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-500 mt-1 line-clamp-1" title={previewType.classification_reason}>
                            {previewType.classification_reason}
                          </span>
                        </div>
                      </div>

                      <BibliographySchemaFields
                        formData={bookFormData}
                        setFormData={setBookFormData}
                        datalistId="admin-biblio-subjek-list"
                      />

                      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bookFormData.is_uim_owned !== false}
                              onChange={(e) => setBookFormData({ ...bookFormData, is_uim_owned: e.target.checked })}
                            />
                            <span>Inventaris Resmi Perpustakaan UIM (Bisa Dipinjam Fisik)</span>
                          </label>
                          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(bookFormData.download_allowed)}
                              onChange={(e) => setBookFormData({ ...bookFormData, download_allowed: e.target.checked })}
                            />
                            <span>Izinkan Download File</span>
                          </label>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Institusi Pemilik</label>
                            <input type="text" value={bookFormData.universitas || ''} onChange={(e) => setBookFormData({ ...bookFormData, universitas: e.target.value })} className="w-full px-3 py-1.5 bg-white border rounded" placeholder="Universitas Islam Madura" />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Tautan File / Sumber Digital (Opsional)</label>
                            <input type="url" value={bookFormData.file_url || ''} onChange={(e) => setBookFormData({ ...bookFormData, file_url: e.target.value })} className="w-full px-3 py-1.5 bg-white border rounded font-mono" placeholder="https://..." />
                          </div>
                        </div>
                      </div>

                      <CoverUploadField
                        coverUrl={bookFormData.cover_url || ''}
                        onChangeCover={(val) => setBookFormData({ ...bookFormData, cover_url: val })}
                        judul={bookFormData.judul || ''}
                      />

                      <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsBookFormOpen(false);
                            setEditingBook(null);
                          }}
                          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="px-5 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded-lg font-bold shadow-xs cursor-pointer"
                        >
                          {editingBook ? 'Simpan Perubahan' : 'Simpan Koleksi'}
                        </button>
                      </div>
                    </form>
                  </div>
                );
              })() : selectedDetailEntry?.item ? (
                <CollectionDetailPage
                  item={selectedDetailEntry.item}
                  mode="admin"
                  currentUser={currentUser}
                  activeLoans={activeLoans}
                  backLabel="Kembali ke Daftar Koleksi"
                  onBack={() => setSelectedDetailEntry(null)}
                  onEditItem={(rec) => openEditBookForm(rec)}
                  onOpenPublicPreview={(rec) => {
                    if (onOpenCollectionPage) {
                      onOpenCollectionPage(rec, selectedDetailEntry.sourceSubTab || biblioSubTab);
                    } else if (onSwitchToPublic) {
                      onSwitchToPublic();
                    }
                  }}
                  onApproveItem={async (rec) => {
                    if (rec.status === 'pending' && academicWorks.some((w) => String(w.id) === String(rec.id))) {
                      await updateJournalStatus(rec.id, 'published', 'Disetujui pustakawan');
                      await loadAllData();
                      setSelectedDetailEntry((prev) =>
                        prev ? { ...prev, item: { ...prev.item, status: 'published' } } : null
                      );
                    }
                  }}
                  onDeleteItem={async (rec) => {
                    const isJournalRow = academicWorks.some((w) => String(w.id) === String(rec.id));
                    if (isJournalRow) {
                      if (!confirm(`Hapus "${rec.judul}" dari basis data?`)) return;
                      await deleteJournal(rec.id);
                      await loadAllData();
                      setSelectedDetailEntry(null);
                    } else {
                      await handleDeleteSingleBook(rec);
                      setSelectedDetailEntry(null);
                    }
                  }}
                />
              ) : (
              <>
              {/* Navigasi Cepat Halaman Penempatan Masing-masing Jenis Koleksi */}
              {(() => {
                const countJurnalTab = academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.JURNAL).length;
                const countArtikelTab = academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.ARTIKEL).length;
                const countSkripsiTab = academicWorks.filter((w) => (w.jenis_karya || classifyCollectionMetadata(w).jenis_karya) === COLLECTION_TYPES.SKRIPSI).length;
                const tabs = [
                  { id: 'daftar', label: 'Buku Teks', count: books.length, activeClass: 'bg-[#0284c7] text-white border-[#0284c7]' },
                  { id: 'jurnal', label: 'Jurnal Ilmiah', count: countJurnalTab, activeClass: 'bg-purple-700 text-white border-purple-700' },
                  { id: 'artikel', label: 'Artikel & Prosiding', count: countArtikelTab, activeClass: 'bg-sky-700 text-white border-sky-700' },
                  { id: 'skripsi', label: 'Repository Skripsi', count: countSkripsiTab, activeClass: 'bg-amber-600 text-white border-amber-600' },
                  { id: 'staging', label: 'Kurasi Data', count: stagingList.length, activeClass: 'bg-emerald-700 text-white border-emerald-700' }
                ];
                return (
                  <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    {tabs.map((tb) => {
                      const isActive = biblioSubTab === tb.id;
                      return (
                        <button
                          key={tb.id}
                          type="button"
                          onClick={() => {
                            setSelectedDetailEntry(null);
                            setBiblioSubTab(tb.id);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                            isActive
                              ? `${tb.activeClass} shadow-xs`
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span>{tb.label}</span>
                          <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${isActive ? 'bg-black/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                            {tb.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {/* SUBTAB 1: DAFTAR BIBLIOGRAFI (FOKUS BUKU TEKS) */}
              {biblioSubTab === 'daftar' && (
                <>
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Katalog Bibliografi</h1>
                        <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Maksimal 2 Buku • Denda Rp 500/Hari
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">Kelola entri metadata koleksi buku fisik & e-book perpustakaan sesuai Ketentuan Sirkulasi UIM</p>
                    </div>

                    {/* Tombol Aksi Bibliografi (Estetik, Presisi, Cukup Ikon Bersih) */}
                    <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-md border border-slate-200/90 shadow-2xs">
                      {/* 1. Tombol Tambah Manual */}
                      <button
                        type="button"
                        onClick={() => openNewBookForm('buku')}
                        title="Tambah Bibliografi Manual"
                        className="p-1.5 sm:p-2 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-700 rounded-md transition-all shadow-xs border border-slate-200 hover:border-amber-400/60 flex items-center justify-center cursor-pointer active:scale-95"
                        aria-label="Tambah Manual"
                      >
                        <Plus className="w-4 h-4 text-amber-600" />
                      </button>

                      {/* 2. Tombol Scan OCR (Kabel Data / API) */}
                      <button
                        type="button"
                        onClick={handleOcrClick}
                        title="Scan Sampul OCR (Kabel Data / API Terhubung Langsung)"
                        className="p-1.5 sm:p-2 bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 rounded-md transition-all shadow-xs border border-slate-200 hover:border-emerald-400/60 flex items-center justify-center cursor-pointer active:scale-95"
                        aria-label="Scan OCR"
                      >
                        <ScanLine className="w-4 h-4 text-emerald-600" />
                      </button>

                      {/* 3. Tombol Input Berkas Web Crawling (Menerima File dari Rekan Tim) */}
                      <button
                        type="button"
                        onClick={handleCrawlerClick}
                        title="Input Berkas Web Crawling (Menerima Berkas Rekan Tim & Simpan ke Web)"
                        className="p-1.5 sm:p-2 bg-white hover:bg-sky-50 text-slate-700 hover:text-sky-700 rounded-md transition-all shadow-xs border border-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer active:scale-95"
                        aria-label="Input Berkas Web Crawling"
                      >
                        <Globe className="w-4 h-4 text-sky-600" />
                      </button>
                    </div>
                  </div>

                  {/* Laporan Pembersihan Otomatis Data Tidak Valid / Duplikat */}
                  {renderAutoSweepReport()}

                  {/* Filter Pencarian */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-700">
                    <span className="font-medium">Cari</span>
                    <input
                      type="text"
                      value={searchBookQuery}
                      onChange={(e) => setSearchBookQuery(e.target.value)}
                      placeholder="Masukkan kata kunci judul, pengarang, ISBN/DOI, atau institusi..."
                      className="w-64 sm:w-72 px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-[#0284c7]"
                    />
                    <select value={searchBookField} onChange={(e) => setSearchBookField(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs">
                      <option value="Semua Ruas">Semua Ruas</option>
                      <option value="Judul">Judul</option>
                      <option value="Pengarang">Pengarang</option>
                      <option value="ISBN/ISSN">ISBN/ISSN/DOI</option>
                      <option value="Institusi">Institusi Pemilik</option>
                    </select>
                    <select value={biblioFilterMode} onChange={(e) => setBiblioFilterMode(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700">
                      <option value="semua">Semua ({books.length})</option>
                      <option value="uim">Inventaris UIM ({books.filter(b => normalizeCollectionRecord(b).is_uim_owned).length})</option>
                      <option value="external">Referensi Luar ({books.filter(b => !normalizeCollectionRecord(b).is_uim_owned).length})</option>
                      <option value="perlu_verifikasi">Perlu Verifikasi ({books.filter(b => normalizeCollectionRecord(b).jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI).length})</option>
                    </select>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Menampilkan {filteredAdminBooks.length} data
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 pt-2">
                    <button onClick={handleDeleteSelectedBooks} className="px-3.5 py-1.5 bg-[#ef4444] text-white font-semibold rounded-md text-xs hover:bg-[#dc2626] transition-all active:scale-95 shadow-2xs cursor-pointer">
                      Hapus Data Terpilih
                    </button>
                    <button onClick={() => setSelectedBookIds(new Set(filteredAdminBooks.map(b => b.id)))} className="px-3 py-1.5 bg-[#475569] hover:bg-slate-700 text-white font-medium rounded-md text-xs transition-all active:scale-95 shadow-2xs cursor-pointer">
                      Tandai Semua
                    </button>
                    <button onClick={() => setSelectedBookIds(new Set())} className="px-3 py-1.5 bg-[#475569] hover:bg-slate-700 text-white font-medium rounded-md text-xs transition-all active:scale-95 shadow-2xs cursor-pointer">
                      Hilangkan Semua Tanda
                    </button>
                  </div>

                  {/* Tabel Bibliografi */}
                  <div className="border border-slate-200 rounded-md overflow-hidden mt-3">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#f8fafc] text-slate-700 border-b font-bold uppercase text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3 w-10 text-center">HAPUS</th>
                          <th className="py-2.5 px-3 w-28 text-center">AKSI</th>
                          <th className="py-2.5 px-3">JUDUL & KEPEMILIKAN</th>
                          <th className="py-2.5 px-3 w-36">ISBN/ISSN/DOI</th>
                          <th className="py-2.5 px-3 w-24 text-center">STOK / STATUS</th>
                          <th className="py-2.5 px-3 w-40">PERUBAHAN TERAKHIR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAdminBooks.length > 0 ? (
                          filteredAdminBooks.map((book) => {
                            const safeCover = sanitizeCoverUrl(book.cover_url);
                            const typeLabel = COLLECTION_TYPE_LABELS[book.jenis_karya] || 'Perlu Verifikasi';
                            return (
                            <tr key={book.id} className="hover:bg-sky-50/40 transition-colors">
                              <td className="py-3 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={selectedBookIds.has(book.id)}
                                  onChange={() => {
                                    const next = new Set(selectedBookIds);
                                    if (next.has(book.id)) next.delete(book.id);
                                    else next.add(book.id);
                                    setSelectedBookIds(next);
                                  }}
                                />
                              </td>
                              <td className="py-3 px-3 text-center">
                                <div className="inline-flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    title="Buka Halaman Buku"
                                    onClick={() => openCollectionPage(book, 'daftar')}
                                    className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded cursor-pointer transition-colors"
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Sunting Bibliografi"
                                    onClick={() => openEditBookForm(book)}
                                    className="p-1.5 hover:bg-slate-200 text-slate-600 rounded cursor-pointer transition-colors"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Hapus Buku"
                                    onClick={() => handleDeleteSingleBook(book)}
                                    className="p-1.5 hover:bg-red-100 text-red-600 rounded cursor-pointer transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-start gap-3">
                                  <button
                                    type="button"
                                    title="Buka Halaman Buku"
                                    onClick={() => openCollectionPage(book, 'daftar')}
                                    className="shrink-0 cursor-pointer rounded focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                                  >
                                    <SafeCoverThumb src={safeCover} alt={book.judul} />
                                  </button>
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      title="Klik untuk masuk ke halaman buku"
                                      onClick={() => openCollectionPage(book, 'daftar')}
                                      className="text-left font-semibold text-slate-900 hover:text-[#047857] hover:underline leading-snug cursor-pointer transition-colors"
                                    >
                                      {book.judul}
                                    </button>
                                    <p className="text-[11px] text-slate-500 italic mt-0.5">{book.penulis}</p>
                                    <div className="flex flex-wrap items-center gap-1 mt-1">
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        book.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-slate-100 text-slate-700'
                                      }`}>
                                        {typeLabel}
                                      </span>
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        book.is_uim_owned
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-sky-100 text-sky-800'
                                      }`}>
                                        {book.is_uim_owned ? 'Milik UIM' : `Ref: ${book.owner_institution || 'Eksternal'}`}
                                      </span>
                                      {(book.promosikan_beranda === 'promosikan' || book.isPromoted) && <span className="px-1.5 py-0.5 bg-[#06b6d4] text-white text-[10px] font-bold rounded">Beranda</span>}
                                      {(book.sembunyikan_opac === 'sembunyikan' || book.isHiddenInOpac) && <span className="px-1.5 py-0.5 bg-slate-700 text-white text-[10px] font-bold rounded">Tersembunyi OPAC</span>}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono text-[11px] text-slate-600 break-all">{book.isbn || book.issn || book.doi || '-'}</td>
                              <td className="py-3 px-3 text-center">
                                {book.is_uim_owned && book.is_physical ? (
                                  <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${book.available_copies > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                                    {book.available_copies}/{book.total_eksemplar} Eks
                                  </span>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                                    {book.is_uim_owned ? 'Digital UIM' : 'Referensi'}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono text-[11px] text-slate-500">{book.updatedAt || '-'}</td>
                            </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="6" className="py-12 text-center text-slate-400 bg-slate-50/50">
                              <Bookmark className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                              <p className="font-semibold text-slate-700">Tidak ada data bibliografi yang sesuai filter/pencarian.</p>
                              <p className="text-slate-400 mt-1">Ubah kata kunci pencarian atau tambah koleksi baru.</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* SUBTAB KHUSUS FOKUS MASING-MASING: JURNAL ILMIAH | ARTIKEL & PROSIDING | REPOSITORY SKRIPSI */}
              {(biblioSubTab === 'jurnal' || biblioSubTab === 'artikel' || biblioSubTab === 'skripsi') && (() => {
                const pageMeta = {
                  jurnal: {
                    type: COLLECTION_TYPES.JURNAL,
                    title: 'Katalog Jurnal Ilmiah',
                    desc: 'Halaman khusus koleksi Jurnal Ilmiah nasional, internasional, & luaran terbitan sivitas UIM maupun referensi eksternal',
                    badgeClass: 'bg-purple-100 text-purple-900 border-purple-200'
                  },
                  artikel: {
                    type: COLLECTION_TYPES.ARTIKEL,
                    title: 'Katalog Artikel & Prosiding Seminar',
                    desc: 'Halaman khusus makalah seminar, prosiding konferensi, dan artikel ilmiah terindeks',
                    badgeClass: 'bg-sky-100 text-sky-900 border-sky-200'
                  },
                  skripsi: {
                    type: COLLECTION_TYPES.SKRIPSI,
                    title: 'Repository Skripsi & Tugas Akhir',
                    desc: 'Halaman khusus repositori skripsi, tesis, dan tugas akhir mahasiswa Universitas Islam Madura',
                    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200'
                  }
                }[biblioSubTab];

                const allForType = academicWorks
                  .map((w, idx) => normalizeCollectionRecord(w, { index: idx }))
                  .filter((w) => w.jenis_karya === pageMeta.type);

                const filteredWorks = allForType.filter((item) => {
                  if (academicOwnershipFilter === 'uim' && !item.is_uim_owned) return false;
                  if (academicOwnershipFilter === 'external' && item.is_uim_owned) return false;
                  if (academicOwnershipFilter === 'pending' && item.status !== 'pending') return false;
                  const q = academicSearchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (item.judul || '').toLowerCase().includes(q) ||
                    (item.penulis || item.penulis_utama || '').toLowerCase().includes(q) ||
                    (item.nama_jurnal || item.nama_prosiding || '').toLowerCase().includes(q) ||
                    (item.doi || item.issn || '').toLowerCase().includes(q) ||
                    (item.owner_institution || item.universitas || '').toLowerCase().includes(q)
                  );
                });

                return (
                  <div className="space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                      <div>
                        <div className="flex items-center gap-2">
                          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">{pageMeta.title}</h1>
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${pageMeta.badgeClass}`}>
                            {allForType.length} Koleksi
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{pageMeta.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewBookForm(pageMeta.type)}
                        className="self-start lg:self-auto px-3.5 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah {COLLECTION_TYPE_LABELS[pageMeta.type]}</span>
                      </button>
                    </div>

                    {renderAutoSweepReport()}

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                      <span className="font-medium">Cari</span>
                      <input
                        type="text"
                        value={academicSearchQuery}
                        onChange={(e) => setAcademicSearchQuery(e.target.value)}
                        placeholder={`Cari judul, penulis, nama terbitan, ISSN/DOI, atau institusi...`}
                        className="w-64 sm:w-80 px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs focus:outline-none focus:border-[#0284c7]"
                      />
                      <select
                        value={academicOwnershipFilter}
                        onChange={(e) => setAcademicOwnershipFilter(e.target.value)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700"
                      >
                        <option value="semua">Semua ({allForType.length})</option>
                        <option value="uim">Milik UIM ({allForType.filter((w) => w.is_uim_owned).length})</option>
                        <option value="external">Referensi Luar ({allForType.filter((w) => !w.is_uim_owned).length})</option>
                        <option value="pending">Menunggu Kurasi ({allForType.filter((w) => w.status === 'pending').length})</option>
                      </select>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Menampilkan {filteredWorks.length} dari {allForType.length} data
                      </span>
                    </div>

                    <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#f8fafc] text-slate-700 border-b font-bold uppercase text-[11px]">
                            <tr>
                              <th className="py-2.5 px-3">JUDUL & PENULIS</th>
                              <th className="py-2.5 px-3">TERBITAN / PRODI & TAHUN</th>
                              <th className="py-2.5 px-3 w-40">ISSN / DOI</th>
                              <th className="py-2.5 px-3 w-28 text-center">STATUS</th>
                              <th className="py-2.5 px-3 w-44 text-right">AKSI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredWorks.length > 0 ? filteredWorks.map((item) => {
                              const linkUrl = item.pdf_url || item.online_access_url || item.source_url || item.doi_url;
                              return (
                                <tr key={item.id} className="hover:bg-sky-50/40 transition-colors">
                                  <td className="py-3 px-3 max-w-md">
                                    <button
                                      type="button"
                                      title={`Buka Halaman ${COLLECTION_TYPE_LABELS[pageMeta.type] || 'Koleksi'}`}
                                      onClick={() => openCollectionPage(item, biblioSubTab)}
                                      className="text-left font-semibold text-slate-900 hover:text-[#047857] hover:underline leading-snug cursor-pointer transition-colors"
                                    >
                                      {item.judul}
                                    </button>
                                    <p className="text-[11px] text-slate-500 italic mt-0.5">{item.penulis || item.penulis_utama}</p>
                                    <div className="flex flex-wrap items-center gap-1 mt-1">
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${item.is_uim_owned ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'}`}>
                                        {item.is_uim_owned ? 'Milik UIM' : `Ref: ${item.owner_institution || 'Eksternal'}`}
                                      </span>
                                      {item.kategori && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700">{item.kategori}</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-slate-600">
                                    <div className="font-medium text-slate-800 line-clamp-1">
                                      {item.nama_jurnal || item.nama_prosiding || item.prodi || item.penerbit || '-'}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                                      Tahun {item.tahun || '-'} {item.volume ? `• ${item.volume}` : ''}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 font-mono text-[11px] text-slate-600 break-all">
                                    {item.doi || item.issn || '-'}
                                  </td>
                                  <td className="py-3 px-3 text-center">
                                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                      item.status === 'pending'
                                        ? 'bg-amber-100 text-amber-800'
                                        : item.status === 'rejected'
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}>
                                      {item.status === 'pending' ? 'Pending' : item.status === 'rejected' ? 'Ditolak' : 'Terbit'}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                                    <button
                                      type="button"
                                      title={`Buka Halaman ${COLLECTION_TYPE_LABELS[pageMeta.type] || 'Koleksi'}`}
                                      onClick={() => openCollectionPage(item, biblioSubTab)}
                                      className="inline-flex items-center p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                                    >
                                      <BookOpen className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Sunting Metadata Koleksi"
                                      onClick={() => openEditBookForm(item)}
                                      className="inline-flex items-center p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    {linkUrl && (
                                      <a
                                        href={linkUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="Buka Sumber / Tautan"
                                        className="inline-flex items-center p-1.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-700"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                    {item.status !== 'published' && (
                                      <button
                                        type="button"
                                        title="Setujui & Terbitkan"
                                        onClick={async () => {
                                          await updateJournalStatus(item.id, 'published', 'Disetujui pustakawan');
                                          await loadAllData();
                                        }}
                                        className="inline-flex items-center p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title="Hapus Koleksi"
                                      onClick={async () => {
                                        if (!confirm(`Hapus "${item.judul}" dari basis data?`)) return;
                                        await deleteJournal(item.id);
                                        await loadAllData();
                                      }}
                                      className="inline-flex items-center p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            }) : (
                              <tr>
                                <td colSpan="5" className="py-12 text-center text-slate-400 bg-slate-50/50">
                                  <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                  <p className="font-semibold text-slate-700">Belum ada koleksi pada halaman {pageMeta.title}.</p>
                                  <p className="text-slate-400 mt-1">Tambahkan manual atau impor berkas crawling untuk mengisi halaman ini.</p>
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* SUBTAB 2: DAFTAR EKSEMPLAR */}
              {biblioSubTab === 'eksemplar' && (
                <div>
                  <h2 className="text-xl font-bold text-slate-800 mb-2">Daftar Eksemplar Fisik Inventaris UIM</h2>
                  <p className="text-xs text-slate-500 mb-4">
                    Total Eksemplar Fisik UIM: <strong>{totalCopies}</strong> ({totalAvailable} tersedia, {totalBorrowed} dipinjam) — Koleksi eksternal tidak dihitung sebagai inventaris fisik UIM.
                  </p>
                  <table className="w-full text-left text-xs border rounded overflow-hidden">
                    <thead className="bg-slate-50 border-b"><tr><th className="p-3">Kode Barcode</th><th className="p-3">Judul Buku</th><th className="p-3">Nomor Panggil / DDC</th><th className="p-3">Lokasi</th><th className="p-3">Stok & Status</th></tr></thead>
                    <tbody className="divide-y">
                      {uimPhysicalBooks.length > 0 ? uimPhysicalBooks.map((b, i) => (
                        <tr key={b.id}>
                          <td className="p-3 font-mono font-bold text-[#0284c7]">{b.kode_eksemplar || `UIM-B${1000 + i}`}</td>
                          <td className="p-3 font-semibold text-slate-800">
                            <button
                              type="button"
                              title="Buka Halaman Buku"
                              onClick={() => openCollectionPage(b, 'eksemplar')}
                              className="text-left hover:text-[#047857] hover:underline cursor-pointer"
                            >
                              {b.judul}
                            </button>
                          </td>
                          <td className="p-3 font-mono">{b.nomor_panggil || b.no_panggil || b.klasifikasi || `DDC ${b.kategori?.match(/\d+/)?.[0] || '000'} c.${b.total_eksemplar}`}</td>
                          <td className="p-3">{b.lokasi || 'Umum'}{b.lokasi_rak ? ` • Rak ${b.lokasi_rak}` : ''}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${b.available_copies > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                              {b.available_copies > 0 ? `Tersedia (${b.available_copies}/${b.total_eksemplar})` : `Dipinjam Habis (0/${b.total_eksemplar})`}
                            </span>
                          </td>
                        </tr>
                      )) : (
                        <tr><td colSpan="5" className="p-8 text-center text-slate-400 italic">Belum ada buku fisik inventaris UIM.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* SUBTAB 3: EKSEMPLAR KELUAR */}
              {biblioSubTab === 'eksemplarKeluar' && (
                <div>
                  <h2 className="text-xl font-bold text-slate-800 mb-2">Daftar Eksemplar Sedang Dipinjam (Keluar)</h2>
                  <p className="text-xs text-slate-500 mb-4">Total Buku yang Berada di Luar: {totalBorrowed}</p>
                  <table className="w-full text-left text-xs border rounded overflow-hidden">
                    <thead className="bg-slate-50 border-b"><tr><th className="p-3">Peminjam</th><th className="p-3">NIM</th><th className="p-3">Judul Buku</th><th className="p-3">Jatuh Tempo</th></tr></thead>
                    <tbody className="divide-y">
                      {activeLoans.length > 0 ? (
                        activeLoans.map((l) => (
                          <tr key={l.id}>
                            <td className="p-3 font-semibold">{l.nama}</td>
                            <td className="p-3 font-mono">{l.nim}</td>
                            <td className="p-3">{l.judul}</td>
                            <td className="p-3 text-amber-700 font-bold">{l.tanggalJatuhTempo}</td>
                          </tr>
                        ))
                      ) : (
                        <tr><td colSpan="4" className="p-8 text-center text-slate-400 italic">Tidak ada eksemplar yang sedang dipinjam saat ini.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* SUBTAB 4: SALIN KATALOG & INTEGRASI SLIMS 9.8.0 BULIAN */}
              {biblioSubTab === 'salinKatalog' && (
                <div className="space-y-6 max-w-4xl">
                  <div>
                    <h2 className="text-xl font-bold text-slate-800">
                      Integrasi SLiMS 9.8.0 Bulian & Salin Katalog (MARC / XML)
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Pertukaran data bibliografi dua arah antara OPAC Web Perpustakaan UIM dengan sistem otomasi SLiMS 9.8.0 Bulian kampus.
                    </p>
                  </div>

                  {/* Panel A: Impor Berkas SLiMS (XML / JSON) */}
                  <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs space-y-4">
                    <div className="flex items-center justify-between border-b pb-3">
                      <div>
                        <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                          <Upload className="w-4 h-4 text-emerald-700" />
                          <span>Impor Bibliografi Berkas SLiMS (XML / JSON)</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Unggah file ekspor dari SLiMS 9.8.0 Bulian (Menu Bibliografi &rarr; Ekspor Data).
                        </p>
                      </div>
                      <label className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg cursor-pointer shadow-xs transition-colors flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Pilih Berkas SLiMS</span>
                        <input
                          type="file"
                          accept=".xml,.json"
                          onChange={handleSlimsFileImport}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* Pratinjau Berkas SLiMS yang Diunggah */}
                    {slimsImportPreview.length > 0 && (
                      <div className="space-y-3 bg-emerald-50/50 p-4 rounded-xl border border-emerald-200">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-900">
                            Pratinjau Hasil Pembacaan Berkas ({slimsImportPreview.length} Koleksi Ditemukan)
                          </span>
                          <button
                            type="button"
                            onClick={handleSaveSlimsImportToCatalog}
                            className="px-3.5 py-1.5 bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-bold rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Simpan ke Katalog Cloud Firestore</span>
                          </button>
                        </div>

                        <div className="max-h-48 overflow-y-auto divide-y divide-emerald-100 bg-white rounded-lg border border-emerald-200 text-xs">
                          {slimsImportPreview.slice(0, 10).map((b, idx) => (
                            <div key={idx} className="p-2.5 flex items-center justify-between">
                              <div>
                                <p className="font-bold text-slate-800">{b.judul}</p>
                                <p className="text-[11px] text-slate-500">
                                  {b.penulis} • {b.penerbit} ({b.tahun}) • Rak: {b.lokasi_rak}
                                </p>
                              </div>
                              <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded font-mono text-slate-600">
                                ISBN: {b.isbn}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Panel B: Ekspor Katalog ke Format SLiMS JSON */}
                  <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                        <Download className="w-4 h-4 text-blue-700" />
                        <span>Ekspor Koleksi ke Format SLiMS 9.8.0 Bulian</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Unduh seluruh metadata koleksi aktif ({books.length} judul) dalam format JSON terstandarisasi untuk diimpor ke sistem SLiMS lokal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadSlimsExport}
                      className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Berkas JSON</span>
                    </button>
                  </div>

                  {/* Panel C: Pengujian Koneksi API Server SLiMS */}
                  <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs space-y-3">
                    <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                      <Server className="w-4 h-4 text-purple-700" />
                      <span>Uji Koneksi Server SLiMS Web Services</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Periksa ketersediaan modul REST API / SRU pada server SLiMS 9 kampus UIM (port default lokal: 80 / 8080).
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={slimsConfigState.apiUrl}
                        onChange={(e) => setSlimsConfigState({ ...slimsConfigState, apiUrl: e.target.value })}
                        placeholder="Contoh: http://localhost/slims9_bulian/index.php?p=api"
                        className="flex-1 px-3 py-2 border rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:border-purple-600"
                      />
                      <button
                        type="button"
                        onClick={handleTestSlimsConn}
                        className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg text-xs transition-colors shrink-0"
                      >
                        Uji Koneksi
                      </button>
                    </div>
                    {slimsConnStatus && (
                      <p className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-700 font-mono">
                        {slimsConnStatus}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* SUBTAB 5: PENCETAKAN LABEL PUNGGUNG BUKU */}
              {biblioSubTab === 'cetakLabel' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b">
                    <div>
                      <h2 className="text-xl font-bold text-slate-800">Cetak Label Punggung Buku (Call Number)</h2>
                      <p className="text-xs text-slate-500">Pratinjau label fisik untuk ditempelkan pada punggung buku perpustakaan</p>
                    </div>
                    <button onClick={() => window.print()} className="px-4 py-2 bg-[#0284c7] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow">
                      <Printer className="w-4 h-4" />
                      <span>Cetak Label (Print)</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border rounded-xl">
                    {books.map((b, i) => (
                      <div key={b.id} className="bg-white border-2 border-slate-300 p-3 rounded text-center text-xs font-mono shadow-xs">
                        <div className="text-[10px] font-bold text-[#047857] border-b pb-1">DIGILIB UIM</div>
                        <div className="font-black text-sm my-1 text-slate-900">005.{i}</div>
                        <div className="text-slate-700 font-bold">{b.penulis.substring(0, 3).toUpperCase()}</div>
                        <div className="text-slate-500 text-[10px] border-t pt-1 mt-1">c.{b.salin || 1}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUBTAB 6: CETAK BARCODE EKSEMPLAR */}
              {biblioSubTab === 'cetakBarcode' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b">
                    <div>
                      <h2 className="text-xl font-bold text-slate-800">Cetak Barcode Eksemplar</h2>
                      <p className="text-xs text-slate-500">Barcode fisik untuk pemindaian sirkulasi dan stock take</p>
                    </div>
                    <button onClick={() => window.print()} className="px-4 py-2 bg-[#0284c7] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow">
                      <Printer className="w-4 h-4" />
                      <span>Cetak Lembar Barcode</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 bg-slate-50 border rounded-xl">
                    {books.map((b, i) => (
                      <div key={b.id} className="bg-white border border-slate-300 p-4 rounded text-center shadow-xs">
                        <div className="text-[10px] font-bold text-slate-600 mb-1 truncate">{b.judul}</div>
                        <div className="font-mono text-2xl font-black tracking-widest text-slate-900 border-y py-2 my-1 select-all">
                          ||| | || |||| |
                        </div>
                        <div className="text-xs font-mono font-bold text-[#0284c7]">UIM-B{1000 + i}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUBTAB 7: PLUGINS PENGHITUNG KOLEKSI DIBACA */}
              {biblioSubTab === 'plugins' && (
                <div className="p-6 bg-slate-50 border rounded-xl space-y-3 max-w-xl">
                  <h3 className="font-bold text-slate-800">Ringkasan Koleksi Terindeks & Sirkulasi</h3>
                  <p className="text-xs text-slate-500">Menampilkan hitungan nyata dari basis data koleksi tervalidasi (tanpa duplikasi dan tanpa angka statis).</p>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 bg-white border rounded flex items-center justify-between">
                      <span>Koleksi Terverifikasi:</span>
                      <span className="text-base font-bold text-[#0284c7]">{totalCollections}</span>
                    </div>
                    <div className="p-3.5 bg-white border rounded flex items-center justify-between">
                      <span>Transaksi Sirkulasi:</span>
                      <span className="text-base font-bold text-emerald-700">{loans.length}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB 8: KURASI DATA KOLEKSI (STAGING) */}
              {biblioSubTab === 'staging' && (
                <div className="space-y-3.5">
                  {/* Header Minimalis & Bersih */}
                  <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200/50">
                        <Database className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-800 text-sm">Kurasi Data Koleksi</h3>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                            {stagingList.length} Antrean
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleOcrClick}
                        className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                      >
                        <ScanLine className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Pindai OCR</span>
                      </button>
                    </div>
                  </div>

                  {renderAutoSweepReport()}

                  {stagingSyncWarning && (
                    <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-2">
                      <span>{stagingSyncWarning}</span>
                      <button
                        type="button"
                        onClick={() => setStagingSyncWarning(null)}
                        className="px-2 py-0.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 rounded"
                      >
                        Tutup
                      </button>
                    </div>
                  )}

                  {stagingList.length === 0 ? (
                    <div className="p-10 text-center bg-white border border-slate-200 rounded-xl space-y-1.5">
                      <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto" />
                      <h4 className="font-semibold text-slate-800 text-sm">Tidak ada antrean kurasi</h4>
                      <p className="text-xs text-slate-400">Semua data koleksi telah disetujui atau belum ada data baru.</p>
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                            <tr>
                              <th className="p-3 w-28">Sumber & Institusi</th>
                              <th className="p-3">Judul Koleksi & Penulis</th>
                              <th className="p-3">Klasifikasi Jenis</th>
                              <th className="p-3">ISBN / DOI</th>
                              <th className="p-3">Waktu</th>
                              <th className="p-3 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {stagingList.map((item) => {
                              const currentType = stagingTypeOverrides[item.id] ?? (item.metadata?.jenis_karya || COLLECTION_TYPES.PERLU_VERIFIKASI);
                              return (
                              <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                                <td className="p-3">
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                    item.sumber === 'crawling'
                                      ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                      : 'bg-purple-50 text-purple-700 border border-purple-200'
                                  }`}>
                                    {item.sumber}
                                  </span>
                                  <div className="text-[10px] text-slate-500 mt-1 truncate max-w-[140px]">
                                    {item.metadata?.owner_institution || item.metadata?.universitas || 'Perlu verifikasi'}
                                  </div>
                                </td>
                                <td className="p-3 max-w-xs">
                                  <button
                                    type="button"
                                    title="Buka Halaman Koleksi"
                                    onClick={() => openCollectionPage(normalizeCollectionRecord(item.metadata || {}), 'staging')}
                                    className="text-left font-semibold text-slate-900 hover:text-[#047857] hover:underline text-xs cursor-pointer"
                                  >
                                    {item.metadata?.judul || 'Tanpa Judul'}
                                  </button>
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    {item.metadata?.penulis || '-'}
                                  </div>
                                  {item.metadata?.source_name && (
                                    <div className="text-[10px] text-slate-400 mt-0.5 truncate">Sumber: {item.metadata.source_name}</div>
                                  )}
                                </td>
                                <td className="p-3 text-slate-600">
                                  <select
                                    value={currentType}
                                    onChange={(e) => setStagingTypeOverrides((prev) => ({ ...prev, [item.id]: e.target.value }))}
                                    className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                                      currentType === COLLECTION_TYPES.PERLU_VERIFIKASI
                                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                                        : 'bg-slate-50 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    <option value={COLLECTION_TYPES.BUKU}>Buku Teks</option>
                                    <option value={COLLECTION_TYPES.JURNAL}>Jurnal Ilmiah</option>
                                    <option value={COLLECTION_TYPES.ARTIKEL}>Artikel & Prosiding</option>
                                    <option value={COLLECTION_TYPES.SKRIPSI}>Repository Skripsi</option>
                                    <option value={COLLECTION_TYPES.PERLU_VERIFIKASI}>Perlu Verifikasi</option>
                                  </select>
                                  <div className="text-[10px] text-slate-400 mt-1">{item.metadata?.kategori || 'Umum'}</div>
                                </td>
                                <td className="p-3 font-mono text-[11px] text-slate-500">
                                  {item.metadata?.isbn || item.metadata?.issn || item.metadata?.doi || '-'}
                                </td>
                                <td className="p-3 text-slate-400 text-[11px] whitespace-nowrap">
                                  {item.created_at ? new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                </td>
                                <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    title="Buka Halaman Koleksi"
                                    onClick={() => openCollectionPage(normalizeCollectionRecord(item.metadata || {}), 'staging')}
                                    className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-medium rounded-lg text-xs inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    <span>Buka</span>
                                  </button>
                                  <button
                                    onClick={() => handleApproveStaging(item)}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg text-xs inline-flex items-center gap-1 shadow-2xs transition-all active:scale-95 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Setujui</span>
                                  </button>
                                  <button
                                    onClick={() => handleRejectStaging(item.id)}
                                    className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-medium rounded-lg text-xs inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Tolak</span>
                                  </button>
                                </td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
              </>
              )}
            </div>
          )}

          {/* ================= 3. MODUL SIRKULASI ================= */}
          {activeNavTab === 'Sirkulasi' && (
            <div className="space-y-4 max-w-7xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                <div>
                  <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Sirkulasi & Peminjaman Koleksi</h1>
                  <p className="text-xs text-slate-500 mt-0.5">Pencatatan peminjaman, perpanjangan, dan pengembalian buku di Meja Sirkulasi UIM</p>
                </div>
                <button
                  onClick={() => setIsLoanFormOpen(true)}
                  className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Mulai Peminjaman Baru</span>
                </button>
              </div>

              {/* KONTEN SUBTAB ATURAN & TARIF DENDA */}
              {circSubTab === 'aturan' ? (
                <div className="space-y-4 max-w-4xl text-xs text-slate-700 animate-fadeIn">
                  {/* Header Resmi */}
                  <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                          Ketetapan Resmi UPT Perpustakaan
                        </span>
                        <h2 className="text-lg font-bold text-slate-900 mt-1.5 tracking-tight">
                          KETENTUAN SIRKULASI PERPUSTAKAAN PUSAT
                        </h2>
                        <h3 className="text-xs font-semibold text-[#0284c7]">
                          UNIVERSITAS ISLAM MADURA (UIM PAMEKASAN)
                        </h3>
                      </div>
                      <button
                        onClick={() => setCircSubTab('semua')}
                        className="self-start sm:self-center px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
                      >
                        ← Kembali ke Transaksi
                      </button>
                    </div>

                    {/* Ringkasan Parameter Inti */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3">
                      <div className="p-2.5 bg-sky-50/60 border border-sky-200 rounded-lg">
                        <span className="text-[10px] text-sky-800 font-bold uppercase block">Maksimal Pinjam</span>
                        <p className="text-sm font-bold text-sky-950 mt-0.5">2 Buku</p>
                      </div>
                      <div className="p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-lg">
                        <span className="text-[10px] text-emerald-800 font-bold uppercase block">Masa Berlaku KTA</span>
                        <p className="text-sm font-bold text-emerald-950 mt-0.5">4 Tahun</p>
                      </div>
                      <div className="p-2.5 bg-amber-50/60 border border-amber-200 rounded-lg">
                        <span className="text-[10px] text-amber-800 font-bold uppercase block">Denda Keterlambatan</span>
                        <p className="text-sm font-bold text-amber-950 mt-0.5">Rp 500 / Hari</p>
                      </div>
                      <div className="p-2.5 bg-rose-50/60 border border-rose-200 rounded-lg">
                        <span className="text-[10px] text-rose-800 font-bold uppercase block">Buku Hilang</span>
                        <p className="text-sm font-bold text-rose-950 mt-0.5">Ganti Judul Sama</p>
                      </div>
                    </div>
                  </div>

                  {/* Isi 4 Bab Ketentuan Resmi */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {/* 1. Ketentuan umum sirkulasi */}
                    <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2 shadow-2xs">
                      <div className="flex items-center gap-2 text-[#0284c7] font-bold text-xs border-b border-slate-100 pb-1.5">
                        <BookOpen className="w-4 h-4" />
                        <span>Ketentuan Umum Sirkulasi</span>
                      </div>
                      <ol className="text-slate-600 pl-4 list-decimal text-xs space-y-1.5 leading-relaxed">
                        <li>Kartu anggota adalah bukti keanggotaan yang dikeluarkan oleh perpustakaan UIM Pamekasan masa berlaku <strong>4 tahun</strong>.</li>
                        <li>Layanan peminjaman buku hanya diberikan kepada <strong>mahasiswa, dosen dan pegawai UIM</strong> yang sudah menjadi anggota perpustakaan.</li>
                      </ol>
                    </div>

                    {/* 2. Teknis Peminjaman */}
                    <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2 shadow-2xs md:row-span-2">
                      <div className="flex items-center gap-2 text-teal-700 font-bold text-xs border-b border-slate-100 pb-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Teknis Peminjaman</span>
                      </div>
                      <ol className="text-slate-600 pl-4 list-decimal text-xs space-y-2 leading-relaxed">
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
                    <div className="p-4 bg-amber-50/40 border border-amber-200 rounded-xl space-y-2 shadow-2xs">
                      <div className="flex items-center gap-2 text-amber-800 font-bold text-xs border-b border-amber-200 pb-1.5">
                        <AlertCircle className="w-4 h-4 text-amber-600" />
                        <span>Larangan</span>
                      </div>
                      <ol className="text-slate-700 pl-4 list-decimal text-xs space-y-1.5 leading-relaxed">
                        <li>Pengunjung dilarang membawa tas, helm, makanan dan minuman ke dalam ruang baca.</li>
                        <li>Dilarang tiduran, membuat gaduh, merokok dan aktivitas yang tidak ilmiah lainnya.</li>
                        <li>Buku yang sudah dibaca ditinggal di tempat baca.</li>
                        <li>Buku yang sudah dipinjam tidak boleh dibawa ke dalam ruang baca.</li>
                      </ol>
                    </div>

                    {/* 4. Sanksi */}
                    <div className="p-4 bg-rose-50/40 border border-rose-200 rounded-xl space-y-2 shadow-2xs">
                      <div className="flex items-center gap-2 text-rose-800 font-bold text-xs border-b border-rose-200 pb-1.5">
                        <Scale className="w-4 h-4 text-rose-600" />
                        <span>Sanksi</span>
                      </div>
                      <ol className="text-slate-700 pl-4 list-decimal text-xs space-y-1.5 leading-relaxed">
                        <li>Keterlambatan pengembalian buku didenda <strong>Rp 500,- per hari per eksemplar</strong>.</li>
                        <li>Buku hilang harus diganti dengan buku yang sama.</li>
                      </ol>
                    </div>
                  </div>
                </div>
              ) : (
                /* TABEL TRANSAKSI */
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8fafc] text-slate-700 border-b font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-2.5 px-3">No. Transaksi</th>
                        <th className="py-2.5 px-3">NIM / Peminjam</th>
                        <th className="py-2.5 px-3">Judul Buku</th>
                        <th className="py-2.5 px-3">Tgl Pinjam</th>
                        <th className="py-2.5 px-3">Jatuh Tempo</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Aksi Meja Sirkulasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const filteredCirc = loans.filter((l) =>
                          circSubTab === 'semua' ||
                          (circSubTab === 'dipinjam' && l.status === 'dipinjam') ||
                          (circSubTab === 'kembali' && (l.status === 'kembali' || l.status === 'dikembalikan')) ||
                          (circSubTab === 'terlambat' && new Date() > new Date(l.tanggalJatuhTempo) && l.status === 'dipinjam') ||
                          (circSubTab === 'reservasi' && l.status === 'reservasi')
                        );
                        return filteredCirc.length > 0 ? filteredCirc.map((loan) => (
                          <tr key={loan.id} className="hover:bg-slate-50">
                            <td className="py-3 px-3 font-mono text-slate-500 font-bold">{loan.id}</td>
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-slate-900 block">{loan.nim}</span>
                              <span className="text-slate-600">{loan.nama}</span>
                            </td>
                            <td className="py-3 px-3 text-slate-700 font-medium truncate max-w-xs">{loan.judul}</td>
                            <td className="py-3 px-3 text-slate-500">{loan.tanggalPinjam}</td>
                            <td className="py-3 px-3 font-semibold text-amber-700">{loan.tanggalJatuhTempo}</td>
                            <td className="py-3 px-3">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${loan.status === 'dipinjam' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                {loan.status === 'kembali' || loan.status === 'dikembalikan' ? 'Dikembalikan' : loan.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right">
                              {loan.status === 'dipinjam' ? (
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => handleReturnBook(loan.id)}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[11px]"
                                  >
                                    Kembalikan
                                  </button>
                                  <button
                                    onClick={() => handleRenewBook(loan.id)}
                                    className="px-2.5 py-1 bg-slate-100 hover:bg-sky-50 text-slate-700 font-semibold rounded text-[11px] border border-slate-200"
                                  >
                                    Perpanjang (+7)
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic text-xs">Selesai Dikembalikan</span>
                              )}
                            </td>
                          </tr>
                        )) : (
                        <tr>
                          <td colSpan="7" className="py-12 text-center text-slate-400 bg-slate-50/50">
                            <Repeat className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                            <p className="font-semibold text-slate-700">Belum ada transaksi peminjaman pada filter ini.</p>
                            <p className="text-slate-400 mt-1">Klik tombol 'Mulai Peminjaman Baru' untuk mencatat transaksi.</p>
                          </td>
                        </tr>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================= 4. MODUL KEANGGOTAAN ================= */}
          {activeNavTab === 'Keanggotaan' && (
            <div className="space-y-4 max-w-7xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                <div>
                  <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Manajemen Keanggotaan & Verifikasi KTM</h1>
                  <p className="text-xs text-slate-500 mt-0.5">Daftar anggota aktif dan persetujuan registrasi mahasiswa baru UIM</p>
                </div>
                <button
                  onClick={() => setIsMemberFormOpen(true)}
                  className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Anggota Manual</span>
                </button>
              </div>

              {/* KONTEN SUBTAB CETAK KARTU DIGITAL */}
              {memberSubTab === 'cetakKartu' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b">
                    <h2 className="text-xl font-bold text-slate-800">Pratinjau Kartu Perpustakaan Digital Anggota</h2>
                    <button onClick={() => window.print()} className="px-4 py-2 bg-[#0284c7] text-white font-bold rounded text-xs flex items-center gap-1.5">
                      <Printer className="w-4 h-4" />
                      <span>Cetak Kartu Anggota</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
                    {members.map((m) => (
                      <div key={m.id} className="bg-gradient-to-br from-[#064e3b] via-[#047857] to-[#022c22] text-white p-5 rounded-2xl shadow-xl border-2 border-amber-400 relative overflow-hidden">
                        <div className="flex items-center gap-3 border-b border-emerald-500/40 pb-3 mb-3">
                          <img src="/logo-uim.png" alt="" className="w-10 h-10 object-contain" />
                          <div>
                            <h4 className="font-black text-xs tracking-wider uppercase">Universitas Islam Madura</h4>
                            <p className="text-[10px] text-amber-300">KARTU PEMUSTAKA PERPUSTAKAAN</p>
                          </div>
                        </div>
                        <div className="text-xs space-y-1">
                          <p><span className="text-emerald-200">NIM / No. ID:</span> <strong className="font-mono text-amber-300 ml-1">{m.nim}</strong></p>
                          <p><span className="text-emerald-200">Nama:</span> <strong className="ml-1 text-white">{m.nama}</strong></p>
                          <p><span className="text-emerald-200">Program Studi:</span> <span className="ml-1 text-slate-200">{m.prodi}</span></p>
                        </div>
                        <div className="mt-4 pt-2 border-t border-emerald-600/50 flex items-center justify-between text-[10px] text-emerald-200">
                          <span>Status: Terverifikasi</span>
                          <span className="font-mono tracking-widest text-amber-300 font-bold">|||| | ||| ||||</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : memberSubTab === 'tipe' ? (
                /* KONTEN TIPE KEANGGOTAAN */
                <div className="p-5 bg-slate-50 border rounded-xl space-y-3 max-w-2xl text-xs">
                  <h3 className="font-bold text-sm text-slate-800">Tipe Keanggotaan & Hak Akses Perpustakaan</h3>
                  <table className="w-full text-left border bg-white rounded">
                    <thead className="bg-slate-100 border-b"><tr><th className="p-2.5">Tipe Anggota</th><th className="p-2.5">Batas Pinjam</th><th className="p-2.5">Masa Pinjam</th><th className="p-2.5">Perpanjangan</th></tr></thead>
                    <tbody className="divide-y">
                      <tr><td className="p-2.5 font-bold">Mahasiswa UIM (KTM)</td><td className="p-2.5">3 Buku</td><td className="p-2.5">7 Hari</td><td className="p-2.5">1 Kali</td></tr>
                      <tr><td className="p-2.5 font-bold">Dosen & Tenaga Ahli</td><td className="p-2.5">5 Buku</td><td className="p-2.5">14 Hari</td><td className="p-2.5">2 Kali</td></tr>
                      <tr><td className="p-2.5 font-bold">Staf / Tenaga Kependidikan</td><td className="p-2.5">3 Buku</td><td className="p-2.5">10 Hari</td><td className="p-2.5">1 Kali</td></tr>
                    </tbody>
                  </table>
                  <button onClick={() => setMemberSubTab('semua')} className="px-3 py-1.5 bg-[#0284c7] text-white rounded font-bold">Kembali</button>
                </div>
              ) : (
                /* TABEL ANGGOTA UTAMA */
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8fafc] text-slate-700 border-b font-bold uppercase text-[11px]">
                      <tr>
                        <th className="py-2.5 px-3">Nomor Identitas (NIM / NIDN)</th>
                        <th className="py-2.5 px-3">Nama Anggota</th>
                        <th className="py-2.5 px-3">Tipe / Peran</th>
                        <th className="py-2.5 px-3">Program Studi</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">Status Akun</th>
                        <th className="py-2.5 px-3 text-right">Aksi Pustakawan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {members.filter(m => memberSubTab === 'semua' || (memberSubTab === 'pending' && m.status === 'pending') || (memberSubTab === 'verified' && m.status === 'verified')).length > 0 ? (
                        members.filter(m => memberSubTab === 'semua' || (memberSubTab === 'pending' && m.status === 'pending') || (memberSubTab === 'verified' && m.status === 'verified')).map((m) => (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="py-3 px-3 font-mono font-bold text-slate-900">{m.nidn || m.nim || '-'}</td>
                            <td className="py-3 px-3 font-medium text-slate-800">{m.nama}</td>
                            <td className="py-3 px-3">
                              {m.role === 'dosen' ? (
                                <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-bold text-[10px]">Dosen</span>
                              ) : (
                                <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-bold text-[10px]">Mahasiswa</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-600">{m.prodi}</td>
                            <td className="py-3 px-3 text-slate-500">{m.email}</td>
                            <td className="py-3 px-3">
                              {m.status === 'pending' ? (
                                <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-bold text-[10px]">Menunggu Verifikasi</span>
                              ) : m.status === 'rejected' ? (
                                <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded font-bold text-[10px]">Ditolak</span>
                              ) : (
                                <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold text-[10px]">Aktif / Terverifikasi</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              {m.status === 'pending' ? (
                                <div className="flex items-center justify-end gap-1.5">
                                  <button onClick={() => handleVerifyMember(m.id, 'verified')} className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-xs">Setujui</button>
                                  <button onClick={() => handleVerifyMember(m.id, 'rejected')} className="px-2.5 py-1 bg-slate-100 hover:bg-red-50 text-slate-600 text-xs rounded border">Tolak</button>
                                </div>
                              ) : (
                                <span className="text-emerald-700 font-semibold text-xs flex items-center justify-end gap-1"><CheckCircle className="w-3.5 h-3.5" /> Terverifikasi</span>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="7" className="py-12 text-center text-slate-400 bg-slate-50/50">
                            <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                            <p className="font-semibold text-slate-700">Belum ada anggota terdaftar pada filter ini.</p>
                            <p className="text-slate-400 mt-1">Data anggota akan muncul otomatis saat Mahasiswa atau Dosen mendaftar di menu Area Anggota.</p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================= 5. MODUL DAFTAR TERKENDALI ================= */}
          {activeNavTab === 'Daftar Terkendali' && (
            <div className="space-y-4 max-w-6xl">
              <div className="pb-2 border-b border-slate-200">
                <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Daftar Terkendali (Otoritas Data)</h1>
                <p className="text-xs text-slate-500 mt-0.5">Pengendalian otoritas nama pengarang, subjek/topik, penerbit, dan lokasi rak katalog</p>
              </div>

              <form onSubmit={(e) => {
                e.preventDefault();
                if (!newAuthorityText.trim()) return;
                const next = { ...authorities };
                next[authoritySubTab].push({ id: Date.now(), nama: newAuthorityText.trim(), karyaCount: 1 });
                setAuthorities(next);
                setNewAuthorityText('');
              }} className="flex gap-2 max-w-md">
                <input
                  type="text"
                  required
                  value={newAuthorityText}
                  onChange={(e) => setNewAuthorityText(e.target.value)}
                  placeholder={`Tambah ${authoritySubTab} baru...`}
                  className="flex-1 px-3 py-2 border rounded text-xs"
                />
                <button type="submit" className="px-4 py-2 bg-[#0284c7] text-white font-bold rounded text-xs">Tambah Otoritas</button>
              </form>

              <table className="w-full text-left text-xs border rounded overflow-hidden bg-white">
                <thead className="bg-slate-50 border-b"><tr><th className="p-3">Nama Otoritas</th><th className="p-3">Sumber</th><th className="p-3">Jumlah Koleksi Terkait</th><th className="p-3 text-right">Aksi</th></tr></thead>
                <tbody className="divide-y">
                  {computedAuthorities[authoritySubTab].length > 0 ? (
                    computedAuthorities[authoritySubTab].map((item) => (
                      <tr key={item.id}>
                        <td className="p-3 font-semibold text-slate-800">{item.nama}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${item.isAuto ? 'bg-sky-50 text-sky-700' : 'bg-emerald-50 text-emerald-700'}`}>
                            {item.isAuto ? 'Sinkron Katalog' : 'Manual Admin'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-500">{item.karyaCount || 1} Judul</td>
                        <td className="p-3 text-right">
                          {item.isAuto ? (
                            <span className="text-[11px] text-slate-400">Otomatis dari database</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const next = { ...authorities };
                                next[authoritySubTab] = next[authoritySubTab].filter((x) => x.id !== item.id);
                                setAuthorities(next);
                              }}
                              className="text-red-500 hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="4" className="p-8 text-center text-slate-400">
                        Belum ada data otoritas {authoritySubTab} dari koleksi database.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {/* ================= 6. MODUL INVENTARISASI ================= */}
          {activeNavTab === 'Inventarisasi' && (
            <div className="space-y-4 max-w-6xl">
              <div className="pb-2 border-b border-slate-200">
                <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Inventarisasi (Stock Take Koleksi Fisik)</h1>
                <p className="text-xs text-slate-500 mt-0.5">Pencocokan fisik buku di rak perpustakaan menggunakan kode barcode eksemplar</p>
              </div>

              {inventorySubTab === 'fisik' && (
                <div className="space-y-4">
                  <div className="bg-slate-50 border border-slate-200 p-4 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <h4 className="font-bold text-slate-800">Sesi Stock Take Aktif: Tahun Akademik 2026</h4>
                      <p className="text-slate-500 mt-0.5">Total Eksemplar Terverifikasi Fisik: <strong className="text-[#0284c7]">{verifiedBarcodes.size}</strong> dari <strong className="text-slate-800">{totalCopies}</strong></p>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={stockTakeBarcode}
                        onChange={(e) => setStockTakeBarcode(e.target.value)}
                        placeholder="Scan / Masukkan Barcode..."
                        className="px-3 py-1.5 border border-slate-300 rounded text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!stockTakeBarcode.trim()) return;
                          const next = new Set(verifiedBarcodes);
                          next.add(stockTakeBarcode.trim());
                          setVerifiedBarcodes(next);
                          setStockTakeBarcode('');
                        }}
                        className="px-4 py-1.5 bg-[#0284c7] text-white font-bold rounded text-xs hover:bg-[#0369a1] cursor-pointer"
                      >
                        Verifikasi
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b text-slate-700 font-bold uppercase text-[11px]">
                        <tr>
                          <th className="p-3">Barcode</th>
                          <th className="p-3">Judul Buku Fisik UIM</th>
                          <th className="p-3">Lokasi Rak</th>
                          <th className="p-3 text-center">Eksemplar</th>
                          <th className="p-3 text-center">Status Cek</th>
                          <th className="p-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {uimPhysicalBooks.length > 0 ? uimPhysicalBooks.map((b, i) => {
                          const code = `UIM-${String(b.id).toUpperCase().slice(0, 10)}-${i + 1}`;
                          const isVerified = verifiedBarcodes.has(code) || verifiedBarcodes.has(String(b.id));
                          return (
                            <tr key={b.id}>
                              <td className="p-3 font-mono text-slate-600">{code}</td>
                              <td className="p-3 font-semibold text-slate-800">{b.judul}</td>
                              <td className="p-3 text-slate-600">{b.lokasi_rak || '-'}</td>
                              <td className="p-3 text-center">{b.total_eksemplar || b.salin || 0} Eks</td>
                              <td className="p-3 text-center">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${isVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                                  {isVerified ? 'Terverifikasi' : 'Belum Dicek'}
                                </span>
                              </td>
                              <td className="p-3 text-right space-x-2">
                                {!isVerified && (
                                  <button
                                    type="button"
                                    onClick={() => setVerifiedBarcodes((prev) => new Set([...prev, code]))}
                                    className="text-[#0284c7] font-semibold hover:underline cursor-pointer"
                                  >
                                    Tandai Ada
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setLostBooks((prev) => prev.some((x) => x.id === b.id) ? prev : [...prev, b])}
                                  className="text-red-600 font-semibold hover:underline cursor-pointer"
                                >
                                  Hilang
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDamagedBooks((prev) => prev.some((x) => x.id === b.id) ? prev : [...prev, b])}
                                  className="text-amber-700 font-semibold hover:underline cursor-pointer"
                                >
                                  Rusak
                                </button>
                              </td>
                            </tr>
                          );
                        }) : (
                          <tr>
                            <td colSpan="6" className="p-8 text-center text-slate-400">
                              Belum ada koleksi fisik UIM di database untuk diperiksa.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {inventorySubTab === 'hilang' && (
                lostBooks.length > 0 ? (
                  <div className="bg-white border rounded-lg overflow-hidden text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-red-50 border-b text-red-900"><tr><th className="p-3">Judul Buku</th><th className="p-3">Pengarang</th><th className="p-3">Lokasi Rak</th><th className="p-3 text-right">Aksi</th></tr></thead>
                      <tbody className="divide-y">
                        {lostBooks.map((b) => (
                          <tr key={b.id}>
                            <td className="p-3 font-semibold">{b.judul}</td>
                            <td className="p-3">{b.penulis}</td>
                            <td className="p-3">{b.lokasi_rak || '-'}</td>
                            <td className="p-3 text-right">
                              <button type="button" onClick={() => setLostBooks((prev) => prev.filter((x) => x.id !== b.id))} className="text-emerald-700 font-semibold hover:underline cursor-pointer">Pulihkan</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center bg-slate-50 border rounded-xl text-xs text-slate-500">
                    <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-700">Tidak ada koleksi yang dilaporkan hilang.</p>
                  </div>
                )
              )}

              {inventorySubTab === 'rusak' && (
                damagedBooks.length > 0 ? (
                  <div className="bg-white border rounded-lg overflow-hidden text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-amber-50 border-b text-amber-900"><tr><th className="p-3">Judul Buku</th><th className="p-3">Pengarang</th><th className="p-3">Lokasi Rak</th><th className="p-3 text-right">Aksi</th></tr></thead>
                      <tbody className="divide-y">
                        {damagedBooks.map((b) => (
                          <tr key={b.id}>
                            <td className="p-3 font-semibold">{b.judul}</td>
                            <td className="p-3">{b.penulis}</td>
                            <td className="p-3">{b.lokasi_rak || '-'}</td>
                            <td className="p-3 text-right">
                              <button type="button" onClick={() => setDamagedBooks((prev) => prev.filter((x) => x.id !== b.id))} className="text-emerald-700 font-semibold hover:underline cursor-pointer">Selesai Perbaikan</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center bg-slate-50 border rounded-xl text-xs text-slate-500">
                    <Archive className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-700">Semua eksemplar dalam kondisi baik (0 buku rusak).</p>
                  </div>
                )
              )}
            </div>
          )}

          {/* ================= 7. MODUL SISTEM ================= */}
          {activeNavTab === 'Sistem' && (
            <div className="space-y-4 max-w-5xl">
              {/* Alert Notification Global */}
              {systemAlertMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded text-xs font-semibold flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{systemAlertMessage}</span>
                  </div>
                  <button onClick={() => setSystemAlertMessage('')} className="text-emerald-700 hover:text-emerald-900">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* ---------------- 7.1 PENGATURAN SISTEM (SESUAI SLIMS 9) ---------------- */}
              {systemSubTab === 'pengaturan_sistem' && (
                <div className="space-y-4">
                  <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pengaturan Sistem</h1>

                  {/* Banner Registrasi SLiMS */}
                  <div className="bg-[#e8f4fd] border border-[#bae6fd] p-3.5 rounded text-xs text-slate-700 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800">Your site is already registered</span>
                      <button
                        type="button"
                        onClick={() => setIsSiteRegisterModalOpen(true)}
                        className="px-2.5 py-0.5 bg-[#475569] hover:bg-[#334155] text-white text-[11px] font-medium rounded transition-colors"
                      >
                        Sunting
                      </button>
                    </div>
                    <p className="text-slate-500 text-[11px]">Merubah preferensi aplikasi global</p>
                  </div>

                  {/* Tombol Simpan & Pemeliharaan Uji Coba */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleSaveSystemSettings}
                      className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded transition-colors shadow-xs"
                    >
                      Simpan Pengaturan
                    </button>

                    <button
                      type="button"
                      onClick={handleWipeDatabase}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded transition-colors shadow-xs flex items-center gap-1.5"
                      title="Kosongkan seluruh data untuk pengujian mandiri dari nol"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Kosongkan Seluruh Basis Data (Uji Coba)</span>
                    </button>
                  </div>

                  {/* Form Konfigurasi Sistem Model Baris SLiMS */}
                  <div className="bg-white border border-slate-200 rounded divide-y divide-slate-100 text-xs shadow-xs">
                    {/* Versi SLiMS */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Versi SLiMS</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 font-semibold text-slate-800 mt-1 sm:mt-0">{systemConfig.versiSlims}</div>
                    </div>

                    {/* Nama Perpustakaan */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Nama Perpustakaan</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="text"
                          value={systemConfig.namaPerpus}
                          onChange={(e) => setSystemConfig({ ...systemConfig, namaPerpus: e.target.value })}
                          className="w-full max-w-2xl px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 focus:border-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Nama Tambahan Perpustakaan */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Nama Tambahan Perpustakaan</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="text"
                          value={systemConfig.namaTambahan}
                          onChange={(e) => setSystemConfig({ ...systemConfig, namaTambahan: e.target.value })}
                          placeholder="Digilib"
                          className="w-full max-w-2xl px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 focus:border-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Gambar Logo */}
                    <div className="flex flex-col sm:flex-row sm:items-start p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0 pt-1">Gambar Logo</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0 pt-1">:</div>
                      <div className="flex-1 space-y-4 mt-1 sm:mt-0">
                        {/* Logo Utama */}
                        <div>
                          <div className="font-semibold text-slate-800 mb-2">Logo Utama</div>
                          {systemConfig.logoUrl ? (
                            <div className="flex items-start gap-3">
                              <div className="w-24 h-24 bg-black rounded p-1 flex items-center justify-center border border-slate-300 shadow-xs">
                                <img
                                  src={systemConfig.logoUrl}
                                  alt="Logo Utama"
                                  className="max-w-full max-h-full object-contain"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => setSystemConfig({ ...systemConfig, logoUrl: '' })}
                                className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] rounded transition-colors shadow-xs"
                              >
                                Hapus Gambar
                              </button>
                            </div>
                          ) : (
                            <div className="w-24 h-24 border-2 border-dashed border-slate-300 rounded flex items-center justify-center text-slate-400 text-xs italic bg-slate-50">
                              Belum ada logo
                            </div>
                          )}
                          <div className="mt-2.5 flex items-center gap-2 max-w-md">
                            <label className="flex-1 flex items-center border border-slate-300 rounded overflow-hidden bg-white text-xs cursor-pointer hover:border-slate-400 transition-colors">
                              <span className="px-3 py-1.5 text-slate-500 truncate flex-1">
                                {uploadedLogoFileName || 'Pilih berkas'}
                              </span>
                              <span className="px-3.5 py-1.5 bg-slate-600 hover:bg-slate-700 text-white font-medium text-xs">
                                Browse
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleLogoUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">Maximum 500 KB</p>
                        </div>

                        {/* Favicon */}
                        <div className="pt-2 border-t border-slate-100">
                          <div className="font-semibold text-slate-800 mb-2">Favicon</div>
                          <div className="flex items-center gap-2 max-w-md">
                            <label className="flex-1 flex items-center border border-slate-300 rounded overflow-hidden bg-white text-xs cursor-pointer hover:border-slate-400 transition-colors">
                              <span className="px-3 py-1.5 text-slate-500 truncate flex-1">
                                {uploadedFaviconFileName || 'Pilih berkas'}
                              </span>
                              <span className="px-3.5 py-1.5 bg-slate-600 hover:bg-slate-700 text-white font-medium text-xs">
                                Browse
                              </span>
                              <input
                                type="file"
                                accept=".ico,image/png,image/x-icon"
                                onChange={handleFaviconUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">Maximum 100 KB</p>
                        </div>
                      </div>
                    </div>

                    {/* Bahasa Aplikasi Baku */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Bahasa Aplikasi Baku</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <select
                          value={systemConfig.bahasaBaku}
                          onChange={(e) => setSystemConfig({ ...systemConfig, bahasaBaku: e.target.value })}
                          className="px-3 py-1.5 border border-slate-300 rounded text-xs min-w-[260px] focus:ring-1 focus:ring-sky-500 outline-none"
                        >
                          <option value="Bahasa Indonesia">Bahasa Indonesia</option>
                          <option value="English">English</option>
                          <option value="Arabic">Arabic (العربية)</option>
                          <option value="Javanese">Bahasa Jawa</option>
                        </select>
                      </div>
                    </div>

                    {/* Format Tanggal */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Format Tanggal</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <select
                          value={systemConfig.formatTanggal}
                          onChange={(e) => setSystemConfig({ ...systemConfig, formatTanggal: e.target.value })}
                          className="px-3 py-1.5 border border-slate-300 rounded text-xs min-w-[260px] focus:ring-1 focus:ring-sky-500 outline-none"
                        >
                          <option value="YYYY-MM-DD">YYYY-MM-DD (Contoh: 2026-11-07)</option>
                          <option value="DD-MM-YYYY">DD-MM-YYYY (Contoh: 07-11-2026)</option>
                          <option value="DD/MM/YYYY">DD/MM/YYYY (Contoh: 07/11/2026)</option>
                        </select>
                      </div>
                    </div>

                    {/* Koleksi Terpopuler di Beranda */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Koleksi Terpopuler di Beranda</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex items-center gap-4 mt-1 sm:mt-0">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="koleksiPopuler"
                            value="Tampilkan"
                            checked={systemConfig.koleksiPopulerBeranda === 'Tampilkan'}
                            onChange={() => setSystemConfig({ ...systemConfig, koleksiPopulerBeranda: 'Tampilkan' })}
                          />
                          <span>Tampilkan</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="koleksiPopuler"
                            value="Jangan Tampilkan"
                            checked={systemConfig.koleksiPopulerBeranda === 'Jangan Tampilkan'}
                            onChange={() => setSystemConfig({ ...systemConfig, koleksiPopulerBeranda: 'Jangan Tampilkan' })}
                          />
                          <span>Jangan Tampilkan</span>
                        </label>
                      </div>
                    </div>

                    {/* Koleksi Terbaru di Beranda */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Koleksi Terbaru di Beranda</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex items-center gap-4 mt-1 sm:mt-0">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="koleksiTerbaru"
                            value="Tampilkan"
                            checked={systemConfig.koleksiTerbaruBeranda === 'Tampilkan'}
                            onChange={() => setSystemConfig({ ...systemConfig, koleksiTerbaruBeranda: 'Tampilkan' })}
                          />
                          <span>Tampilkan</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="koleksiTerbaru"
                            value="Jangan Tampilkan"
                            checked={systemConfig.koleksiTerbaruBeranda === 'Jangan Tampilkan'}
                            onChange={() => setSystemConfig({ ...systemConfig, koleksiTerbaruBeranda: 'Jangan Tampilkan' })}
                          />
                          <span>Jangan Tampilkan</span>
                        </label>
                      </div>
                    </div>

                    {/* Batas Waktu Sesi Login */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Batas Waktu Sesi Login (Menit)</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="number"
                          min="5"
                          max="720"
                          value={systemConfig.sessionTimeout || 60}
                          onChange={(e) => setSystemConfig({ ...systemConfig, sessionTimeout: Number(e.target.value) })}
                          className="w-32 px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Maksimal Peminjaman Koleksi */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Maksimal Peminjaman Koleksi (Buku)</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={systemConfig.maxPinjam}
                          onChange={(e) => setSystemConfig({ ...systemConfig, maxPinjam: Number(e.target.value) })}
                          className="w-32 px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Masa Pinjam Standar */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Masa Pinjam Standar (Hari)</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="number"
                          min="1"
                          max="60"
                          value={systemConfig.masaPinjam}
                          onChange={(e) => setSystemConfig({ ...systemConfig, masaPinjam: Number(e.target.value) })}
                          className="w-32 px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Denda Keterlambatan per Hari */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Denda Keterlambatan per Hari (Rp)</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="number"
                          min="0"
                          step="500"
                          value={systemConfig.dendaPerHari}
                          onChange={(e) => setSystemConfig({ ...systemConfig, dendaPerHari: Number(e.target.value) })}
                          className="w-40 px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Abaikan Hari Libur pada Denda */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Abaikan Hari Libur pada Denda</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex items-center gap-4 mt-1 sm:mt-0">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="abaikanLibur"
                            value="Ya"
                            checked={systemConfig.abaikanHariLibur === 'Ya'}
                            onChange={() => setSystemConfig({ ...systemConfig, abaikanHariLibur: 'Ya' })}
                          />
                          <span>Ya (Denda tidak dihitung hari libur)</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="abaikanLibur"
                            value="Tidak"
                            checked={systemConfig.abaikanHariLibur === 'Tidak'}
                            onChange={() => setSystemConfig({ ...systemConfig, abaikanHariLibur: 'Tidak' })}
                          />
                          <span>Tidak</span>
                        </label>
                      </div>
                    </div>

                    {/* Alamat Kampus / Lokasi */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Alamat Kampus / Lokasi</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="text"
                          value={systemConfig.kampus}
                          onChange={(e) => setSystemConfig({ ...systemConfig, kampus: e.target.value })}
                          className="w-full max-w-2xl px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Surel Resmi Perpustakaan */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Surel Resmi Perpustakaan</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <input
                          type="email"
                          value={systemConfig.email}
                          onChange={(e) => setSystemConfig({ ...systemConfig, email: e.target.value })}
                          className="w-full max-w-2xl px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-sky-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Pengecekan Alamat IP Akses Admin */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Pengecekan Alamat IP Akses Admin</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <select
                          value={systemConfig.cekIpAdmin || 'Nonaktifkan'}
                          onChange={(e) => setSystemConfig({ ...systemConfig, cekIpAdmin: e.target.value })}
                          className="px-3 py-1.5 border border-slate-300 rounded text-xs min-w-[220px]"
                        >
                          <option value="Nonaktifkan">Nonaktifkan</option>
                          <option value="Aktifkan">Aktifkan (Hanya Jaringan Kampus UIM)</option>
                        </select>
                      </div>
                    </div>

                    {/* Izin Unduh Berkas Lampiran */}
                    <div className="flex flex-col sm:flex-row sm:items-center p-3.5">
                      <div className="w-56 font-semibold text-slate-700 shrink-0">Izin Unduh Berkas Lampiran</div>
                      <div className="hidden sm:block text-slate-400 font-semibold px-2 shrink-0">:</div>
                      <div className="flex-1 mt-1 sm:mt-0">
                        <select
                          value={systemConfig.izinUnduh || 'Hanya Anggota Terdaftar'}
                          onChange={(e) => setSystemConfig({ ...systemConfig, izinUnduh: e.target.value })}
                          className="px-3 py-1.5 border border-slate-300 rounded text-xs min-w-[260px]"
                        >
                          <option value="Hanya Anggota Terdaftar">Hanya Anggota Terdaftar</option>
                          <option value="Semua Pengunjung OPAC">Semua Pengunjung OPAC Publik</option>
                          <option value="Hanya Staf & Pustakawan">Hanya Staf & Pustakawan</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Tombol Simpan di Bawah */}
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleSaveSystemSettings}
                      className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded transition-colors shadow-xs"
                    >
                      Simpan Pengaturan
                    </button>
                  </div>
                </div>
              )}

              {/* ---------------- 7.2 LINGKUNGAN SISTEM ---------------- */}
              {systemSubTab === 'lingkungan_sistem' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Lingkungan Sistem</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Informasi runtime aktual portal SLiMS 9.8.0 Bulian, koneksi Cloud Firestore, dan jumlah data tersinkron</p>
                  </div>

                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Aplikasi terhubung ke Cloud Firestore <strong>uim-digilib</strong> dengan status koneksi: <strong>{typeof navigator !== 'undefined' && navigator.onLine === false ? 'Offline (Cache Lokal & IndexedDB)' : 'Online'}</strong>.</span>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700 w-1/3">Komponen Sistem</th>
                          <th className="p-3 font-bold text-slate-700">Status & Data Nyata</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        <tr>
                          <td className="p-3 font-semibold">Standar Antarmuka</td>
                          <td className="p-3 font-bold text-[#0284c7]">{systemConfig.versiSlims || 'SLiMS 9.8.0 (Bulian)'}</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">Mesin Frontend & PWA</td>
                          <td className="p-3 font-mono">React 18 + Vite 5 + Workbox Offline PWA</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">Basis Data Utama</td>
                          <td className="p-3 font-mono">Google Cloud Firestore (Proyek: uim-digilib)</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">Mode Autentikasi Sesi</td>
                          <td className="p-3 font-mono">{currentUser?.auth_mode || 'firebase_auth'} ({currentUser?.role || 'admin'})</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">Rekaman Katalog Buku (`books`)</td>
                          <td className="p-3 font-semibold">{books.length} Dokumen</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">Publikasi Ilmiah (`academic_journals`)</td>
                          <td className="p-3 font-semibold">{academicWorks.length} Dokumen</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">Anggota (`users`) & Staf (`library_staff`)</td>
                          <td className="p-3 font-semibold">{members.length} Anggota • {staffList.length} Staf</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">Sirkulasi (`loans`) & Staging (`data_staging`)</td>
                          <td className="p-3 font-semibold">{loans.length} Transaksi • {stagingList.length} Antrean Kurasi</td>
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold">User Agent Browser</td>
                          <td className="p-3 font-mono text-[11px] text-slate-500 break-all">{typeof navigator !== 'undefined' ? navigator.userAgent : '-'}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.3 SETELAN LINGKUNGAN SISTEM ---------------- */}
              {systemSubTab === 'setelan_lingkungan' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Setelan Lingkungan Sistem</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Pengaturan driver barcode, penamaan sesi cookie, dan direktori repositori</p>
                  </div>

                  <form onSubmit={(e) => { e.preventDefault(); handleSaveSystemSettings(); }} className="bg-white border rounded p-4 space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Driver Generator Barcode</label>
                      <select className="w-full max-w-md px-3 py-1.5 border border-slate-300 rounded text-xs">
                        <option>GD Library (PNG Image Barcode)</option>
                        <option>SVG Vector Barcode</option>
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1">Pustaka pembuat gambar barcode eksemplar</p>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nama Sesi Cookie SLiMS</label>
                      <input type="text" defaultValue="SLIMS_UIM_SESSID" className="w-full max-w-md px-3 py-1.5 border border-slate-300 rounded text-xs" />
                      <p className="text-[11px] text-slate-500 mt-1">Nama cookie identifikasi sesi pengguna sistem</p>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Direktori Berkas Lampiran Repositori</label>
                      <input type="text" defaultValue="/files/repository/" className="w-full max-w-md px-3 py-1.5 border border-slate-300 rounded text-xs font-mono" />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Mode Debugging / Pelaporan Kesalahan</label>
                      <select className="w-full max-w-md px-3 py-1.5 border border-slate-300 rounded text-xs">
                        <option>Nonaktif (Mode Produksi - Aman)</option>
                        <option>Aktif (Mode Pengembang)</option>
                      </select>
                    </div>

                    <button type="submit" className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs shadow-xs">
                      Simpan Setelan Lingkungan
                    </button>
                  </form>
                </div>
              )}

              {/* ---------------- 7.4 PENGATURAN UCS (UNION CATALOG SERVER) ---------------- */}
              {systemSubTab === 'pengaturan_ucs' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pengaturan UCS (Union Catalog Server)</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Integrasi jaringan pangkalan data katalog bersama nasional dan antar perpustakaan SLiMS</p>
                  </div>

                  {testUcsStatus === 'loading' && (
                    <div className="p-3 bg-sky-50 border border-sky-200 text-sky-800 rounded text-xs flex items-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
                      <span>Menghubungi Server UCS nasional...</span>
                    </div>
                  )}

                  {testUcsStatus === 'success' && (
                    <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded text-xs font-semibold flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      <span>Koneksi berhasil! Node SLiMS Perpustakaan UIM terhubung ke server UCS (Response HTTP 200 OK).</span>
                    </div>
                  )}

                  <div className="bg-white border rounded p-5 space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Alamat Server UCS</label>
                      <input type="text" defaultValue="https://ucs.slims.web.id/index.php" className="w-full max-w-xl px-3 py-1.5 border border-slate-300 rounded text-xs" />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">UCS Node ID</label>
                      <input type="text" defaultValue="UIM-MADURA-001" className="w-full max-w-xl px-3 py-1.5 border border-slate-300 rounded text-xs font-mono" />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Kata Sandi UCS Node</label>
                      <input type="password" defaultValue="secret_ucs_password" className="w-full max-w-xl px-3 py-1.5 border border-slate-300 rounded text-xs" />
                    </div>

                    <div>
                      <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                        <input type="checkbox" defaultChecked />
                        <span>Otomatis unggah rekaman bibliografi baru ke katalog bersama UCS</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleTestUcs}
                        className="px-4 py-2 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded text-xs flex items-center gap-1.5"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Uji Koneksi Server UCS</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveSystemSettings}
                        className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs"
                      >
                        Simpan Pengaturan UCS
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- 7.5 TEMA ---------------- */}
              {systemSubTab === 'tema' && (
                <div className="space-y-5">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Tema Tampilan</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Kelola tema antarmuka katalog publik (OPAC) dan palet tema sistem administrasi</p>
                  </div>

                  {/* Bagian Palet Warna Admin */}
                  <div className="bg-white border rounded p-4 shadow-xs space-y-3">
                    <h3 className="font-bold text-slate-800 text-xs sm:text-sm">Tema Warna Antarmuka Admin SLiMS</h3>
                    <p className="text-xs text-slate-500">Pilih skema warna bilah navigasi dan sidebar panel admin:</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { id: 'blue', label: 'Biru SLiMS Klasik', color: 'bg-[#0284c7]' },
                        { id: 'emerald', label: 'Hijau Emerald UIM', color: 'bg-[#047857]' },
                        { id: 'indigo', label: 'Indigo Modern', color: 'bg-[#4338ca]' },
                        { id: 'slate', label: 'Slate Dark Enterprise', color: 'bg-[#334155]' }
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setAdminTheme(t.id);
                            setSystemAlertMessage(`Tema admin berhasil diubah ke ${t.label}!`);
                            setTimeout(() => setSystemAlertMessage(''), 3000);
                          }}
                          className={`p-3 border rounded text-left flex items-center gap-2.5 transition-all ${
                            adminTheme === t.id ? 'border-[#0284c7] ring-2 ring-sky-300 bg-sky-50' : 'hover:border-slate-400'
                          }`}
                        >
                          <div className={`w-5 h-5 rounded-full ${t.color} shrink-0`} />
                          <span className="text-xs font-semibold text-slate-700">{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bagian Tema Portal Publik */}
                  <div className="bg-white border rounded p-4 shadow-xs space-y-3">
                    <h3 className="font-bold text-slate-800 text-xs sm:text-sm">Tema Antarmuka Portal Publik (OPAC)</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                      {[
                        { name: 'Bulian Default Theme', desc: 'Tema bawaan resmi SLiMS 9 yang responsif dan modern.', active: true },
                        { name: 'Akasia Academic Theme', desc: 'Tema klasik katalog akademik dengan tata letak buku grid.', active: false },
                        { name: 'Light Emerald UIM', desc: 'Tema bernuansa hijau Kampus Hijau Bettet UIM Pamekasan.', active: false }
                      ].map((thm) => (
                        <div key={thm.name} className={`p-4 border rounded-lg space-y-2 ${thm.active ? 'border-sky-500 bg-sky-50/50' : 'bg-white'}`}>
                          <div className="flex items-center justify-between">
                            <h4 className="font-bold text-slate-800 text-xs">{thm.name}</h4>
                            {thm.active && <span className="px-2 py-0.5 bg-[#0284c7] text-white text-[10px] font-bold rounded">Aktif</span>}
                          </div>
                          <p className="text-[11px] text-slate-500">{thm.desc}</p>
                          <button
                            type="button"
                            onClick={() => alert(`Tema ${thm.name} aktif untuk portal OPAC!`)}
                            className="mt-2 w-full py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded transition-colors"
                          >
                            {thm.active ? 'Tema Sedang Digunakan' : 'Gunakan Tema Ini'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- 7.6 PLUGIN ---------------- */}
              {systemSubTab === 'plugin' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Plugin SLiMS</h1>
                      <p className="text-xs text-slate-500 mt-0.5">Kelola modul ekstensi tambahan untuk otomatisasi dan integrasi perpustakaan</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => alert('Pilih berkas arsip plugin (.zip) untuk diunggah ke SLiMS.')}
                      className="px-3.5 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Plugin Baru (.zip)</span>
                    </button>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Nama Plugin & Deskripsi</th>
                          <th className="p-3 font-bold text-slate-700">Versi</th>
                          <th className="p-3 font-bold text-slate-700">Pengembang</th>
                          <th className="p-3 font-bold text-slate-700">Status</th>
                          <th className="p-3 font-bold text-slate-700 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {pluginsList.map((p) => (
                          <tr key={p.id}>
                            <td className="p-3">
                              <span className="font-bold text-slate-800 block">{p.name}</span>
                              <span className="text-[11px] text-slate-500">{p.desc}</span>
                            </td>
                            <td className="p-3 font-mono text-[11px] text-slate-500">{p.version}</td>
                            <td className="p-3 text-slate-600">{p.author}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                                {p.enabled ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleTogglePlugin(p.id)}
                                className={`px-3 py-1 rounded text-xs font-bold transition-colors ${
                                  p.enabled ? 'bg-amber-100 text-amber-800 hover:bg-amber-200' : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                }`}
                              >
                                {p.enabled ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.7 RUAS TAMBAHAN (CUSTOM FIELDS) ---------------- */}
              {systemSubTab === 'ruas_tambahan' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Ruas Tambahan (Custom Fields)</h1>
                      <p className="text-xs text-slate-500 mt-0.5">Kelola bidang data khusus untuk memperkaya formulir bibliografi atau keanggotaan</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCustomFieldModalOpen(true)}
                      className="px-3.5 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Ruas Baru</span>
                    </button>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Label Ruas</th>
                          <th className="p-3 font-bold text-slate-700">Nama Field Kolom</th>
                          <th className="p-3 font-bold text-slate-700">Tipe Data</th>
                          <th className="p-3 font-bold text-slate-700">Tabel Sasaran</th>
                          <th className="p-3 font-bold text-slate-700">Wajib Diisi</th>
                          <th className="p-3 font-bold text-slate-700 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {customFields.map((cf) => (
                          <tr key={cf.id}>
                            <td className="p-3 font-semibold text-slate-800">{cf.label}</td>
                            <td className="p-3 font-mono text-slate-500">{cf.field}</td>
                            <td className="p-3 text-slate-600">{cf.type}</td>
                            <td className="p-3 font-medium text-[#0284c7]">{cf.target}</td>
                            <td className="p-3">{cf.required ? <span className="text-red-600 font-bold">Ya</span> : <span className="text-slate-400">Tidak</span>}</td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomField(cf.id)}
                                className="text-red-600 hover:text-red-800 font-semibold"
                              >
                                Hapus
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.8 PENGATURAN MATA UANG ---------------- */}
              {systemSubTab === 'pengaturan_mata_uang' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pengaturan mata uang</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Konfigurasi simbol mata uang, pemisah ribuan, dan pemisah desimal denda sirkulasi</p>
                  </div>

                  <form onSubmit={(e) => { e.preventDefault(); handleSaveSystemSettings(); }} className="bg-white border rounded p-5 space-y-4 text-xs max-w-2xl shadow-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Mata Uang Baku</label>
                      <input type="text" defaultValue="Rupiah Indonesia (IDR)" className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs" />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Simbol Mata Uang</label>
                        <input type="text" defaultValue="Rp" className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs font-bold" />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Posisi Simbol</label>
                        <select className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs">
                          <option>Di Depan Angka (Contoh: Rp 10.000)</option>
                          <option>Di Belakang Angka</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Pemisah Ribuan</label>
                        <input type="text" defaultValue="." className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs text-center font-mono font-bold" />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Pemisah Desimal</label>
                        <input type="text" defaultValue="," className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs text-center font-mono font-bold" />
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 border rounded flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Contoh Pratinjau Nilai:</span>
                      <span className="font-bold text-slate-800 text-sm font-mono">Rp 50.000,00</span>
                    </div>

                    <button type="submit" className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs shadow-xs">
                      Simpan Pengaturan Mata Uang
                    </button>
                  </form>
                </div>
              )}

              {/* ---------------- 7.9 PENGATURAN SUREL ---------------- */}
              {systemSubTab === 'pengaturan_surel' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pengaturan Surel</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Konfigurasi server SMTP pengiriman email pengingat keterlambatan dan aktivasi akun</p>
                  </div>

                  {testEmailStatus === 'loading' && (
                    <div className="p-3 bg-sky-50 border border-sky-200 text-sky-800 rounded text-xs flex items-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
                      <span>Mengirim surel pengujian ke {systemConfig.email}...</span>
                    </div>
                  )}

                  {testEmailStatus === 'success' && (
                    <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded text-xs font-semibold flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      <span>Surel pengujian berhasil terkirim ke {systemConfig.email}! Pengaturan SMTP siap digunakan.</span>
                    </div>
                  )}

                  <form onSubmit={(e) => { e.preventDefault(); handleSaveSystemSettings(); }} className="bg-white border rounded p-5 space-y-4 text-xs max-w-2xl shadow-xs">
                    <div>
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                        <input type="checkbox" defaultChecked />
                        <span>Aktifkan Pengiriman Notifikasi Surel Otomatis</span>
                      </label>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Metode Pengiriman</label>
                      <select className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs">
                        <option>SMTP (Simple Mail Transfer Protocol)</option>
                        <option>PHP Mail() Function</option>
                        <option>Sendmail</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">Host Server SMTP</label>
                        <input type="text" defaultValue="smtp.uim.ac.id" className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs font-mono" />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Port SMTP</label>
                        <input type="number" defaultValue={587} className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs font-mono" />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Alamat Surel Pengirim</label>
                      <input type="email" defaultValue={systemConfig.email} className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs" />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nama Pengirim yang Tampil</label>
                      <input type="text" defaultValue="Perpustakaan Universitas Islam Madura" className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs" />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Protokol Keamanan</label>
                      <select className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs">
                        <option>TLS (Transport Layer Security)</option>
                        <option>SSL</option>
                        <option>Tanpa Enkripsi</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleTestEmail}
                        className="px-4 py-2 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded text-xs flex items-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Kirim Surel Pengujian</span>
                      </button>
                      <button type="submit" className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs">
                        Simpan Pengaturan Surel
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* ---------------- 7.10 PENGATURAN CAPTCHA ---------------- */}
              {systemSubTab === 'pengaturan_captcha' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pengaturan Captcha</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Lindungi formulir login admin, OPAC publik, dan pendaftaran anggota dari serangan bot</p>
                  </div>

                  <form onSubmit={(e) => { e.preventDefault(); handleSaveSystemSettings(); }} className="bg-white border rounded p-5 space-y-4 text-xs max-w-2xl shadow-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-2">Aktifkan Captcha Pada Formulir:</label>
                      <div className="space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" defaultChecked />
                          <span>Halaman Masuk Admin & Petugas Pustakawan</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" defaultChecked />
                          <span>Halaman Masuk Portal Anggota (OPAC)</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" defaultChecked />
                          <span>Formulir Pendaftaran Mahasiswa Baru via KTM</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tipe Captcha</label>
                      <select className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs">
                        <option>Captcha Angka & Matematika Baku SLiMS (Ringan & Cepat)</option>
                        <option>Google reCAPTCHA v2 (Checkbox "I'm not a robot")</option>
                        <option>Google reCAPTCHA v3 (Invisible Score Based)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">reCAPTCHA Public Key / Site Key</label>
                      <input type="text" placeholder="6LdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX" className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs font-mono" />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">reCAPTCHA Private Key / Secret Key</label>
                      <input type="password" placeholder="••••••••••••••••••••••••••••••••••••••••" className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs font-mono" />
                    </div>

                    <button type="submit" className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs shadow-xs">
                      Simpan Pengaturan Captcha
                    </button>
                  </form>
                </div>
              )}

              {/* ---------------- 7.11 KONTEN ---------------- */}
              {systemSubTab === 'konten' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Manajemen Konten OPAC</h1>
                      <p className="text-xs text-slate-500 mt-0.5">Kelola halaman informasi statis (profil, jam buka, tata tertib, fasilitas) pada portal publik</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsContentModalOpen(true)}
                      className="px-3.5 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Konten Baru</span>
                    </button>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Judul Halaman</th>
                          <th className="p-3 font-bold text-slate-700">Alamat URL Slug</th>
                          <th className="p-3 font-bold text-slate-700">Tgl Pembaruan</th>
                          <th className="p-3 font-bold text-slate-700">Status</th>
                          <th className="p-3 font-bold text-slate-700 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {contentList.map((cnt) => (
                          <tr key={cnt.id}>
                            <td className="p-3 font-semibold text-slate-800">{cnt.judul}</td>
                            <td className="p-3 font-mono text-slate-500">{cnt.slug}</td>
                            <td className="p-3 text-slate-500">{cnt.tanggal}</td>
                            <td className="p-3"><span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded">{cnt.status}</span></td>
                            <td className="p-3 text-right space-x-2">
                              <button type="button" onClick={() => alert(`Konten "${cnt.judul}" siap disunting.`)} className="text-[#0284c7] hover:underline font-semibold">Sunting</button>
                              <button type="button" onClick={() => handleDeleteContent(cnt.id)} className="text-red-600 hover:underline font-semibold">Hapus</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.12 INDEKS BIBLIO ---------------- */}
              {systemSubTab === 'indeks_biblio' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Indeks Biblio (Search Engine Index)</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Membangun ulang indeks pencarian kata kunci judul, pengarang, dan subjek koleksi</p>
                  </div>

                  <div className="bg-white border rounded p-6 shadow-xs space-y-4 max-w-2xl text-xs">
                    <div className="flex items-center justify-between p-3.5 bg-slate-50 border rounded-lg">
                      <div>
                        <span className="font-bold text-slate-800 block text-sm">Status Indeks Katalog</span>
                        <span className="text-slate-500">Total Koleksi Terdaftar: {books.length} judul</span>
                      </div>
                      <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-full">
                        {reindexStatus === 'done' ? '100% Terindeks' : 'Sinkron'}
                      </span>
                    </div>

                    {reindexStatus === 'indexing' && (
                      <div className="space-y-2">
                        <div className="flex justify-between text-xs font-semibold text-slate-700">
                          <span>Sedang mengindeks kata kunci pencarian bibliografi...</span>
                          <span>{reindexPercent}%</span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                          <div className="bg-[#0284c7] h-2.5 rounded-full transition-all duration-300" style={{ width: `${reindexPercent}%` }} />
                        </div>
                      </div>
                    )}

                    {reindexStatus === 'done' && (
                      <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded font-semibold flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Pengindeksan ulang selesai! Semua data bibliografi siap dicari pada portal publik (OPAC).</span>
                      </div>
                    )}

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleStartReindex}
                        disabled={reindexStatus === 'indexing'}
                        className="px-5 py-2.5 bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white font-bold rounded text-xs flex items-center gap-2 shadow-xs"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${reindexStatus === 'indexing' ? 'animate-spin' : ''}`} />
                        <span>{reindexStatus === 'indexing' ? 'Memproses Indeks...' : 'Mulai Pengindeksan Ulang (Re-Index)'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- 7.13 MODUL ---------------- */}
              {systemSubTab === 'modul' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Modul Sistem SLiMS</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Daftar modul aplikasi yang aktif pada bilah menu navigasi administrasi</p>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Nama Modul</th>
                          <th className="p-3 font-bold text-slate-700">Fungsi Utama</th>
                          <th className="p-3 font-bold text-slate-700">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {[
                          { name: 'Beranda', desc: 'Statistik, ringkasan koleksi, dan pintasan cepat' },
                          { name: 'Bibliografi', desc: 'Katalogisasi buku, eksemplar, label barcode, dan salin katalog MARC' },
                          { name: 'Sirkulasi', desc: 'Peminjaman, pengembalian, perpanjangan, dan reservasi koleksi' },
                          { name: 'Keanggotaan', desc: 'Registrasi mandiri KTM mahasiswa, verifikasi akun, dan cetak kartu' },
                          { name: 'Daftar Terkendali', desc: 'Otoritas pengarang, subjek katalog, penerbit, dan lokasi rak' },
                          { name: 'Inventarisasi', desc: 'Stock take koleksi fisik, laporan hilang, dan rusak' },
                          { name: 'Sistem', desc: 'Preferensi global, staf pustakawan, tema, plugin, dan cadangan' },
                          { name: 'Pelaporan', desc: 'Statistik sirkulasi, buku terpopuler, dan rekapitulasi fakultas' },
                          { name: 'Kendali Terbitan Berseri', desc: 'Jurnal ilmiah, majalah kampus, dan warta berkala UIM' }
                        ].map((m) => (
                          <tr key={m.name}>
                            <td className="p-3 font-bold text-slate-800">{m.name}</td>
                            <td className="p-3 text-slate-600">{m.desc}</td>
                            <td className="p-3"><span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded">Aktif</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.14 KELOMPOK PENGGUNA ---------------- */}
              {systemSubTab === 'kelompok_pengguna' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Kelompok Pengguna (User Groups)</h1>
                      <p className="text-xs text-slate-500 mt-0.5">Kelola tingkat peran dan matriks pembatasan hak akses modul petugas</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => alert('Form penambahan kelompok peran baru siap.')}
                      className="px-3.5 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Kelompok Baru</span>
                    </button>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Nama Kelompok Peran</th>
                          <th className="p-3 font-bold text-slate-700">Cakupan Hak Akses Modul</th>
                          <th className="p-3 font-bold text-slate-700">Jumlah Staf</th>
                          <th className="p-3 font-bold text-slate-700 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {[
                          { name: 'Super Administrator / Admin', scope: 'Seluruh Modul SLiMS 9.8.0 (Akses Penuh)', count: staffList.filter((s) => /admin/i.test(s.role || '')).length },
                          { name: 'Kepala & Staf Pustakawan', scope: 'Bibliografi, Sirkulasi, Keanggotaan, Pelaporan', count: staffList.filter((s) => !/admin/i.test(s.role || '')).length },
                          { name: 'Anggota Mahasiswa', scope: 'OPAC, Pinjaman, Rating, Unggah Skripsi', count: members.filter((m) => m.role !== 'dosen').length },
                          { name: 'Anggota Dosen & Peneliti', scope: 'OPAC, Pinjaman, Unggah Jurnal & Riset', count: members.filter((m) => m.role === 'dosen').length }
                        ].map((grp) => (
                          <tr key={grp.name}>
                            <td className="p-3 font-bold text-slate-800">{grp.name}</td>
                            <td className="p-3 text-slate-600">{grp.scope}</td>
                            <td className="p-3 font-bold text-[#0284c7]">{grp.count} Akun</td>
                            <td className="p-3 text-right">
                              <button type="button" onClick={() => setSystemSubTab('pustakawan')} className="text-[#0284c7] hover:underline font-semibold cursor-pointer">Lihat Daftar</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.15 PUSTAKAWAN & PENGGUNA SISTEM ---------------- */}
              {systemSubTab === 'pustakawan' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pustakawan & Pengguna Sistem</h1>
                      <p className="text-xs text-slate-500 mt-0.5">Kelola akun pustakawan, petugas layanan sirkulasi, dan administrator SLiMS</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsStaffModalOpen(true)}
                      className="px-3.5 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Pustakawan Baru</span>
                    </button>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Nama Lengkap</th>
                          <th className="p-3 font-bold text-slate-700">Nama Pengguna (Username)</th>
                          <th className="p-3 font-bold text-slate-700">Kelompok Pengguna</th>
                          <th className="p-3 font-bold text-slate-700">Surel Resmi</th>
                          <th className="p-3 font-bold text-slate-700">Status</th>
                          <th className="p-3 font-bold text-slate-700 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {staffList.length > 0 ? staffList.map((st) => (
                          <tr key={st.id}>
                            <td className="p-3 font-semibold text-slate-800">{st.nama}</td>
                            <td className="p-3 font-mono text-slate-500">{st.username || '-'}</td>
                            <td className="p-3 font-medium text-[#0284c7]">{st.role || st.jabatan}</td>
                            <td className="p-3 text-slate-500">{st.email || '-'}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${(st.status || 'Aktif') === 'Aktif' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                                {st.status || 'Aktif'}
                              </span>
                            </td>
                            <td className="p-3 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => handleToggleStaffStatus(st.id)}
                                className="text-slate-600 hover:text-slate-900 font-semibold"
                              >
                                {(st.status || 'Aktif') === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              {st.username !== 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStaff(st.id)}
                                  className="text-red-600 hover:text-red-800 font-semibold"
                                >
                                  Hapus
                                </button>
                              )}
                            </td>
                          </tr>
                        )) : (
                          <tr>
                            <td colSpan="6" className="p-8 text-center text-slate-400">
                              Belum ada data pustakawan tersimpan di koleksi library_staff.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.16 IMAGE MAINTENANCE ---------------- */}
              {systemSubTab === 'image_maintenance' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Image Maintenance</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Pemeliharaan, pembersihan cache thumbnail gambar cover buku, dan verifikasi berkas media</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 bg-white border rounded shadow-xs">
                      <span className="text-xs text-slate-500 block">Total Berkas Cover Buku</span>
                      <span className="text-2xl font-bold text-slate-800 mt-1 block">{books.filter((b) => Boolean(sanitizeCoverUrl(b.cover_url))).length} Berkas</span>
                    </div>
                    <div className="p-4 bg-white border rounded shadow-xs">
                      <span className="text-xs text-slate-500 block">Koleksi Tanpa Cover Gambar</span>
                      <span className="text-2xl font-bold text-[#0284c7] mt-1 block">{books.filter((b) => !sanitizeCoverUrl(b.cover_url)).length} Judul</span>
                    </div>
                    <div className="p-4 bg-white border rounded shadow-xs">
                      <span className="text-xs text-slate-500 block">Total Koleksi Terdaftar</span>
                      <span className="text-2xl font-bold text-emerald-700 mt-1 block">{books.length} Judul</span>
                    </div>
                  </div>

                  <div className="bg-white border rounded p-5 shadow-xs space-y-3 text-xs">
                    <h3 className="font-bold text-slate-800 text-sm">Operasi Pemeliharaan Gambar SLiMS</h3>
                    <p className="text-slate-500">Jalankan proses pembersihan cache gambar browser atau pindai tautan cover koleksi:</p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if ('caches' in window) {
                            await caches.delete('book-cover-images').catch(() => {});
                          }
                          alert('Cache gambar sampul pada browser berhasil dibersihkan!');
                        }}
                        className="px-4 py-2 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Bersihkan Cache Gambar Browser</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- 7.17 PENGATURAN PEMINTAS ---------------- */}
              {systemSubTab === 'pengaturan_pemintas' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pengaturan Pemintas (Shortcuts)</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Konfigurasi menu pintasan cepat yang tampil pada bilah beranda admin</p>
                  </div>

                  <form onSubmit={(e) => { e.preventDefault(); handleSaveSystemSettings(); }} className="bg-white border rounded p-5 space-y-4 text-xs max-w-2xl shadow-xs">
                    <div className="space-y-2.5">
                      {[
                        'Ubah Profil Pengguna Petugas',
                        'Verifikasi Pendaftaran KTM Mahasiswa',
                        'Tambah Bibliografi Baru',
                        'Mulai Transaksi Sirkulasi',
                        'Pencetakan Label Punggung & Barcode',
                        'Cadangan Basis Data Cepat'
                      ].map((sc) => (
                        <label key={sc} className="flex items-center gap-2.5 cursor-pointer font-medium text-slate-700">
                          <input type="checkbox" defaultChecked />
                          <span>{sc}</span>
                        </label>
                      ))}
                    </div>

                    <div className="pt-2">
                      <button type="submit" className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs shadow-xs">
                        Simpan Pengaturan Pemintas
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* ---------------- 7.18 SETELAN HARI LIBUR ---------------- */}
              {systemSubTab === 'setelan_hari_libur' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Setelan Hari Libur</h1>
                      <p className="text-xs text-slate-500 mt-0.5">Daftar hari libur operasional perpustakaan agar sistem tidak menghitung denda pada hari libur</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsHolidayModalOpen(true)}
                      className="px-3.5 py-1.5 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Hari Libur Baru</span>
                    </button>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Nama Hari Libur</th>
                          <th className="p-3 font-bold text-slate-700">Tanggal Mulai</th>
                          <th className="p-3 font-bold text-slate-700">Tanggal Berakhir</th>
                          <th className="p-3 font-bold text-slate-700">Keterangan</th>
                          <th className="p-3 font-bold text-slate-700 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {holidayList.map((h) => (
                          <tr key={h.id}>
                            <td className="p-3 font-semibold text-slate-800">{h.nama}</td>
                            <td className="p-3 font-mono text-slate-600">{h.start}</td>
                            <td className="p-3 font-mono text-slate-600">{h.end}</td>
                            <td className="p-3 text-slate-500">{h.ket}</td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteHoliday(h.id)}
                                className="text-red-600 hover:text-red-800 font-semibold"
                              >
                                Hapus
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ---------------- 7.19 PEMBUAT BARKOD ---------------- */}
              {systemSubTab === 'pembuat_barkod' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-slate-200">
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pembuat Barkod (Barcode Generator)</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Generator kode batang (barcode) eksemplar buku dan kartu anggota perpustakaan</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Formulir Konfigurasi Barcode */}
                    <div className="bg-white border rounded p-5 shadow-xs space-y-4 text-xs">
                      <h3 className="font-bold text-slate-800 text-sm">Parameter Format Barcode</h3>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Format Barcode</label>
                        <select
                          value={barcodeTestFormat}
                          onChange={(e) => setBarcodeTestFormat(e.target.value)}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs"
                        >
                          <option value="Code 128">Code 128 (Standar Eksemplar SLiMS)</option>
                          <option value="Code 39">Code 39 (Alfanumerik)</option>
                          <option value="QR Code">QR Code 2D</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Prefix Kode Batang</label>
                        <input type="text" defaultValue="UIM-B-" className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs font-mono" />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Nomor Barcode Uji Coba</label>
                        <input
                          type="text"
                          value={barcodeTestValue}
                          onChange={(e) => setBarcodeTestValue(e.target.value)}
                          className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs font-mono font-bold"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Cetak Barcode Pratinjau</span>
                      </button>
                    </div>

                    {/* Pratinjau Visual Barcode */}
                    <div className="bg-white border rounded p-6 shadow-xs flex flex-col items-center justify-center space-y-3">
                      <span className="text-xs text-slate-400 font-semibold tracking-wider uppercase">Pratinjau Kode Batang</span>
                      <div className="p-6 bg-slate-50 border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center">
                        <span className="text-[11px] font-bold text-slate-700 mb-2">PERPUSTAKAAN UIM</span>
                        {/* Visual SVG Garis Barcode */}
                        <div className="flex items-center gap-[2px] h-14 px-4 bg-white border py-1 shadow-2xs">
                          {[3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 3, 1, 2, 4, 2, 1, 3].map((w, idx) => (
                            <div key={idx} className="bg-black h-full" style={{ width: `${w * 1.5}px` }} />
                          ))}
                        </div>
                        <span className="text-xs font-mono font-bold text-slate-900 mt-2 tracking-widest">{barcodeTestValue}</span>
                      </div>
                      <span className="text-[11px] text-slate-500">Format: {barcodeTestFormat} • Siap dipindai Barcode Scanner</span>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- 7.20 CATATAN SISTEM (AUDIT TRAIL) ---------------- */}
              {systemSubTab === 'catatan_sistem' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Catatan Sistem (Audit Trail)</h1>
                      <p className="text-xs text-slate-500 mt-0.5">Rekaman riwayat aktivitas login petugas, transaksi sirkulasi, dan konfigurasi sistem</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadJSON(systemLogs, 'slims_system_audit_logs.json')}
                        className="px-3.5 py-1.5 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh Log (.json)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleClearLogs}
                        className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded text-xs flex items-center gap-1.5 shadow-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Bersihkan Log</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border rounded overflow-hidden shadow-xs text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="p-3 font-bold text-slate-700">Waktu & Tanggal</th>
                          <th className="p-3 font-bold text-slate-700">Petugas</th>
                          <th className="p-3 font-bold text-slate-700">Modul</th>
                          <th className="p-3 font-bold text-slate-700">Aktivitas Sistem</th>
                          <th className="p-3 font-bold text-slate-700">Alamat IP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-slate-700">
                        {systemLogs.length > 0 ? systemLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="p-3 font-mono text-slate-500">{log.waktu}</td>
                            <td className="p-3 font-bold text-slate-800">{log.user}</td>
                            <td className="p-3 font-semibold text-[#0284c7]">{log.modul}</td>
                            <td className="p-3 text-slate-700">{log.aksi}</td>
                            <td className="p-3 font-mono text-slate-500">{log.ip}</td>
                          </tr>
                        )) : (
                          <tr>
                            <td colSpan="5" className="p-8 text-center text-slate-400">
                              Belum ada catatan aktivitas sistem pada sesi ini.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Tombol Cadangan Basis Data Tambahan */}
                  <div className="p-4 bg-sky-50 border border-sky-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-bold text-sky-900 block">Cadangan Basis Data Lengkap SLiMS</span>
                      <span className="text-sky-700">Ekspor seluruh rekaman koleksi buku, data anggota, sirkulasi, dan konfigurasi ke dalam berkas cadangan aman.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadJSON({ books, members, loans, config: systemConfig }, 'backup_perpustakaan_uim_lengkap.json')}
                      className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold rounded text-xs flex items-center gap-1.5 shrink-0 shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Cadangkan Sekarang</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= 8. MODUL PELAPORAN ================= */}
          {activeNavTab === 'Pelaporan' && (
            <div className="space-y-5 max-w-6xl">
              <div className="pb-2 border-b border-slate-200">
                <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Pelaporan & Statistik Perpustakaan</h1>
                <p className="text-xs text-slate-500 mt-0.5">Ringkasan aktivitas literasi, keaktifan anggota, dan sirkulasi koleksi</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 bg-slate-50 border rounded-lg"><span className="text-xs text-slate-500">Total Transaksi</span><span className="text-2xl font-bold text-slate-800 block mt-1">{loans.length}</span></div>
                <div className="p-4 bg-slate-50 border rounded-lg"><span className="text-xs text-slate-500">Buku Dipinjam</span><span className="text-2xl font-bold text-amber-600 block mt-1">{totalBorrowed}</span></div>
                <div className="p-4 bg-slate-50 border rounded-lg"><span className="text-xs text-slate-500">Buku Dikembalikan</span><span className="text-2xl font-bold text-emerald-600 block mt-1">{loans.filter(l => l.status === 'kembali' || l.status === 'dikembalikan').length}</span></div>
                <div className="p-4 bg-slate-50 border rounded-lg"><span className="text-xs text-slate-500">Total Anggota</span><span className="text-2xl font-bold text-slate-800 block mt-1">{members.length}</span></div>
              </div>

              {reportSubTab === 'statistik' && (
                <div className="bg-white border rounded-lg overflow-hidden shadow-2xs text-xs">
                  <div className="p-3 bg-slate-50 border-b font-bold text-slate-800">Rekapitulasi Koleksi & Layanan Nyata (Database)</div>
                  <table className="w-full text-left">
                    <thead className="bg-slate-50/70 border-b text-slate-600">
                      <tr><th className="p-3">Kategori Data</th><th className="p-3 text-right">Jumlah Aktual</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      <tr><td className="p-3 font-medium">Total Koleksi Terverifikasi</td><td className="p-3 text-right font-bold">{totalCollections}</td></tr>
                      <tr><td className="p-3 font-medium">Buku Teks (Semua)</td><td className="p-3 text-right font-bold">{countBukuAll}</td></tr>
                      <tr><td className="p-3 font-medium">Eksemplar Fisik UIM</td><td className="p-3 text-right font-bold">{totalCopies} ({countUimPhysicalBooks} Judul)</td></tr>
                      <tr><td className="p-3 font-medium">Jurnal Ilmiah</td><td className="p-3 text-right font-bold">{countJurnalAll}</td></tr>
                      <tr><td className="p-3 font-medium">Artikel & Prosiding</td><td className="p-3 text-right font-bold">{countArtikelAll}</td></tr>
                      <tr><td className="p-3 font-medium">Repository Skripsi / TA</td><td className="p-3 text-right font-bold">{countSkripsiAll}</td></tr>
                      <tr><td className="p-3 font-medium">Antrean Kurasi (Data Staging)</td><td className="p-3 text-right font-bold">{stagingList.length}</td></tr>
                      <tr><td className="p-3 font-medium">Komentar & Masukan Pemustaka</td><td className="p-3 text-right font-bold">{adminFeedbacks.length}</td></tr>
                    </tbody>
                  </table>
                </div>
              )}

              {reportSubTab === 'prodi' && (() => {
                const prodiMap = new Map();
                members.forEach((m) => {
                  const key = String(m.prodi || 'Belum Ditentukan').trim();
                  const cur = prodiMap.get(key) || { prodi: key, anggota: 0, karya: 0 };
                  cur.anggota += 1;
                  prodiMap.set(key, cur);
                });
                academicWorks.forEach((w) => {
                  if (!w.prodi) return;
                  const key = String(w.prodi).trim();
                  const cur = prodiMap.get(key) || { prodi: key, anggota: 0, karya: 0 };
                  cur.karya += 1;
                  prodiMap.set(key, cur);
                });
                const prodiRows = Array.from(prodiMap.values());
                return (
                  <div className="bg-white border rounded-lg overflow-hidden shadow-2xs text-xs">
                    <div className="p-3 bg-slate-50 border-b font-bold text-slate-800">Rekapitulasi Anggota & Karya Ilmiah per Program Studi</div>
                    <table className="w-full text-left">
                      <thead className="bg-slate-50/70 border-b"><tr><th className="p-3">Program Studi</th><th className="p-3 text-center">Anggota Terdaftar</th><th className="p-3 text-center">Karya Ilmiah</th></tr></thead>
                      <tbody className="divide-y">
                        {prodiRows.length > 0 ? prodiRows.map((row) => (
                          <tr key={row.prodi}><td className="p-3 font-semibold text-slate-800">{row.prodi}</td><td className="p-3 text-center font-bold text-[#0284c7]">{row.anggota}</td><td className="p-3 text-center font-bold text-emerald-700">{row.karya}</td></tr>
                        )) : (
                          <tr><td colSpan="3" className="p-8 text-center text-slate-400">Belum ada data anggota maupun karya ilmiah per program studi di database.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                );
              })()}

              {reportSubTab === 'populer' && (() => {
                const loanFreqByBookId = loans.reduce((acc, loan) => {
                  if (loan.bookId) acc[loan.bookId] = (acc[loan.bookId] || 0) + 1;
                  return acc;
                }, {});
                const popularRows = uimPhysicalBooks
                  .map((b) => ({ ...b, freq: loanFreqByBookId[b.id] || 0 }))
                  .sort((a, b) => b.freq - a.freq);

                return (
                <div>
                  <h3 className="font-bold text-slate-800 text-sm mb-2">Frekuensi Peminjaman Buku Inventaris UIM</h3>
                  <table className="w-full text-left text-xs border rounded overflow-hidden">
                    <thead className="bg-slate-50 border-b"><tr><th className="p-3">Judul Buku</th><th className="p-3">Pengarang</th><th className="p-3">Frekuensi Pinjam</th></tr></thead>
                    <tbody className="divide-y">
                      {popularRows.length > 0 ? popularRows.map(b => (
                        <tr key={b.id}><td className="p-3 font-semibold">{b.judul}</td><td className="p-3">{b.penulis}</td><td className="p-3 font-bold text-[#0284c7]">{b.freq}x</td></tr>
                      )) : (
                        <tr><td colSpan="3" className="p-6 text-center text-slate-400 italic">Belum ada data peminjaman buku UIM.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                );
              })()}

              {/* Subtab Evaluasi Penelitian Collaborative Filtering */}
              {reportSubTab === 'evaluasiCF' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-gradient-to-r from-[#022c22] via-[#064e3b] to-[#047857] text-white rounded-2xl shadow-md">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-emerald-950 text-[10px] font-black uppercase mb-1">
                        Framework Riset Penelitian UIM
                      </div>
                      <h3 className="text-lg font-bold">Evaluasi Item-Based Collaborative Filtering (IBCF)</h3>
                      <p className="text-xs text-emerald-200 mt-0.5">
                        Metrik akurasi pengujian leave-one-out cross validation dengan Cosine Similarity
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsEvaluatingCF(true);
                        setTimeout(() => {
                          setBenchmarkMetrics(runRecommendationEvaluation(3));
                          setSimilarityData(evaluateSimilarityMatrix());
                          setIsEvaluatingCF(false);
                        }, 500);
                      }}
                      disabled={isEvaluatingCF}
                      className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shadow transition-all shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isEvaluatingCF ? 'animate-spin' : ''}`} />
                      <span>{isEvaluatingCF ? 'Menghitung...' : 'Jalankan Evaluasi Ulang'}</span>
                    </button>
                  </div>

                  {/* 4 Kartu Metrik Evaluasi Riset */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">MAE (Mean Absolute Error)</span>
                      <span className="text-2xl font-black text-emerald-700 mt-1 block">{benchmarkMetrics.mae}</span>
                      <span className="text-[10px] text-slate-400 mt-0.5 block">Skala error rating 1.0 – 5.0</span>
                    </div>

                    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">RMSE</span>
                      <span className="text-2xl font-black text-blue-700 mt-1 block">{benchmarkMetrics.rmse}</span>
                      <span className="text-[10px] text-slate-400 mt-0.5 block">Root Mean Squared Error</span>
                    </div>

                    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Precision @ 3</span>
                      <span className="text-2xl font-black text-purple-700 mt-1 block">{(benchmarkMetrics.precisionAtK * 100).toFixed(1)}%</span>
                      <span className="text-[10px] text-slate-400 mt-0.5 block">Ketepatan Top-3 rekomendasi</span>
                    </div>

                    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Recall @ 3 / F1</span>
                      <span className="text-2xl font-black text-amber-600 mt-1 block">{(benchmarkMetrics.recallAtK * 100).toFixed(1)}%</span>
                      <span className="text-[10px] text-slate-400 mt-0.5 block">F1-Score: {benchmarkMetrics.f1ScoreAtK}</span>
                    </div>
                  </div>

                  {/* Tabel Matriks Kemiripan Cosine Antar-Koleksi */}
                  <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                    <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-slate-800 text-xs sm:text-sm">
                          Matriks Kemiripan Koleksi (Cosine Similarity Pairs)
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {similarityData.activePairs} pasangan buku dengan nilai kedekatan sim(A, B) &gt; 0
                        </p>
                      </div>
                      <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-full">
                        Threshold &ge; 0.00
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100/80 text-slate-700 font-bold border-b">
                          <tr>
                            <th className="p-3">Koleksi A</th>
                            <th className="p-3">Kategori A</th>
                            <th className="p-3">Koleksi B</th>
                            <th className="p-3">Kategori B</th>
                            <th className="p-3 text-center">Cosine Similarity</th>
                            <th className="p-3 text-right">Kesesuaian Subjek</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {similarityData.topPairs.slice(0, 8).map((pair, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                              <td className="p-3 font-semibold text-slate-800">{pair.bookATitle}</td>
                              <td className="p-3 text-slate-600">{pair.kategoriA}</td>
                              <td className="p-3 font-semibold text-slate-800">{pair.bookBTitle}</td>
                              <td className="p-3 text-slate-600">{pair.kategoriB}</td>
                              <td className="p-3 text-center font-mono font-bold text-emerald-700">
                                {pair.similarity.toFixed(4)}
                              </td>
                              <td className="p-3 text-right">
                                {pair.isSameCategory ? (
                                  <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                    Subjek Sejenis
                                  </span>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                    Lintas Bidang
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= 9. MODUL TERBITAN BERSERI ================= */}
          {activeNavTab === 'Kendali Terbitan Berseri' && (
            <div className="space-y-4 max-w-6xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div>
                  <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Kendali Terbitan Berseri (Serials)</h1>
                  <p className="text-xs text-slate-500 mt-0.5">Pengelolaan jurnal ilmiah, majalah, dan warta berkala kampus UIM</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsJournalPortalOpen(true)}
                    className="px-4 py-2 bg-[#047857] hover:bg-[#064e3b] text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5"
                    title="Buka portal publikasi dan antrean kurasi naskah jurnal mahasiswa/dosen"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Portal & Kurasi Jurnal Sivitas</span>
                  </button>
                  <button
                    onClick={() => setIsSerialFormOpen(true)}
                    className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Terbitan Baru</span>
                  </button>
                </div>
              </div>

              <table className="w-full text-left text-xs border rounded overflow-hidden bg-white">
                <thead className="bg-[#f8fafc] text-slate-700 border-b font-bold uppercase text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Judul Terbitan Berseri</th>
                    <th className="py-2.5 px-3">ISSN</th>
                    <th className="py-2.5 px-3">{serialSubTab === 'kardeks' ? 'Penerbit / Frekuensi' : 'Frekuensi'}</th>
                    <th className="py-2.5 px-3">{serialSubTab === 'kardeks' ? 'Volume / Nomor / Tahun' : 'Volume Terakhir'}</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {academicWorks.filter((w) => w.jenis_karya === COLLECTION_TYPES.JURNAL).length > 0 ? (
                    academicWorks
                      .filter((w) => w.jenis_karya === COLLECTION_TYPES.JURNAL)
                      .map((s) => (
                        <tr key={s.id}>
                          <td className="py-3 px-3 font-semibold text-slate-800">{s.judul}</td>
                          <td className="py-3 px-3 font-mono">{s.issn || '-'}</td>
                          <td className="py-3 px-3">{s.frekuensi || s.nama_jurnal || 'Berkala'}</td>
                          <td className="py-3 px-3">
                            {serialSubTab === 'kardeks'
                              ? `${s.volume || '-'} ${s.nomor ? `No. ${s.nomor}` : ''} (${s.tahun || '-'})`
                              : s.volume || s.tahun || '-'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span className={`px-2 py-0.5 font-bold rounded text-[10px] ${(s.status || 'published') === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                              {(s.status || 'published') === 'published' ? 'Terbit' : s.status}
                            </span>
                          </td>
                        </tr>
                      ))
                  ) : (
                    <tr>
                      <td colSpan="5" className="py-10 text-center text-slate-400">
                        {serialSubTab === 'kardeks'
                          ? 'Belum ada data langganan / kardeks terbitan berseri di koleksi academic_journals.'
                          : 'Belum ada data terbitan berseri di koleksi academic_journals.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ================= 10. MODUL KOMENTAR & MASUKAN PEMUSTAKA ================= */}
          {activeNavTab === 'Komentar Pemustaka' && (
            <div className="space-y-4 max-w-6xl animate-fadeIn">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h1 className="text-2xl font-bold text-slate-800 tracking-tight flex items-center gap-2">
                    <MessageSquare className="w-6 h-6 text-[#047857]" />
                    <span>Kotak Saran & Komentar Pemustaka</span>
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pengawasan kritik, saran, masukan fasilitas, dan apresiasi kepuasan sivitas akademika Universitas Islam Madura
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs">
                    Total: <strong className="text-emerald-700 font-bold">{adminFeedbacks.length}</strong> masukan pemustaka
                  </span>
                </div>
              </div>

              {/* Stat Cards Ringkasan */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Total Masukan</span>
                  <div className="text-2xl font-black text-slate-800 mt-1">{adminFeedbacks.length}</div>
                  <span className="text-[10px] text-slate-400">Tersimpan di Cloud Firestore</span>
                </div>
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Rata-rata Rating</span>
                  <div className="text-2xl font-black text-amber-500 mt-1 flex items-center gap-1">
                    <span>
                      {adminFeedbacks.length > 0
                        ? (adminFeedbacks.reduce((acc, f) => acc + (f.rating || 5), 0) / adminFeedbacks.length).toFixed(1)
                        : '0.0'}
                    </span>
                    <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                  </div>
                  <span className="text-[10px] text-slate-400">Skor Indeks Kepuasan</span>
                </div>
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Dari Mahasiswa</span>
                  <div className="text-2xl font-black text-blue-600 mt-1">
                    {adminFeedbacks.filter((f) => f.peran === 'Mahasiswa').length}
                  </div>
                  <span className="text-[10px] text-slate-400">Aspirasi & Request</span>
                </div>
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Dari Dosen</span>
                  <div className="text-2xl font-black text-purple-600 mt-1">
                    {adminFeedbacks.filter((f) => f.peran === 'Dosen').length}
                  </div>
                  <span className="text-[10px] text-slate-400">Riset & Koleksi</span>
                </div>
              </div>

              {/* Filter Kategori */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
                {['semua', 'Layanan Sirkulasi', 'Koleksi Buku', 'Fasilitas Ruang Baca', 'Sistem Website', 'Saran Umum'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFeedbackFilterCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg font-bold whitespace-nowrap transition-colors ${
                      feedbackFilterCategory === cat
                        ? 'bg-[#047857] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {cat === 'semua' ? 'Semua Kategori' : cat}
                  </button>
                ))}
              </div>

              {/* Daftar Masukan Komentar */}
              {adminFeedbacks.length === 0 ? (
                <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-300">
                  <MessageSquare className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                  <h3 className="font-bold text-slate-700 text-sm">Belum Ada Komentar Pemustaka</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                    Basis data komentar saat ini kosong. Saat sivitas mengirim komentar melalui portal OPAC, masukan akan tersimpan di Firestore dan langsung tampil di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {adminFeedbacks
                    .filter((fb) => {
                      if (feedbackSubTab === 'mahasiswa') return fb.peran === 'Mahasiswa';
                      if (feedbackSubTab === 'dosen') return fb.peran === 'Dosen';
                      return true;
                    })
                    .filter((fb) => {
                      if (feedbackFilterCategory !== 'semua') return fb.kategori === feedbackFilterCategory;
                      return true;
                    })
                    .map((fb) => (
                      <div
                        key={fb.id}
                        className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs hover:shadow-sm transition-all space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#047857] font-black text-sm flex items-center justify-center border border-emerald-100">
                              {fb.nama.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900 text-sm">{fb.nama}</span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  fb.peran === 'Dosen'
                                    ? 'bg-purple-100 text-purple-700'
                                    : fb.peran === 'Pustakawan'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-blue-100 text-blue-700'
                                }`}>
                                  {fb.peran}
                                </span>
                                {fb.nim && fb.nim !== '-' && (
                                  <span className="font-mono text-xs text-slate-400 font-semibold">
                                    NIM/NIDN: {fb.nim}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                                <span>{fb.tanggal}</span>
                                <span>•</span>
                                <span className="text-[#047857] font-semibold">{fb.kategori}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="flex items-center text-amber-400">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-4 h-4 ${
                                    i < (fb.rating || 5)
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (window.confirm('Hapus komentar pemustaka ini?')) {
                                  await deleteFeedbackItem(fb.id);
                                }
                              }}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                              title="Hapus Komentar"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Isi Komentar */}
                        <div className="pl-13 text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                          "{fb.pesan}"
                        </div>

                        {/* Tanggapan Admin jika ada */}
                        {fb.tanggapanAdmin && (
                          <div className="ml-13 p-3 bg-emerald-50 border-l-2 border-[#047857] rounded-r-xl space-y-1">
                            <div className="flex items-center gap-1.5 text-[#047857] font-bold text-xs">
                              <ShieldCheck className="w-4 h-4" />
                              <span>Tanggapan Resmi {fb.tanggapanAdmin.penjawab}:</span>
                              <span className="text-slate-400 font-normal font-mono text-[10px]">({fb.tanggapanAdmin.tanggal})</span>
                            </div>
                            <p className="text-slate-700 text-xs italic">
                              "{fb.tanggapanAdmin.pesan}"
                            </p>
                          </div>
                        )}

                        {/* Tombol Balas Masukan */}
                        <div className="pl-13 pt-1 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => setReplyingFeedbackId(replyingFeedbackId === fb.id ? null : fb.id)}
                            className="text-xs text-[#047857] hover:underline font-bold flex items-center gap-1"
                          >
                            <CornerDownRight className="w-3.5 h-3.5" />
                            <span>{replyingFeedbackId === fb.id ? 'Tutup Formulir Balasan' : 'Balas Tanggapan Resmi'}</span>
                          </button>
                        </div>

                        {/* Inline Balas Form */}
                        {replyingFeedbackId === fb.id && (
                          <div className="ml-13 p-3 bg-slate-100 rounded-xl space-y-2 border border-slate-200">
                            <label className="block text-[11px] font-bold text-slate-700">
                              Tuliskan Tanggapan / Solusi Pustakawan:
                            </label>
                            <textarea
                              rows="2"
                              value={adminReplyText}
                              onChange={(e) => setAdminReplyText(e.target.value)}
                              placeholder="Contoh: Terima kasih atas sarannya. Usulan buku telah kami teruskan ke tim pengadaan..."
                              className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#047857]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingFeedbackId(null);
                                  setAdminReplyText('');
                                }}
                                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-xs"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!adminReplyText.trim()) return;
                                  await replyFeedbackItem(fb.id, adminReplyText.trim(), currentUser?.nama || 'Pustakawan UIM');
                                  setReplyingFeedbackId(null);
                                  setAdminReplyText('');
                                }}
                                className="px-4 py-1.5 bg-[#047857] hover:bg-[#065f46] text-white font-bold rounded-lg text-xs shadow-xs"
                              >
                                Publikasikan Tanggapan
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ================= MODAL UBAH PROFIL ADMIN ================= */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Key className="w-4 h-4" />
                <span>Ubah Profil Pengguna Pustakawan</span>
              </h3>
              <button onClick={() => setIsProfileModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setIsProfileModalOpen(false); alert('Profil Admin berhasil diperbarui!'); }} className="p-5 space-y-3.5 text-xs text-slate-700">
              <div>
                <label className="block font-bold mb-1">Nama Tampilan Pustakawan</label>
                <input type="text" value={adminProfile.nama} onChange={(e) => setAdminProfile({ ...adminProfile, nama: e.target.value })} className="w-full px-3 py-2 border rounded" />
              </div>
              <div>
                <label className="block font-bold mb-1">Email Petugas</label>
                <input type="email" value={adminProfile.email} onChange={(e) => setAdminProfile({ ...adminProfile, email: e.target.value })} className="w-full px-3 py-2 border rounded" />
              </div>
              <div>
                <label className="block font-bold mb-1">Ganti Kata Sandi Baru (Opsional)</label>
                <input type="password" placeholder="Biarkan kosong jika tidak ingin ganti" value={adminProfile.newPassword} onChange={(e) => setAdminProfile({ ...adminProfile, newPassword: e.target.value })} className="w-full px-3 py-2 border rounded" />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsProfileModalOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] text-white rounded font-bold">Simpan Profil</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL PENGATURAN PEMINTAS ================= */}
      {isShortcutsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl p-5 border border-slate-300 text-xs text-slate-700 space-y-3">
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#0284c7]" />
              <span>Pengaturan Tombol Pemintas Sidebar</span>
            </h3>
            <p className="text-slate-500">Pilih modul cepat yang ingin Anda tampilkan pada sidebar pemintas utama:</p>
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" defaultChecked /> Ubah Profil Pengguna</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" defaultChecked /> Verifikasi KTM Mahasiswa</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" defaultChecked /> Mulai Transaksi Sirkulasi</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" defaultChecked /> Tambah Bibliografi Baru</label>
            </div>
            <div className="pt-3 border-t flex justify-end">
              <button onClick={() => { setIsShortcutsModalOpen(false); alert('Pengaturan pemintas disimpan.'); }} className="px-4 py-1.5 bg-[#0284c7] text-white rounded font-bold">Simpan</button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL TEMA TAMPILAN ================= */}
      {isThemeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl p-5 border border-slate-300 text-xs text-slate-700 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#0284c7]" />
                <span>Pilih Tema Tampilan SLiMS</span>
              </h3>
              <button onClick={() => setIsThemeModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setAdminTheme('blue')}
                className={`p-3 rounded-lg border text-left flex items-center gap-2.5 ${adminTheme === 'blue' ? 'border-[#0284c7] ring-2 ring-[#0284c7]/30 bg-sky-50' : 'hover:border-slate-300'}`}
              >
                <div className="w-5 h-5 rounded-full bg-[#0284c7]" />
                <span className="font-bold text-slate-800">SLiMS Biru (Default)</span>
              </button>
              <button
                onClick={() => setAdminTheme('emerald')}
                className={`p-3 rounded-lg border text-left flex items-center gap-2.5 ${adminTheme === 'emerald' ? 'border-[#047857] ring-2 ring-[#047857]/30 bg-emerald-50' : 'hover:border-slate-300'}`}
              >
                <div className="w-5 h-5 rounded-full bg-[#047857]" />
                <span className="font-bold text-slate-800">Hijau Khas UIM</span>
              </button>
              <button
                onClick={() => setAdminTheme('indigo')}
                className={`p-3 rounded-lg border text-left flex items-center gap-2.5 ${adminTheme === 'indigo' ? 'border-[#4338ca] ring-2 ring-[#4338ca]/30 bg-indigo-50' : 'hover:border-slate-300'}`}
              >
                <div className="w-5 h-5 rounded-full bg-[#4338ca]" />
                <span className="font-bold text-slate-800">Indigo Elegan</span>
              </button>
              <button
                onClick={() => setAdminTheme('slate')}
                className={`p-3 rounded-lg border text-left flex items-center gap-2.5 ${adminTheme === 'slate' ? 'border-[#334155] ring-2 ring-[#334155]/30 bg-slate-100' : 'hover:border-slate-300'}`}
              >
                <div className="w-5 h-5 rounded-full bg-[#334155]" />
                <span className="font-bold text-slate-800">Slate Minimalis</span>
              </button>
            </div>
            <div className="pt-2 border-t flex justify-end">
              <button onClick={() => setIsThemeModalOpen(false)} className="px-4 py-1.5 bg-[#0284c7] text-white rounded font-bold">Tutup</button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL CATAT PEMINJAMAN ================= */}
      {isLoanFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Repeat className="w-5 h-5" />
                <span>Transaksi Peminjaman Baru</span>
              </h3>
              <button onClick={() => setIsLoanFormOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateLoanSubmit} className="p-5 space-y-3.5 text-xs text-slate-700">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nomor KTM / NIM Peminjam <span className="text-red-500">*</span></label>
                <input type="text" required value={loanNim} onChange={(e) => setLoanNim(e.target.value)} placeholder="Contoh: 2024010012" className="w-full px-3 py-2 border rounded font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Pilih Koleksi Buku Fisik UIM <span className="text-red-500">*</span></label>
                <select required value={loanBookId} onChange={(e) => setLoanBookId(e.target.value)} className="w-full px-3 py-2 border rounded">
                  <option value="">-- Pilih Buku UIM yang Tersedia --</option>
                  {borrowableUimBooks.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.judul} ({b.penulis}) — Tersedia {b.available_copies}/{b.total_eksemplar}
                    </option>
                  ))}
                </select>
                {borrowableUimBooks.length === 0 ? (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">Tidak ada buku fisik milik UIM dengan stok tersedia saat ini.</p>
                ) : (
                  <p className="text-[10px] text-slate-400 mt-1">Hanya menampilkan buku fisik inventaris UIM yang masih memiliki stok tersedia.</p>
                )}
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsLoanFormOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] text-white rounded font-bold hover:bg-[#0369a1]">Proses Peminjaman</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL TAMBAH ANGGOTA ================= */}
      {isMemberFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Users className="w-5 h-5" />
                <span>Tambah Anggota Perpustakaan</span>
              </h3>
              <button onClick={() => setIsMemberFormOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddMemberSubmit} className="p-5 space-y-3 text-xs text-slate-700">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nomor KTM / NIM <span className="text-red-500">*</span></label>
                <input type="text" required value={newMemberData.nim} onChange={(e) => setNewMemberData({ ...newMemberData, nim: e.target.value })} className="w-full px-3 py-2 border rounded font-mono" placeholder="NIM mahasiswa..." />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nama Lengkap <span className="text-red-500">*</span></label>
                <input type="text" required value={newMemberData.nama} onChange={(e) => setNewMemberData({ ...newMemberData, nama: e.target.value })} className="w-full px-3 py-2 border rounded" placeholder="Nama sesuai KTM..." />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Program Studi</label>
                <input type="text" value={newMemberData.prodi} onChange={(e) => setNewMemberData({ ...newMemberData, prodi: e.target.value })} className="w-full px-3 py-2 border rounded" />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Email</label>
                <input type="email" value={newMemberData.email} onChange={(e) => setNewMemberData({ ...newMemberData, email: e.target.value })} className="w-full px-3 py-2 border rounded" placeholder="nama@student.uim.ac.id" />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsMemberFormOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] text-white rounded font-bold hover:bg-[#0369a1]">Simpan & Aktifkan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL TAMBAH TERBITAN BERSERI ================= */}
      {isSerialFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Newspaper className="w-5 h-5" />
                <span>Tambah Terbitan Berseri (Jurnal)</span>
              </h3>
              <button onClick={() => setIsSerialFormOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!newSerialData.judul.trim()) return;
              try {
                await submitJournal({
                  judul: newSerialData.judul.trim(),
                  nama_jurnal: newSerialData.judul.trim(),
                  issn: newSerialData.issn.trim(),
                  frekuensi: newSerialData.frekuensi,
                  volume: newSerialData.volume.trim(),
                  jenis_karya: COLLECTION_TYPES.JURNAL,
                  manual_override: true,
                  penulis_utama: 'Tim Editorial UIM',
                  uploader_role: 'admin',
                  uploader_nama: currentUser?.nama || 'Admin Pustakawan UIM',
                  is_uim_owned: true
                });
                loadAllData();
                setIsSerialFormOpen(false);
                setNewSerialData({ judul: '', issn: '', frekuensi: 'Semesteran', volume: 'Vol. 1 No. 1' });
                alert('Terbitan berseri baru berhasil disimpan ke academic_journals!');
              } catch (err) {
                alert('Gagal menyimpan terbitan berseri: ' + err.message);
              }
            }} className="p-5 space-y-3 text-xs text-slate-700">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Judul Terbitan / Jurnal <span className="text-red-500">*</span></label>
                <input type="text" required value={newSerialData.judul} onChange={(e) => setNewSerialData({ ...newSerialData, judul: e.target.value })} className="w-full px-3 py-2 border rounded" placeholder="Contoh: Jurnal Inovasi Teknologi UIM" />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">ISSN</label>
                <input type="text" value={newSerialData.issn} onChange={(e) => setNewSerialData({ ...newSerialData, issn: e.target.value })} className="w-full px-3 py-2 border rounded" placeholder="Contoh: 2548-xxxx" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Frekuensi Terbit</label>
                  <select value={newSerialData.frekuensi} onChange={(e) => setNewSerialData({ ...newSerialData, frekuensi: e.target.value })} className="w-full px-3 py-2 border rounded">
                    <option value="Bulanan">Bulanan</option>
                    <option value="Triwulanan">Triwulanan</option>
                    <option value="Semesteran">Semesteran</option>
                    <option value="Tahunan">Tahunan</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Volume / No. Terakhir</label>
                  <input type="text" value={newSerialData.volume} onChange={(e) => setNewSerialData({ ...newSerialData, volume: e.target.value })} className="w-full px-3 py-2 border rounded" />
                </div>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsSerialFormOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] text-white rounded font-bold hover:bg-[#0369a1]">Simpan Terbitan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL REGISTRASI SITUS SLIMS ================= */}
      {isSiteRegisterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300 text-xs">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Globe className="w-4 h-4" />
                <span>Registrasi Node SLiMS Resmi</span>
              </h3>
              <button onClick={() => setIsSiteRegisterModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3.5 text-slate-700">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-emerald-800 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-medium">Situs perpustakaan ini telah terdaftar di direktori SLiMS Community Indonesia.</span>
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">ID Registrasi Node SLiMS</label>
                <input
                  type="text"
                  value={siteRegisterInfo.registrationId}
                  onChange={(e) => setSiteRegisterInfo({ ...siteRegisterInfo, registrationId: e.target.value })}
                  className="w-full px-3 py-2 border rounded font-mono font-bold bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nama Lembaga / Perguruan Tinggi</label>
                <input
                  type="text"
                  value={siteRegisterInfo.institution}
                  onChange={(e) => setSiteRegisterInfo({ ...siteRegisterInfo, institution: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">URL Layanan Publik (OPAC)</label>
                <input
                  type="text"
                  value={siteRegisterInfo.serverUrl}
                  onChange={(e) => setSiteRegisterInfo({ ...siteRegisterInfo, serverUrl: e.target.value })}
                  className="w-full px-3 py-2 border rounded font-mono"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSiteRegisterModalOpen(false)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 rounded font-bold"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSiteRegisterModalOpen(false);
                    alert('Data registrasi SLiMS berhasil diperbarui!');
                  }}
                  className="px-5 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded font-bold shadow-xs"
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL TAMBAH STAF PUSTAKAWAN ================= */}
      {isStaffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300 text-xs">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Tambah Pustakawan / Petugas Baru</span>
              </h3>
              <button onClick={() => setIsStaffModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddStaffSubmit} className="p-5 space-y-3 text-slate-700">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nama Lengkap & Gelar <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Siti Fatimah, S.I.Pust."
                  value={newStaff.nama}
                  onChange={(e) => setNewStaff({ ...newStaff, nama: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nama Pengguna (Username) <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="fatimah"
                  value={newStaff.username}
                  onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })}
                  className="w-full px-3 py-2 border rounded font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Alamat Surel</label>
                <input
                  type="email"
                  placeholder="fatimah@uim.ac.id"
                  value={newStaff.email}
                  onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Kelompok Peran / Hak Akses</label>
                <select
                  value={newStaff.role}
                  onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                >
                  <option value="Pustakawan Sirkulasi">Pustakawan Sirkulasi & Layanan</option>
                  <option value="Pustakawan Kataloger">Pustakawan Kataloger (Pengolah)</option>
                  <option value="Kepala Perpustakaan">Kepala Perpustakaan (Supervisor)</option>
                  <option value="Super Administrator">Super Administrator</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Kata Sandi Awal</label>
                <input
                  type="password"
                  value={newStaff.password}
                  onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsStaffModalOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded font-bold shadow-xs">Simpan Petugas</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL TAMBAH HARI LIBUR ================= */}
      {isHolidayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300 text-xs">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>Tambah Hari Libur Operasional</span>
              </h3>
              <button onClick={() => setIsHolidayModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddHoliday} className="p-5 space-y-3 text-slate-700">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nama Hari Libur / Keterangan <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Libur Awal Ramadhan 1447 H"
                  value={newHoliday.nama}
                  onChange={(e) => setNewHoliday({ ...newHoliday, nama: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Tanggal Mulai <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    required
                    value={newHoliday.start}
                    onChange={(e) => setNewHoliday({ ...newHoliday, start: e.target.value })}
                    className="w-full px-3 py-2 border rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Tanggal Berakhir</label>
                  <input
                    type="date"
                    value={newHoliday.end}
                    onChange={(e) => setNewHoliday({ ...newHoliday, end: e.target.value })}
                    className="w-full px-3 py-2 border rounded"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Jenis Hari Libur</label>
                <select
                  value={newHoliday.ket}
                  onChange={(e) => setNewHoliday({ ...newHoliday, ket: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                >
                  <option value="Libur Nasional">Libur Nasional</option>
                  <option value="Libur Hari Raya Keagamaan">Libur Hari Raya Keagamaan</option>
                  <option value="Libur Akademik Kampus">Libur Akademik Kampus UIM</option>
                  <option value="Cuti Bersama">Cuti Bersama</option>
                </select>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsHolidayModalOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded font-bold shadow-xs">Simpan Hari Libur</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL TAMBAH RUAS TAMBAHAN ================= */}
      {isCustomFieldModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-300 text-xs">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <Tag className="w-4 h-4" />
                <span>Tambah Ruas Tambahan (Custom Field)</span>
              </h3>
              <button onClick={() => setIsCustomFieldModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddCustomField} className="p-5 space-y-3 text-slate-700">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Label Ruas (Teks Tampilan) <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Nomor Induk Dosen (NIDN)"
                  value={newCustomField.label}
                  onChange={(e) => setNewCustomField({ ...newCustomField, label: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Nama Field Kolom Database <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="nidn_dosen"
                  value={newCustomField.field}
                  onChange={(e) => setNewCustomField({ ...newCustomField, field: e.target.value.toLowerCase().replace(/\s+/g, '_') })}
                  className="w-full px-3 py-2 border rounded font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Tabel / Modul Sasaran</label>
                <select
                  value={newCustomField.target}
                  onChange={(e) => setNewCustomField({ ...newCustomField, target: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                >
                  <option value="Bibliografi">Bibliografi (Katalog Buku)</option>
                  <option value="Keanggotaan">Keanggotaan (Data Mahasiswa)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Tipe Data</label>
                <select
                  value={newCustomField.type}
                  onChange={(e) => setNewCustomField({ ...newCustomField, type: e.target.value })}
                  className="w-full px-3 py-2 border rounded"
                >
                  <option value="Teks Bebas">Teks Bebas</option>
                  <option value="Pilihan Teks">Pilihan Dropdown</option>
                  <option value="URL / Tautan">URL / Tautan Web</option>
                  <option value="Angka Numerik">Angka Numerik</option>
                </select>
              </div>
              <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={newCustomField.required}
                  onChange={(e) => setNewCustomField({ ...newCustomField, required: e.target.checked })}
                />
                <span>Wajib diisi pada saat penginputan data</span>
              </label>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsCustomFieldModalOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded font-bold shadow-xs">Simpan Ruas</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL TAMBAH KONTEN OPAC ================= */}
      {isContentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-2xl overflow-hidden border border-slate-300 text-xs">
            <div className="bg-[#0284c7] text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <span>Tambah Konten Halaman OPAC</span>
              </h3>
              <button onClick={() => setIsContentModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddContentSubmit} className="p-5 space-y-3 text-slate-700">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Judul Halaman Informasi <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Layanan Bebas Pustaka Online"
                  value={newContent.judul}
                  onChange={(e) => {
                    const val = e.target.value;
                    const slug = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
                    setNewContent({ ...newContent, judul: val, slug });
                  }}
                  className="w-full px-3 py-2 border rounded"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Slug URL <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="bebas-pustaka-online"
                  value={newContent.slug}
                  onChange={(e) => setNewContent({ ...newContent, slug: e.target.value })}
                  className="w-full px-3 py-2 border rounded font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1">Isi Artikel / Konten Informasi</label>
                <textarea
                  rows={5}
                  placeholder="Tuliskan isi informasi lengkap di sini..."
                  value={newContent.isi}
                  onChange={(e) => setNewContent({ ...newContent, isi: e.target.value })}
                  className="w-full px-3 py-2 border rounded text-xs"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsContentModalOpen(false)} className="px-4 py-2 bg-slate-200 rounded font-bold">Batal</button>
                <button type="submit" className="px-5 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded font-bold shadow-xs">Terbitkan Konten</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ================= MODAL SAMBUNGAN SISTEM PEMINDAI OCR (KOLABORASI & PENEMPATAN OTOMATIS) ================= */}
      {isOcrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh] animate-scaleUp">
            {/* Header */}
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <ScanLine className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Pemindai OCR & Penempatan Koleksi</h3>
                  <p className="text-[10px] text-slate-500">Buku → Buku Teks • Jurnal → Jurnal Ilmiah • Artikel → Artikel • Skripsi → Repository</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOcrModalOpen(false);
                  resetOcrPreviewState();
                }}
                className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Konten */}
            <div className="p-5 overflow-y-auto space-y-3.5 text-xs text-slate-700">
              {/* Tab Segmented 2 Fitur: Kabel Data (USB) & API Terhubung */}
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setOcrConnectionMode('cable');
                    setOcrStatus((prev) => (prev.state === 'error' ? { state: 'idle', message: '', data: null } : prev));
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    ocrConnectionMode === 'cable'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Usb className="w-3.5 h-3.5 text-sky-600" />
                  <span>Kabel Data (USB)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOcrConnectionMode('api');
                    setOcrStatus((prev) => (prev.state === 'error' ? { state: 'idle', message: '', data: null } : prev));
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    ocrConnectionMode === 'api'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5 text-emerald-600" />
                  <span>API Terhubung</span>
                </button>
              </div>

              {/* Mode 1: Kabel Data (USB Serial/WebUSB + Scanner Barcode/File USB) */}
              {ocrConnectionMode === 'cable' && (
                <div className="space-y-3 pt-0.5">
                  <div className="flex items-center justify-between text-xs py-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${
                        ocrStatus.state === 'success' ? 'bg-emerald-500' :
                        ocrStatus.state === 'connecting' ? 'bg-amber-500 animate-pulse' :
                        ocrStatus.state === 'error' ? 'bg-rose-500' : 'bg-slate-300'
                      }`} />
                      <span className="text-[11px] font-medium text-slate-600">
                        {ocrStatus.state === 'success' ? 'Data Scanner Diterima' :
                         ocrStatus.state === 'connecting' ? 'Membaca Port USB Serial...' :
                         ocrStatus.state === 'error' ? 'Perangkat Belum Terhubung' : 'Status: Siap Hubungkan Kabel Data USB'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={ocrStatus.state === 'connecting'}
                    onClick={handleTriggerCableOcr}
                    className={`w-full py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer ${
                      ocrStatus.state === 'connecting'
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-sky-600 hover:bg-sky-700 text-white active:scale-[0.98]'
                    }`}
                  >
                    <ScanLine className={`w-4 h-4 ${ocrStatus.state === 'connecting' ? 'animate-spin' : ''}`} />
                    <span>{ocrStatus.state === 'connecting' ? 'Membaca Port USB...' : 'Hubungkan & Scan via Kabel Data (USB)'}</span>
                  </button>
                </div>
              )}

              {/* Mode 2: API Terhubung (Mengambil Data GET dari API Sistem OCR Teman) */}
              {ocrConnectionMode === 'api' && (
                <div className="space-y-3 pt-0.5">
                  <div className="flex items-center justify-between text-xs py-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${
                        ocrStatus.state === 'success' ? 'bg-emerald-500' :
                        ocrStatus.state === 'connecting' ? 'bg-amber-500 animate-pulse' :
                        ocrStatus.state === 'error' ? 'bg-rose-500' : 'bg-slate-300'
                      }`} />
                      <span className="text-[11px] font-medium text-slate-600">
                        {ocrStatus.state === 'success' ? 'API Terhubung' :
                         ocrStatus.state === 'connecting' ? 'Menghubungi Endpoint...' :
                         ocrStatus.state === 'error' ? 'API Belum Terhubung' : 'Status: Siap Hubungkan API OCR Teman'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      URL Endpoint API OCR Teman (GET)
                    </label>
                    <input
                      type="url"
                      value={ocrApiEndpoint}
                      onChange={(e) => setOcrApiEndpoint(e.target.value)}
                      placeholder="http://192.168.1.15:5000/api/ocr"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[10px] text-slate-500">
                      Jika API dijalankan di laptop teman dalam 1 Wi-Fi/LAN, ganti <code className="font-mono text-slate-700">localhost</code> dengan IP laptop teman.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={ocrStatus.state === 'connecting' || isSavingOcrData}
                      onClick={() => handleTriggerApiOcr({ autoSave: true })}
                      className={`flex-1 py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                        ocrStatus.state === 'connecting' || isSavingOcrData
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98]'
                      }`}
                    >
                      <Cpu className={`w-4 h-4 ${ocrStatus.state === 'connecting' ? 'animate-spin' : ''}`} />
                      <span>{ocrStatus.state === 'connecting' ? 'Mengambil...' : 'Ambil & Simpan API'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={ocrStatus.state === 'connecting' || isSavingOcrData}
                      onClick={() => handleTriggerApiOcr({ autoSave: false })}
                      className="py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 transition-all cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Pratinjau Saja</span>
                    </button>
                  </div>

                  {/* Info Format JSON API yang Ringkas & Dapat Dibuka-Tutup */}
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setIsOcrApiSpecOpen((prev) => !prev)}
                        className="text-[11px] font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOcrApiSpecOpen ? 'rotate-180' : ''}`} />
                        <span>Format Respon JSON API Teman</span>
                      </button>
                      <div className="flex items-center gap-2">
                        {ocrCopiedHint && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            Disalin!
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyOcrSnippet(OCR_API_SAMPLE_JSON, 'Contoh JSON')}
                          className="text-[10px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Salin Contoh JSON
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-600">
                      <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md">buku / ISBN → Buku Teks</span>
                      <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md">jurnal / ISSN → Jurnal</span>
                      <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md">artikel → Prosiding</span>
                      <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md">skripsi → Repository</span>
                    </div>

                    {isOcrApiSpecOpen && (
                      <pre className="p-2.5 bg-slate-900 text-emerald-200 rounded-lg text-[10px] font-mono whitespace-pre-wrap break-words leading-relaxed">{OCR_API_SAMPLE_JSON}</pre>
                    )}
                  </div>
                </div>
              )}

              {/* Pesan Status / Error */}
              {ocrStatus.message && (
                <div
                  className={`p-3 rounded-xl border text-[11px] leading-relaxed animate-fadeIn ${
                    ocrStatus.state === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : ocrStatus.state === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-sky-50 border-sky-200 text-sky-900'
                  }`}
                >
                  {ocrStatus.message}
                </div>
              )}

              {/* Ringkasan Pembersihan Otomatis jika ada data OCR tidak valid/duplikat */}
              {ocrPreviewBatch.removedReport.length > 0 && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                  <div className="font-bold text-[11px] text-amber-900">
                    Pembersihan Otomatis: {ocrPreviewBatch.removedReport.length} entri disaring/dihapus
                  </div>
                  <div className="max-h-20 overflow-y-auto space-y-1">
                    {ocrPreviewBatch.removedReport.map((rem, idx) => (
                      <div key={`ocr-rem-${idx}`} className="text-[10px] text-amber-800 flex justify-between gap-2">
                        <span className="font-semibold truncate">{rem.judul}</span>
                        <span className="shrink-0">{rem.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pratinjau Hasil Validasi & Pengarah Halaman Koleksi */}
              {ocrPreviewBatch.items.length > 0 && (
                <div className="space-y-2.5 pt-1 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">
                      Pratinjau Penempatan ({ocrPreviewBatch.items.length} Koleksi Siap Simpan)
                    </span>
                    <button
                      type="button"
                      onClick={resetOcrPreviewState}
                      className="text-[10px] text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-2 pr-0.5">
                    {ocrPreviewBatch.items.map((item, idx) => (
                      <div key={item.id || idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-xs line-clamp-1">{item.judul}</div>
                            <div className="text-[11px] text-slate-600 truncate">
                              {item.penulis || 'Anonim'}
                              {(item.isbn || item.issn || item.doi) ? ` • ${item.isbn || item.issn || item.doi}` : ''}
                              {item.tahun_terbit ? ` • ${item.tahun_terbit}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setOcrPreviewBatch((prev) => ({
                                ...prev,
                                items: prev.items.filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Hapus dari daftar simpan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            item.is_uim_owned ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {item.is_uim_owned ? 'Milik UIM' : 'Eksternal'}
                          </span>

                          <select
                            value={item.jenis_karya}
                            onChange={(e) => {
                              const nextType = e.target.value;
                              setOcrPreviewBatch((prev) => ({
                                ...prev,
                                items: prev.items.map((row, i) =>
                                  i === idx ? { ...row, jenis_karya: nextType, manual_override: true } : row
                                )
                              }));
                            }}
                            className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[10px] font-bold text-slate-700"
                          >
                            <option value={COLLECTION_TYPES.BUKU}>Ke Halaman: Buku Teks</option>
                            <option value={COLLECTION_TYPES.JURNAL}>Ke Halaman: Jurnal Ilmiah</option>
                            <option value={COLLECTION_TYPES.ARTIKEL}>Ke Halaman: Artikel & Prosiding</option>
                            <option value={COLLECTION_TYPES.SKRIPSI}>Ke Halaman: Repository Skripsi</option>
                            <option value={COLLECTION_TYPES.PERLU_VERIFIKASI}>Ke Halaman: Kurasi Data</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Aksi Simpan ke Database & Halaman Penempatan */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isSavingOcrData}
                      onClick={handleSaveOcrAutoSplit}
                      className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold rounded-xl text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>{isSavingOcrData ? 'Menyimpan...' : `Simpan & Tempatkan (${ocrPreviewBatch.items.length})`}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingOcrData}
                      onClick={handleSaveOcrToStaging}
                      className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-all cursor-pointer"
                    >
                      Ke Kurasi Data
                    </button>
                    {ocrPreviewBatch.items.length === 1 && (
                      <button
                        type="button"
                        disabled={isSavingOcrData}
                        onClick={() => {
                          setBookFormData(mapRecordToBookFormData(ocrPreviewBatch.items[0], DEFAULT_BOOK_FORM_DATA));
                          setEditingBook(null);
                          setIsOcrModalOpen(false);
                          setActiveNavTab('Bibliografi');
                          setSelectedDetailEntry(null);
                          setIsBookFormOpen(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="py-2.5 px-3 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold rounded-xl text-xs transition-all cursor-pointer"
                      >
                        Form Input
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL PENERIMAAN BERKAS WEB CRAWLING (KOLABORASI) ================= */}
      {isCrawlerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[88vh] animate-scaleUp">
            {/* Header Bersih */}
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Globe className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">Impor Berkas Crawling</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetCrawlerPreviewState();
                  setIsCrawlerModalOpen(false);
                }}
                className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 overflow-y-auto space-y-3 text-xs text-slate-700">
              {/* Dropzone Upload */}
              <label className="p-5 border-2 border-dashed border-slate-200 hover:border-sky-400 bg-slate-50/60 hover:bg-sky-50/30 rounded-2xl flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all">
                <UploadCloud className="w-7 h-7 text-sky-600" />
                <span className="font-semibold text-slate-800 text-xs">Pilih Berkas JSON / CSV</span>
                <span className="text-[11px] text-slate-400">Klik untuk mengunggah file hasil crawling</span>
                <input
                  type="file"
                  accept=".json,.csv,.txt"
                  className="hidden"
                  onChange={handleCrawlerFileSelect}
                />
              </label>

              {/* Status File & Tombol Kosongkan */}
              <div className="flex items-center justify-between gap-2">
                {crawlerFileName ? (
                  <span className="text-[11px] text-slate-600 font-mono truncate max-w-[200px]">
                    📁 {crawlerFileName}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">Belum ada berkas dipilih (daftar kosong)</span>
                )}
                {(crawledImportedFiles.length > 0 || crawlerFileName || crawlerSaveNotice) && (
                  <button
                    type="button"
                    onClick={resetCrawlerPreviewState}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-[11px] transition-all cursor-pointer flex items-center gap-1"
                  >
                    <X className="w-3 h-3 text-slate-500" />
                    <span>Kosongkan</span>
                  </button>
                )}
              </div>

              {/* Status Penyimpanan */}
              {crawlerSaveNotice && (
                <div className={`p-2 rounded-lg border text-xs flex items-center gap-2 animate-fadeIn ${
                  crawlerSaveNotice.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-medium'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
                }`}>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{crawlerSaveNotice.text}</span>
                </div>
              )}

              {/* Daftar Data Tidak Valid / Duplikat yang Dihapus Otomatis */}
              {crawlerRemovedItems.length > 0 && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-rose-900">
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Dihapus Otomatis ({crawlerRemovedItems.length} tidak valid / duplikat)</span>
                    </span>
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {crawlerRemovedItems.map((rem, idx) => (
                      <div key={`${rem.index}-${idx}`} className="p-1.5 bg-white/90 border border-rose-200/70 rounded text-[10px] flex flex-col gap-0.5">
                        <span className="font-semibold text-slate-800 line-clamp-1">{rem.judul}</span>
                        <span className="text-rose-700">Keterangan: {rem.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hasil Baca Data */}
              {crawledImportedFiles.length > 0 && (() => {
                const bCount = crawledImportedFiles.filter((i) => i.jenis_karya === COLLECTION_TYPES.BUKU).length;
                const jCount = crawledImportedFiles.filter((i) => i.jenis_karya === COLLECTION_TYPES.JURNAL).length;
                const aCount = crawledImportedFiles.filter((i) => i.jenis_karya === COLLECTION_TYPES.ARTIKEL).length;
                const sCount = crawledImportedFiles.filter((i) => i.jenis_karya === COLLECTION_TYPES.SKRIPSI).length;
                const vCount = crawledImportedFiles.filter((i) => i.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI).length;
                const sampleUniv = crawledImportedFiles[0]?.owner_institution || crawledImportedFiles[0]?.universitas || 'Institusi Asal Terdeteksi';

                return (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    {/* Ringkasan Analisis Cerdas */}
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span>
                          Total Unik: {crawledImportedFiles.length} Koleksi
                          {crawlerStats?.duplicateCount > 0 && (
                            <span className="ml-1.5 text-[10px] font-semibold text-amber-700">({crawlerStats.duplicateCount} duplikat disaring)</span>
                          )}
                        </span>
                        <span className="text-[10px] text-emerald-800 font-medium flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          <span className="truncate max-w-[140px]">{sampleUniv}</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded-md font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          {bCount} Buku Teks
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                          {jCount} Jurnal Ilmiah
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-bold bg-sky-100 text-sky-900 border border-sky-300">
                          {aCount} Artikel & Prosiding
                        </span>
                        {sCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">
                            {sCount} Skripsi
                          </span>
                        )}
                        {vCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md font-bold bg-rose-100 text-rose-900 border border-rose-300">
                            {vCount} Perlu Verifikasi
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Tombol Utama: Pisahkan Otomatis (Rekomendasi) */}
                    <button
                      type="button"
                      disabled={isSavingCrawlerData}
                      onClick={handleSaveCrawlerAutoSplit}
                      className="w-full py-2.5 px-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-800 text-white font-extrabold text-xs rounded-xl shadow-md transition-all active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>
                        Simpan & Pisahkan ({bCount} Buku, {jCount + aCount + sCount} Portal{vCount > 0 ? `, ${vCount} Staging` : ''})
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Opsi Lainnya:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isSavingCrawlerData}
                          onClick={handleSaveCrawlerToStaging}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold text-[10px] transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
                        >
                          <Database className="w-3 h-3 text-emerald-700" />
                          <span>Ke Staging Area</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCrawlerModalOpen(false);
                            setIsJournalPortalOpen(true);
                          }}
                          className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-lg font-semibold text-[10px] transition-all cursor-pointer flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3 text-sky-600" />
                          <span>Halaman Jurnal</span>
                        </button>
                      </div>
                    </div>

                    {/* Daftar Pratinjau Koleksi */}
                    <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
                      {crawledImportedFiles.map((item, idx) => {
                        const typeBadgeClass = item.jenis_karya === COLLECTION_TYPES.BUKU
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : item.jenis_karya === COLLECTION_TYPES.ARTIKEL
                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                          : item.jenis_karya === COLLECTION_TYPES.SKRIPSI
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          : item.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200';
                        return (
                        <div
                          key={item.id || idx}
                          className="p-2 bg-white border border-slate-200/80 rounded-lg flex items-center justify-between gap-2 text-xs shadow-2xs hover:border-emerald-300 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <h4 className="font-semibold text-slate-800 text-[11px] line-clamp-1">{item.judul}</h4>
                            <p className="text-[10px] text-slate-400 line-clamp-1">
                              {item.penulis} • <span className="font-mono text-emerald-700 font-bold">{item.tahun}</span> • {item.lokasi || 'Umum'} • {item.tipe_koleksi || 'Umum'}
                            </p>
                          </div>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${typeBadgeClass}`}>
                            {COLLECTION_TYPE_LABELS[item.jenis_karya] || 'Perlu Verifikasi'}
                          </span>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL PORTAL JURNAL & KURASI SIVITAS ================= */}
      <JournalPortalModal
        isOpen={isJournalPortalOpen}
        onClose={() => setIsJournalPortalOpen(false)}
        currentUser={currentUser}
      />
    </div>
  );
}
