import React, { useState, useEffect, useMemo } from 'react';
import UimLogo from '../components/UimLogo';
import { unifiedLogin, registerMember, registerDosen } from '../lib/authService';
import {
  X,
  Lock,
  User,
  CreditCard,
  GraduationCap,
  Mail,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Clock,
  Award,
  BookOpen,
  Eye,
  EyeOff,
  ArrowRight,
  LogIn,
  UserPlus
} from 'lucide-react';

const UIM_PRODI_LIST = [
  'Teknik Informatika (Fakultas Teknik)',
  'Sistem Informasi (Fakultas Teknik)',
  'Pendidikan Agama Islam (FTI)',
  'Hukum Ekonomi Syariah (Fakultas Syariah)',
  'Agroteknologi (Fakultas Pertanian)',
  'Agribisnis (Fakultas Pertanian)',
  'Ilmu Administrasi Publik (Fisip)',
  'Ekonomi Syariah (FEB)',
  'Pendidikan Bahasa & Sastra Indonesia (FKIP)',
  'Pendidikan Bahasa Inggris (FKIP)',
  'Pendidikan Matematika (FKIP)',
  'Ilmu Hukum (Fakultas Hukum)',
  'Pascasarjana / S2 UIM'
];

const SAVED_ID_KEY = 'uim_saved_login_identifier';

export default function AuthModal({
  isOpen,
  onClose,
  onAuthSuccess,
  initialMode = 'login'
}) {
  // Mode Tampilan: 'login' (ringkas & modern) | 'register' (pendaftaran baru)
  const [authTab, setAuthTab] = useState(initialMode);

  // State Input Login
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // State Registrasi Anggota Baru: 'mahasiswa' | 'dosen'
  const [registerRole, setRegisterRole] = useState('mahasiswa');
  const [nim, setNim] = useState('');
  const [nama, setNama] = useState('');
  const [prodi, setProdi] = useState(UIM_PRODI_LIST[0]);
  const [email, setEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Dosen Specific Registrasi
  const [nidn, setNidn] = useState('');
  const [dosenNama, setDosenNama] = useState('');
  const [dosenProdi, setDosenProdi] = useState(UIM_PRODI_LIST[0]);
  const [dosenEmail, setDosenEmail] = useState('');

  // Status & Feedback UI
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingNotice, setPendingNotice] = useState(null);
  const [registeredSuccess, setRegisteredSuccess] = useState(null);

  // Inisialisasi Sesi & Auto-Fill "Ingat Saya"
  useEffect(() => {
    if (isOpen) {
      setAuthTab(initialMode);
      setErrorMsg('');
      setPendingNotice(null);
      setRegisteredSuccess(null);
      setShowLoginPassword(false);
      setShowRegPassword(false);

      const savedId = localStorage.getItem(SAVED_ID_KEY);
      if (savedId) {
        setLoginIdentifier(savedId);
        setRememberMe(true);
      }
    }
  }, [isOpen, initialMode]);

  // Deteksi cerdas format identitas pengguna (NPM / NIDN / Admin) untuk icon dinamis
  const detectedFormat = useMemo(() => {
    const clean = loginIdentifier.trim().toLowerCase();
    if (!clean) return null;

    if (
      clean === 'admin' ||
      clean === 'pustakawan' ||
      clean.startsWith('admin') ||
      clean.includes('pustakawan')
    ) {
      return { role: 'admin', label: 'Admin SLiMS' };
    }

    if (/^\d{8,14}$/.test(clean)) {
      return { role: 'sivitas', label: 'NPM / NIDN' };
    }

    if (clean.includes('@')) {
      return { role: 'email', label: 'Email Civitas' };
    }

    return null;
  }, [loginIdentifier]);

  if (!isOpen) return null;

  const resetMessages = () => {
    setErrorMsg('');
    setPendingNotice(null);
    setRegisteredSuccess(null);
  };

  // Shortcut Kredensial Pustakawan Default (1-Klik)
  const handleFillDefaultAdmin = () => {
    setLoginIdentifier('admin');
    setLoginPassword('admin123');
    setErrorMsg('');
  };

  // Submit Login
  const handleUnifiedSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setPendingNotice(null);

    try {
      const user = await unifiedLogin(loginIdentifier, loginPassword);
      const statusVerif = user.status_verifikasi || user.status || 'verified';

      // Simpan preferensi "Ingat Saya"
      if (rememberMe) {
        localStorage.setItem(SAVED_ID_KEY, loginIdentifier.trim());
      } else {
        localStorage.removeItem(SAVED_ID_KEY);
      }

      // Verifikasi status persetujuan anggota
      if (user.role !== 'admin' && statusVerif === 'pending') {
        setPendingNotice({
          nim: user.nim || user.nidn || loginIdentifier,
          nama: user.nama || user.nama_lengkap || 'Anggota Civitas UIM',
          role: user.role === 'dosen' ? 'dosen' : 'mahasiswa'
        });
      } else {
        onAuthSuccess(user);
        onClose();
      }
    } catch (err) {
      console.warn('Unified login error:', err);
      let msg = err.message || 'Kredensial tidak valid.';
      if (err.code === 'auth/configuration-not-found' && !msg.includes('Firebase Console')) {
        msg = 'Firebase Authentication (Email/Password) belum diaktifkan di Firebase Console.';
      } else if (
        (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') &&
        !msg.includes('Firebase Authentication')
      ) {
        msg = 'Nomor identitas (NPM/NIDN/Admin) atau kata sandi tidak cocok.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Kata sandi minimal 6 karakter.';
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  // Submit Pendaftaran Mahasiswa Baru
  const handleRegisterStudent = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setPendingNotice(null);

    try {
      const newStudent = await registerMember({
        nim,
        nama,
        prodi,
        email: email || `${nim.trim()}@student.uim.ac.id`,
        password: regPassword
      });
      setRegisteredSuccess({ ...newStudent, role: 'mahasiswa' });
    } catch (err) {
      console.warn('Register student error:', err);
      let msg = err.message || 'Terjadi kesalahan saat pendaftaran mahasiswa.';
      if (err.code === 'auth/email-already-in-use') {
        msg = 'Nomor KTM / Email ini sudah pernah didaftarkan.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Kata sandi minimal 6 karakter.';
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  // Submit Pendaftaran Dosen Baru
  const handleRegisterDosenSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setPendingNotice(null);

    try {
      const newDosen = await registerDosen({
        nidn,
        nama: dosenNama,
        prodi: dosenProdi,
        email: dosenEmail || `${nidn.trim()}@uim.ac.id`,
        password: regPassword
      });
      setRegisteredSuccess({ ...newDosen, role: 'dosen' });
    } catch (err) {
      console.warn('Register dosen error:', err);
      let msg = err.message || 'Terjadi kesalahan saat pendaftaran dosen.';
      if (err.code === 'auth/email-already-in-use') {
        msg = 'Nomor NIDN atau Email ini sudah pernah didaftarkan.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Kata sandi minimal 6 karakter.';
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-fadeIn">
      {/* Modal Container: Bersih, Rapi, Fokus & Kompak */}
      <div className="bg-white rounded-xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[88vh] my-auto animate-scaleUp text-slate-800">
        
        {/* ================= HEADER MODAL (RINGKAS & FORMAL) ================= */}
        <div className="bg-[#064e3b] text-white p-5 sm:p-6 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-md text-emerald-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Tutup Jendela"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <UimLogo className="w-10 h-10 shrink-0 drop-shadow" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight leading-tight">
                {authTab === 'login' ? 'Login' : 'Daftar Anggota Baru'}
              </h2>
              <p className="text-xs text-emerald-200 mt-0.5">
                Perpustakaan Universitas Islam Madura
              </p>
            </div>
          </div>
        </div>

        {/* ================= ISI KONTEN MODAL ================= */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs bg-white">
          
          {/* Error Alert */}
          {errorMsg && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700 animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* PENDING VERIFICATION NOTICE */}
          {pendingNotice && (
            <div className="p-4 rounded-md bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-2 animate-fadeIn">
              <div className="flex items-center gap-2 font-bold text-amber-800 text-sm">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Menunggu Verifikasi Pustakawan</span>
              </div>
              <p className="leading-relaxed text-[11px]">
                Akun {pendingNotice.role === 'dosen' ? 'Dosen' : 'Mahasiswa'} dengan nomor{' '}
                <strong>{pendingNotice.nim}</strong> ({pendingNotice.nama}) saat ini masih dalam tahap verifikasi oleh staf perpustakaan.
              </p>
              <div className="p-2.5 bg-amber-100/70 rounded-md text-[11px] text-amber-900 leading-snug">
                💡 Silakan hubungi meja sirkulasi perpustakaan atau staf pustakawan untuk aktivasi akun.
              </div>
            </div>
          )}

          {/* REGISTRATION SUCCESS CONFIRMATION */}
          {registeredSuccess ? (
            <div className="text-center py-4 space-y-3 animate-fadeIn">
              <div className="w-12 h-12 bg-emerald-100 border-2 border-emerald-400 text-emerald-700 rounded-md flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {registeredSuccess.role === 'dosen'
                    ? 'Pendaftaran Dosen Berhasil Diajukan!'
                    : 'Pendaftaran Mahasiswa Berhasil Diajukan!'}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Nomor Identitas:{' '}
                  <strong className="text-emerald-800 font-mono">
                    {registeredSuccess.nidn || registeredSuccess.nim}
                  </strong>
                </p>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed max-w-sm mx-auto">
                Data pendaftaran Anda telah tercatat dan masuk ke antrean verifikasi staf Pustakawan UIM. Akun dapat digunakan untuk login setelah disetujui.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRegisteredSuccess(null);
                  setAuthTab('login');
                }}
                className="w-full py-2.5 bg-[#047857] hover:bg-[#065f46] text-white font-bold rounded-md text-xs transition-colors shadow-xs cursor-pointer active:scale-[0.98]"
              >
                Kembali ke Login
              </button>
            </div>
          ) : authTab === 'login' ? (
            /* ========================================================================= */
            /* ================= FORM LOGIN TERPADU (MINIMALIS & MODERN) =============== */
            /* ========================================================================= */
            <form onSubmit={handleUnifiedSubmit} className="space-y-4">
              
              {/* 1. INPUT IDENTITAS (NPM / NIDN / USERNAME) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  NPM / NIDN / Username
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-3 text-slate-400">
                    {detectedFormat?.role === 'admin' ? (
                      <ShieldCheck className="w-4 h-4 text-amber-500" />
                    ) : detectedFormat?.role === 'sivitas' ? (
                      <CreditCard className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <User className="w-4 h-4" />
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="Masukkan NPM, NIDN, atau username..."
                    className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white focus:ring-2 focus:ring-emerald-500/20 text-xs font-medium transition-all"
                  />
                </div>
              </div>

              {/* 2. INPUT KATA SANDI */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={handleFillDefaultAdmin}
                    className="text-[11px] text-slate-400 hover:text-amber-600 transition-colors flex items-center gap-1 font-medium cursor-pointer"
                    title="Isi otomatis kredensial staf pustakawan (admin / admin123)"
                  >
                    <ShieldCheck className="w-3 h-3 text-amber-500" />
                    <span>Akses Admin</span>
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute left-3.5 top-3 text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi..."
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white focus:ring-2 focus:ring-emerald-500/20 text-xs transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    aria-label="Tampilkan sandi"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* 3. INGAT SAYA (CHECKBOX KEBARUAN PRAKTIS) */}
              <div className="flex items-center">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded text-[#047857] border-slate-300 focus:ring-emerald-500 cursor-pointer accent-[#047857]"
                  />
                  <span className="text-[11px] text-slate-600">Ingat identitas saya di perangkat ini</span>
                </label>
              </div>

              {/* 4. TOMBOL LOGIN UTAMA */}
              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 bg-[#047857] hover:bg-[#065f46] text-white font-semibold rounded-md text-sm transition-all shadow-xs hover:shadow disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <LogIn className="w-4 h-4 text-emerald-200" />
                <span>{loading ? 'Memverifikasi...' : 'Login'}</span>
              </button>

              {/* 5. TAUTAN DAFTAR ANGGOTA BARU (SIGN UP) DI BAWAH TOMBOL LOGIN */}
              <div className="text-center pt-2">
                <p className="text-xs text-slate-600">
                  Belum punya akun anggota?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      resetMessages();
                    }}
                    className="text-[#047857] hover:text-[#065f46] font-bold hover:underline cursor-pointer"
                  >
                    Daftar Anggota Baru (Sign Up)
                  </button>
                </p>
              </div>

            </form>
          ) : (
            /* ========================================================================= */
            /* ================= FORM PENDAFTARAN ANGGOTA BARU ========================= */
            /* ========================================================================= */
            <div className="space-y-4">
              
              {/* Pilihan Jenis Anggota Baru: Mahasiswa atau Dosen */}
              <div className="flex p-1 bg-slate-100 rounded-md gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setRegisterRole('mahasiswa')}
                  className={`flex-1 py-1.5 rounded-md font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    registerRole === 'mahasiswa'
                      ? 'bg-white text-[#047857] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Mahasiswa (NPM)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRegisterRole('dosen')}
                  className={`flex-1 py-1.5 rounded-md font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    registerRole === 'dosen'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Dosen (NIDN)</span>
                </button>
              </div>

              {registerRole === 'mahasiswa' ? (
                /* Formulir Registrasi Mahasiswa */
                <form onSubmit={handleRegisterStudent} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nama Lengkap Mahasiswa <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={nama}
                        onChange={(e) => setNama(e.target.value)}
                        placeholder="Nama lengkap sesuai KTM"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#047857] focus:bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Program Studi
                    </label>
                    <div className="relative">
                      <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <select
                        value={prodi}
                        onChange={(e) => setProdi(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#047857] focus:bg-white cursor-pointer text-xs"
                      >
                        {UIM_PRODI_LIST.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nomor Pokok Mahasiswa (NPM) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={nim}
                        onChange={(e) => setNim(e.target.value)}
                        placeholder="Contoh: 2024101001"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#047857] focus:bg-white font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Alamat Email (Opsional)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@student.uim.ac.id"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#047857] focus:bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Kata Sandi <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full pl-9 pr-10 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#047857] focus:bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword(!showRegPassword)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 py-2.5 bg-[#047857] hover:bg-[#065f46] text-white font-semibold rounded-md text-xs uppercase tracking-wider transition-all shadow-xs hover:shadow disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                  >
                    <span>{loading ? 'Mendaftarkan...' : 'Daftar Anggota Mahasiswa'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                /* Formulir Registrasi Dosen */
                <form onSubmit={handleRegisterDosenSubmit} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nama Lengkap & Gelar <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={dosenNama}
                        onChange={(e) => setDosenNama(e.target.value)}
                        placeholder="Contoh: Dr. H. Ahmad Fawaid, M.Pd.I"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Program Studi / Fakultas
                    </label>
                    <div className="relative">
                      <BookOpen className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <select
                        value={dosenProdi}
                        onChange={(e) => setDosenProdi(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white cursor-pointer text-xs"
                      >
                        {UIM_PRODI_LIST.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nomor NIDN / NIP Dosen <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={nidn}
                        onChange={(e) => setNidn(e.target.value)}
                        placeholder="Contoh: 0715088201 / NIP"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Email Resmi Dosen (Opsional)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        value={dosenEmail}
                        onChange={(e) => setDosenEmail(e.target.value)}
                        placeholder="contoh: dosen@uim.ac.id"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Kata Sandi <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full pl-9 pr-10 py-2 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-purple-600 focus:bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword(!showRegPassword)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-semibold rounded-md text-xs uppercase tracking-wider transition-all shadow-xs hover:shadow disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                  >
                    <span>{loading ? 'Mendaftarkan...' : 'Daftar Akun Dosen'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              {/* Tautan Kembali ke Login */}
              <div className="text-center pt-2">
                <p className="text-xs text-slate-600">
                  Sudah memiliki akun anggota?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      resetMessages();
                    }}
                    className="text-[#047857] hover:text-[#065f46] font-bold hover:underline cursor-pointer"
                  >
                    Kembali ke Login
                  </button>
                </p>
              </div>

            </div>
          )}

        </div>

        {/* ================= FOOTER MODAL ================= */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 text-center text-[11px] text-slate-500 shrink-0">
          <span>UPT Perpustakaan Universitas Islam Madura • Gedung Pusat Bettet</span>
        </div>

      </div>
    </div>
  );
}
