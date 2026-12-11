import React, { useState, useEffect } from 'react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import TopBar from './components/TopBar';
import BrandHeader from './components/BrandHeader';
import Navbar from './components/Navbar';
import FooterUIM from './components/FooterUIM';
import Home from './pages/Home';
import AuthModal from './pages/Auth';
import AdminDashboard from './pages/AdminDashboard';
import UserProfile from './pages/UserProfile';
import NewsPage from './pages/NewsPage';
import AdminVerificationModal from './components/AdminVerificationModal';
import NotificationModal from './components/NotificationModal';
import JournalPortalModal from './components/JournalPortalModal';
import UimLogo from './components/UimLogo';
import VisitorCounterWidget from './components/VisitorCounterWidget';
import { recordPageView } from './lib/visitorService';
import { subscribeAuthState, logoutUser, isAdminOrLibrarian } from './lib/authService';
import { initOfflineQueueAutoSync } from './lib/offlineQueueService';
import { COLLECTION_TYPES, normalizeCollectionRecord } from './lib/collectionService';
import { ShieldCheck, Sparkles, BookOpen, ExternalLink } from 'lucide-react';

function MainApp() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [isAdminVerificationOpen, setIsAdminVerificationOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [currentView, setCurrentView] = useState('public'); // 'public' | 'admin' | 'profile'
  const [profileInitialTab, setProfileInitialTab] = useState('karya');
  const [activeTab, setActiveTab] = useState('beranda');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedPublicCollection, setFocusedPublicCollection] = useState(null);
  const [publicDetailResetSignal, setPublicDetailResetSignal] = useState(0);
  const [adminReturnState, setAdminReturnState] = useState({ navTab: 'Beranda', biblioSubTab: 'daftar' });
  const { currentLang } = useLanguage();

  const handleOpenProfile = (tab = 'karya') => {
    setProfileInitialTab(tab);
    setCurrentView('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Set HTML dir attribute for Arabic RTL support
  useEffect(() => {
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = currentLang;
  }, [currentLang]);

  // Inisialisasi Otomatis Antrean Offline-Write PWA (IndexedDB)
  useEffect(() => {
    initOfflineQueueAutoSync();
  }, []);

  // Pelacakan Kunjungan Pengunjung (Visitor Counter SPA per navigasi tab/halaman)
  useEffect(() => {
    recordPageView(activeTab);
  }, [activeTab, currentView]);

  // Listener autentikasi Firebase Authentication & Profil Firestore
  useEffect(() => {
    const unsubscribe = subscribeAuthState((userProfile) => {
      setCurrentUser(userProfile);
      if (isAdminOrLibrarian(userProfile)) {
        setCurrentView('admin');
      }
    });

    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser(null);
    setCurrentView('public');
  };

  const handleAuthSuccess = (user) => {
    setCurrentUser(user);
    setIsAuthOpen(false);
    // Jika masuk sebagai admin, otomatis arahkan langsung ke dashboard Administrasi Perpustakaan (SLiMS)
    if (isAdminOrLibrarian(user)) {
      setCurrentView('admin');
    } else {
      // Jika masuk sebagai Mahasiswa atau Dosen, otomatis arahkan langsung ke Beranda Utama Perpustakaan
      setCurrentView('public');
      setActiveTab('beranda');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openAuthWithMode = (mode = 'login') => {
    setAuthMode(mode);
    setIsAuthOpen(true);
  };

  const handleOpenCollectionPage = (record, sourceSubTab = 'daftar') => {
    const normalized = normalizeCollectionRecord(record || {});
    setAdminReturnState({
      navTab: 'Bibliografi',
      biblioSubTab: sourceSubTab || 'daftar'
    });
    setFocusedPublicCollection({
      item: normalized,
      nonce: Date.now()
    });
    if (normalized.jenis_karya === COLLECTION_TYPES.JURNAL) {
      setCurrentView('jurnal');
    } else if (normalized.jenis_karya === COLLECTION_TYPES.ARTIKEL) {
      setCurrentView('artikel');
    } else if (normalized.jenis_karya === COLLECTION_TYPES.SKRIPSI) {
      setCurrentView('repository');
    } else {
      setCurrentView('public');
      setActiveTab('katalog');
      setSearchQuery(normalized.judul || '');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ================= JIKA TAMPILAN ADMIN AKTIF =================
  if (isAdminOrLibrarian(currentUser) && currentView === 'admin') {
    return (
      <AdminDashboard
        currentUser={currentUser}
        onLogout={handleLogout}
        onSwitchToPublic={() => {
          setFocusedPublicCollection(null);
          setCurrentView('public');
        }}
        onOpenCollectionPage={handleOpenCollectionPage}
        initialNavTab={adminReturnState.navTab}
        initialBiblioSubTab={adminReturnState.biblioSubTab}
      />
    );
  }

  // ================= TAMPILAN PORTAL PUBLIK (OPAC) =================
  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Admin Floating Banner saat melihat portal publik */}
      {isAdminOrLibrarian(currentUser) && (
        <div className="bg-[#0369a1] text-white py-2 px-4 text-xs font-semibold flex items-center justify-between shadow sticky top-0 z-50">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-300" />
            <span>Mode Pratinjau Publik (Admin Pustakawan Aktif)</span>
          </div>
          <button
            onClick={() => setCurrentView('admin')}
            className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded text-[11px] transition-colors flex items-center gap-1.5 shadow"
          >
            <span>Kembali ke Administrasi Perpustakaan</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 1. Top Bar: Jam Live, Kontrol Bahasa, Notifikasi & Akses Masuk / Daftar Tunggal */}
      <TopBar
        currentUser={currentUser}
        onOpenAuth={openAuthWithMode}
        onLogout={handleLogout}
        onOpenProfile={handleOpenProfile}
        onOpenNotification={() => setIsNotificationOpen(true)}
      />

      {/* 2. Brand Header: Logo UIM & Slogan "Literasi untuk Masa Depan" */}
      <BrandHeader
        onGoHome={() => {
          setFocusedPublicCollection(null);
          setPublicDetailResetSignal((n) => n + 1);
          setActiveTab('beranda');
          setCurrentView('public');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* 3. Solid Green Navigation Bar */}
      <Navbar
        currentUser={currentUser}
        onOpenAuth={() => openAuthWithMode('login')}
        onLogout={handleLogout}
        activeTab={activeTab}
        setActiveTab={(next) => {
          setFocusedPublicCollection(null);
          setPublicDetailResetSignal((n) => n + 1);
          setActiveTab(next);
        }}
        currentView={currentView}
        onNavigateView={(view, nextTab) => {
          setFocusedPublicCollection(null);
          setPublicDetailResetSignal((n) => n + 1);
          setCurrentView(view);
          if (view === 'public') {
            setActiveTab(nextTab || 'beranda');
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAdminVerification={() => setCurrentView('admin')}
        onOpenProfile={handleOpenProfile}
        onOpenNotification={() => setIsNotificationOpen(true)}
      />

      {/* 4. Konten Halaman Utama / Area Anggota / Berita */}
      <main className="flex-1">
        {currentView === 'profile' ? (
          <UserProfile
            currentUser={currentUser}
            initialTab={profileInitialTab}
            onBackToHome={() => {
              setCurrentView('public');
              setActiveTab('beranda');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onLogout={handleLogout}
            onSelectBook={(book) => {
              const norm = normalizeCollectionRecord(book || {});
              setFocusedPublicCollection({ item: norm, nonce: Date.now() });
              if (norm.jenis_karya === COLLECTION_TYPES.JURNAL) {
                setCurrentView('jurnal');
              } else if (norm.jenis_karya === COLLECTION_TYPES.ARTIKEL) {
                setCurrentView('artikel');
              } else if (norm.jenis_karya === COLLECTION_TYPES.SKRIPSI) {
                setCurrentView('repository');
              } else {
                setCurrentView('public');
                setActiveTab('katalog');
                setSearchQuery('');
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : currentView === 'news' ? (
          <NewsPage
            currentUser={currentUser}
            onBackToHome={() => {
              setCurrentView('public');
              setActiveTab('beranda');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenAuth={() => openAuthWithMode('login')}
          />
        ) : currentView === 'jurnal' || currentView === 'artikel' || currentView === 'repository' ? (
          <JournalPortalModal
            isPage
            isOpen
            currentUser={currentUser}
            onOpenAuth={() => openAuthWithMode('login')}
            initialFilter={
              currentView === 'repository'
                ? 'skripsi'
                : currentView === 'artikel'
                ? 'artikel'
                : 'jurnal'
            }
            initialSelectedItem={focusedPublicCollection}
            pageBadge={
              currentView === 'repository'
                ? 'Repository Tugas Akhir UIM'
                : currentView === 'artikel'
                ? 'Artikel & Prosiding Ilmiah UIM'
                : 'E-Journal Ilmiah UIM'
            }
            pageTitle={
              currentView === 'repository'
                ? 'Repository Skripsi & Karya Ilmiah UIM'
                : currentView === 'artikel'
                ? 'Portal Artikel & Prosiding Ilmiah UIM'
                : 'Portal Jurnal Ilmiah Sivitas UIM'
            }
            pageSubtitle={
              currentView === 'repository'
                ? 'Repositori skripsi, tugas akhir, dan karya ilmiah mahasiswa Universitas Islam Madura'
                : currentView === 'artikel'
                ? 'Kumpulan artikel seminar, prosiding konferensi, dan publikasi ilmiah sivitas UIM'
                : 'Katalog terbitan jurnal ilmiah nasional, internasional, dan luaran riset sivitas UIM'
            }
            onBackToHome={() => {
              setCurrentView('public');
              setActiveTab('beranda');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateView={(view, nextTab) => {
              setCurrentView(view);
              if (view === 'public') {
                setActiveTab(nextTab || 'beranda');
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            initialSelectedCollection={focusedPublicCollection}
            resetDetailSignal={publicDetailResetSignal}
          />
        ) : (
          <Home
            currentUser={currentUser}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            onOpenAuth={() => openAuthWithMode('login')}
            onSwitchToAdmin={() => setCurrentView('admin')}
            onOpenAdminVerification={() => setIsAdminVerificationOpen(true)}
            onOpenProfile={handleOpenProfile}
            onNavigateView={(view, nextTab) => {
              setCurrentView(view);
              if (view === 'public') {
                setActiveTab(nextTab || 'beranda');
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            initialSelectedCollection={focusedPublicCollection}
            resetDetailSignal={publicDetailResetSignal}
          />
        )}
      </main>

      {/* 5. Auth Modal (Mahasiswa via KTM & Admin via Username/Password) */}
      <AuthModal
        isOpen={isAuthOpen}
        initialMode={authMode}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* 6. Panel Verifikasi Mahasiswa Baru */}
      <AdminVerificationModal
        isOpen={isAdminVerificationOpen}
        onClose={() => setIsAdminVerificationOpen(false)}
      />

      {/* 7. Modal Notifikasi & Pengumuman Resmi UIM */}
      <NotificationModal
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
        currentUser={currentUser}
      />

      {/* 8. Footer Resmi UIM */}
      <FooterUIM />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <MainApp />
    </LanguageProvider>
  );
}
