import React, { useState, useEffect } from 'react';
import {
  X,
  BookOpen,
  FileText,
  Award,
  GraduationCap,
  Sparkles,
  CheckCircle,
  AlertCircle,
  Upload,
  Link as LinkIcon,
  HelpCircle,
  Layers,
  Send,
  Building,
  Calendar,
  Hash,
  Bookmark
} from 'lucide-react';
import { submitJournal } from '../lib/journalService';
import { addBibliografi } from '../lib/bookService';
import { COLLECTION_TYPES, sanitizeCoverUrl } from '../lib/collectionService';
import { MetadataLookupPanel, CoverUploadField } from './MetadataLookupPanel';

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

const KATEGORI_BUKU_LIST = [
  'Teknologi Informasi & Komputer',
  'Pendidikan & Keguruan',
  'Agama Islam & Syariah',
  'Pertanian & Agroteknologi',
  'Hukum & Perundang-undangan',
  'Ekonomi & Perbankan Syariah',
  'Sosial & Ilmu Politik',
  'Sastra, Bahasa & Budaya',
  'Sains, Matematika & Riset',
  'Buku Ajar & Modul Kuliah',
  'Monograf & Hasil Penelitian'
];

export default function InputKaryaModal({
  isOpen,
  onClose,
  currentUser,
  onSuccess
}) {
  const isDosen = currentUser?.role === 'dosen';
  const isAdmin = currentUser?.role === 'admin';

  // 1. Jenis Karya ('buku' | 'artikel' | 'jurnal' | 'skripsi')
  const [jenisKarya, setJenisKarya] = useState('buku');

  // 2. Data Penulis
  const [tipePenulis, setTipePenulis] = useState(isDosen ? 'dosen' : 'mahasiswa');
  const [penulisUtama, setPenulisUtama] = useState(currentUser?.nama || '');
  const [nimNidn, setNimNidn] = useState(currentUser?.nidn || currentUser?.nim || '');
  const [prodi, setProdi] = useState(currentUser?.prodi || UIM_PRODI_LIST[0]);
  const [rekanPenulis, setRekanPenulis] = useState('');

  // 3. Data Umum Karya
  const [judul, setJudul] = useState('');
  const [tahun, setTahun] = useState(new Date().getFullYear());
  const [fileUrl, setFileUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [kataKunci, setKataKunci] = useState('');

  // 4. Spesifik Buku
  const [kategoriBuku, setKategoriBuku] = useState(KATEGORI_BUKU_LIST[0]);
  const [penerbit, setPenerbit] = useState('UIM Press Pamekasan');
  const [kotaTerbit, setKotaTerbit] = useState('Pamekasan');
  const [edisi, setEdisi] = useState('Cetakan ke-1');
  const [isbn, setIsbn] = useState('');
  const [jumlahHalaman, setJumlahHalaman] = useState('');
  const [sinopsis, setSinopsis] = useState('');

  // 5. Spesifik Artikel Seminar / Prosiding
  const [namaProsiding, setNamaProsiding] = useState('');
  const [forumSeminar, setForumSeminar] = useState('');
  const [halamanArtikel, setHalamanArtikel] = useState('');
  const [abstrakArtikel, setAbstrakArtikel] = useState('');

  // 6. Spesifik Jurnal Ilmiah
  const [namaJurnal, setNamaJurnal] = useState('Jurnal Inovasi Sains dan Teknologi UIM');
  const [volume, setVolume] = useState('Vol. 1');
  const [nomor, setNomor] = useState('No. 1');
  const [halamanJurnal, setHalamanJurnal] = useState('1-12');
  const [issn, setIssn] = useState('');
  const [doi, setDoi] = useState('');
  const [abstrakId, setAbstrakId] = useState('');
  const [abstrakEn, setAbstrakEn] = useState('');

  // 7. Spesifik Skripsi & Tugas Akhir
  const [dosenPembimbing1, setDosenPembimbing1] = useState('');
  const [dosenPembimbing2, setDosenPembimbing2] = useState('');
  const [dosenPenguji, setDosenPenguji] = useState('');
  const [tahunLulus, setTahunLulus] = useState(new Date().getFullYear());
  const [jenjang, setJenjang] = useState('S1 - Sarjana');
  const [abstrakSkripsi, setAbstrakSkripsi] = useState('');

  // State operasional
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Sync saat user berubah
  useEffect(() => {
    if (currentUser) {
      setPenulisUtama(currentUser.nama || '');
      setNimNidn(currentUser.nidn || currentUser.nim || '');
      setTipePenulis(currentUser.role === 'dosen' ? 'dosen' : 'mahasiswa');
      if (currentUser.prodi) setProdi(currentUser.prodi);
    }
  }, [currentUser]);

  if (!isOpen) return null;

  const handleApplyLookup = (candidate) => {
    if (!candidate) return;
    if (candidate.judul && candidate.judul !== 'Tanpa Judul') setJudul(candidate.judul);
    if (candidate.penulis_utama && candidate.penulis_utama !== 'Anonim' && (!penulisUtama || isAdmin)) {
      setPenulisUtama(candidate.penulis_utama);
    }
    if (candidate.rekan_penulis) setRekanPenulis(candidate.rekan_penulis);
    if (candidate.tahun_terbit || candidate.tahun) setTahun(candidate.tahun_terbit || candidate.tahun);
    if (candidate.isbn) setIsbn(candidate.isbn);
    if (candidate.issn) setIssn(candidate.issn);
    if (candidate.doi) setDoi(candidate.doi);
    if (candidate.penerbit) setPenerbit(candidate.penerbit);
    if (candidate.jumlah_halaman) setJumlahHalaman(candidate.jumlah_halaman);
    if (candidate.volume) setVolume(candidate.volume);
    if (candidate.nomor) setNomor(candidate.nomor);
    if (candidate.halaman) {
      setHalamanJurnal(candidate.halaman);
      setHalamanArtikel(candidate.halaman);
    }
    if (candidate.nama_jurnal) {
      setNamaJurnal(candidate.nama_jurnal);
      setNamaProsiding(candidate.nama_jurnal);
    }
    if (candidate.kata_kunci) setKataKunci(candidate.kata_kunci);
    if (candidate.pdf_url || candidate.source_url) setFileUrl(candidate.pdf_url || candidate.source_url);
    const cleanCover = sanitizeCoverUrl(candidate.cover_url);
    if (cleanCover) setCoverUrl(cleanCover);
    const abs = candidate.sinopsis || candidate.abstrak_id || '';
    if (abs) {
      setSinopsis(abs);
      setAbstrakArtikel(abs);
      setAbstrakId(abs);
      setAbstrakSkripsi(abs);
    }
    if (
      candidate.jenis_karya &&
      candidate.jenis_karya !== COLLECTION_TYPES.PERLU_VERIFIKASI &&
      ['buku', 'artikel', 'jurnal', 'skripsi'].includes(candidate.jenis_karya)
    ) {
      setJenisKarya(candidate.jenis_karya);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!judul.trim()) {
      setErrorMsg('Judul karya wajib diisi!');
      return;
    }
    if (!penulisUtama.trim()) {
      setErrorMsg('Nama penulis utama wajib diisi!');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const cleanCover = sanitizeCoverUrl(coverUrl);

      // 1. JIKA PILIH BUKU: Simpan khusus di Halaman Buku (Katalog Koleksi Utama OPAC)
      if (jenisKarya === 'buku') {
        const createdBook = await addBibliografi({
          judul: judul.trim(),
          penulis: penulisUtama.trim(),
          rekan_penulis: rekanPenulis.trim(),
          kategori: kategoriBuku,
          penerbit: penerbit.trim() || 'UIM Press Pamekasan',
          kota_terbit: kotaTerbit.trim() || 'Pamekasan',
          edisi: edisi.trim() || 'Cetakan ke-1',
          isbn: isbn.trim() || '',
          salin: 1,
          total_eksemplar: 1,
          jumlah_halaman: jumlahHalaman.trim(),
          tahun_terbit: Number(tahun) || new Date().getFullYear(),
          tahun: Number(tahun) || new Date().getFullYear(),
          sinopsis: sinopsis.trim(),
          cover_url: cleanCover,
          file_url: fileUrl.trim(),
          jenis_karya: 'buku',
          document_type: 'buku',
          manual_override: true,
          is_uim_owned: true,
          source_name: isAdmin ? 'Input Manual Admin UIM' : 'Unggahan Sivitas UIM',
          universitas: 'Universitas Islam Madura',
          uploader_uid: currentUser?.uid || currentUser?.id || 'anon',
          uploader_nama: currentUser?.nama || penulisUtama.trim(),
          uploader_role: currentUser?.role || 'user',
          nim_nidn: nimNidn.trim(),
          isPromoted: true
        });

        alert(`Sukses! Buku "${judul.trim()}" telah berhasil disimpan ke Halaman Buku (Katalog Perpustakaan).`);
        if (onSuccess) onSuccess(createdBook);
        onClose();
        return;
      }

      // 2. DATA UNTUK ARTIKEL, JURNAL, DAN SKRIPSI
      const payload = {
        jenis_karya: jenisKarya,
        manual_override: true,
        is_uim_owned: true,
        source_name: isAdmin ? 'Input Manual Admin UIM' : 'Unggahan Sivitas UIM',
        cover_url: cleanCover,
        judul: judul.trim(),
        tipe_penulis: tipePenulis,
        penulis_utama: penulisUtama.trim(),
        nim_nidn: nimNidn.trim(),
        prodi,
        fakultas: 'Universitas Islam Madura',
        rekan_penulis: rekanPenulis.trim(),
        tahun: Number(tahun) || new Date().getFullYear(),
        file_url: fileUrl.trim(),
        uploader_uid: currentUser?.uid || currentUser?.id || 'anon',
        uploader_role: currentUser?.role || 'user',
        uploader_nama: currentUser?.nama || penulisUtama.trim()
      };

      if (jenisKarya === 'artikel') {
        // JIKA PILIH ARTIKEL: Simpan khusus di Halaman Artikel & Prosiding
        payload.document_type = 'prosiding';
        payload.nama_prosiding = namaProsiding.trim() || 'Prosiding Seminar Ilmiah Sivitas UIM';
        payload.forum_seminar = forumSeminar.trim() || 'Seminar Nasional / Internasional Kampus';
        payload.halaman = halamanArtikel.trim() || '1-10';
        payload.abstrak_id = abstrakArtikel.trim() || sinopsis.trim();
        payload.kata_kunci = kataKunci.trim();
        payload.nama_jurnal = payload.nama_prosiding;

        const created = await submitJournal(payload);
        alert(`Sukses! Artikel "${judul.trim()}" telah berhasil disimpan khusus ke Halaman Artikel & Prosiding.`);
        if (onSuccess) onSuccess(created);
        onClose();
        return;
      } else if (jenisKarya === 'skripsi') {
        // JIKA PILIH SKRIPSI: Simpan khusus di Halaman Repositori Skripsi & Tugas Akhir
        payload.document_type = 'skripsi';
        payload.nama_jurnal = `Repositori Tugas Akhir & Skripsi UIM (${jenjang})`;
        payload.dosen_pembimbing1 = dosenPembimbing1.trim();
        payload.dosen_pembimbing2 = dosenPembimbing2.trim();
        payload.dosen_penguji = dosenPenguji.trim();
        payload.tahun_lulus = Number(tahunLulus) || Number(tahun) || new Date().getFullYear();
        payload.jenjang = jenjang;
        payload.abstrak_id = abstrakSkripsi.trim() || sinopsis.trim();
        payload.kata_kunci = kataKunci.trim();

        const created = await submitJournal(payload);
        alert(`Sukses! Skripsi "${judul.trim()}" telah berhasil disimpan khusus ke Halaman Repositori Skripsi.`);
        if (onSuccess) onSuccess(created);
        onClose();
        return;
      } else {
        // JIKA PILIH JURNAL: Simpan khusus di Halaman Jurnal Ilmiah
        payload.document_type = 'jurnal';
        payload.nama_jurnal = namaJurnal.trim() || 'Jurnal Inovasi Sains dan Teknologi UIM';
        payload.volume = volume.trim() || 'Vol. 1';
        payload.nomor = nomor.trim() || 'No. 1';
        payload.halaman = halamanJurnal.trim() || '1-12';
        payload.issn = issn.trim();
        payload.doi = doi.trim();
        payload.abstrak_id = abstrakId.trim() || sinopsis.trim();
        payload.abstrak_en = abstrakEn.trim();
        payload.kata_kunci = kataKunci.trim();

        const created = await submitJournal(payload);
        alert(`Sukses! Jurnal Ilmiah "${judul.trim()}" telah berhasil disimpan khusus ke Halaman Jurnal Kampus.`);
        if (onSuccess) onSuccess(created);
        onClose();
        return;
      }
    } catch (err) {
      console.error('Gagal mengajukan karya:', err);
      setErrorMsg(err.message || 'Terjadi kesalahan saat menyimpan karya.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header Modal */}
        <div className="bg-gradient-to-r from-[#022c22] via-[#064e3b] to-[#047857] p-5 sm:p-6 text-white shrink-0 relative">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 text-emerald-200 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-400 text-emerald-950 shadow-md">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                Input Karya Mandiri Sivitas UIM
              </h2>
              <p className="text-xs text-emerald-100/90 mt-0.5">
                Karya Pendidik (Dosen) & Mahasiswa: Buku Teks, Artikel Prosiding, Jurnal Ilmiah, & Skripsi
              </p>
            </div>
          </div>

          {/* Pilihan 4 Jenis Karya yang Tersimpan ke Halaman Masing-Masing */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-emerald-700/50">
            <button
              type="button"
              onClick={() => setJenisKarya('buku')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                jenisKarya === 'buku'
                  ? 'bg-amber-400 text-slate-950 shadow-md scale-102 ring-2 ring-white/60'
                  : 'bg-emerald-900/60 text-emerald-100 hover:bg-emerald-800'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>1. Buku Teks</span>
            </button>

            <button
              type="button"
              onClick={() => setJenisKarya('artikel')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                jenisKarya === 'artikel'
                  ? 'bg-amber-400 text-slate-950 shadow-md scale-102 ring-2 ring-white/60'
                  : 'bg-emerald-900/60 text-emerald-100 hover:bg-emerald-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>2. Artikel & Prosiding</span>
            </button>

            <button
              type="button"
              onClick={() => setJenisKarya('jurnal')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                jenisKarya === 'jurnal'
                  ? 'bg-amber-400 text-slate-950 shadow-md scale-102 ring-2 ring-white/60'
                  : 'bg-emerald-900/60 text-emerald-100 hover:bg-emerald-800'
              }`}
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>3. Jurnal Ilmiah</span>
            </button>

            <button
              type="button"
              onClick={() => setJenisKarya('skripsi')}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                jenisKarya === 'skripsi'
                  ? 'bg-amber-400 text-slate-950 shadow-md scale-102 ring-2 ring-white/60'
                  : 'bg-emerald-900/60 text-emerald-100 hover:bg-emerald-800'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span>4. Skripsi / TA</span>
            </button>
          </div>

          {/* Indikator Fokus Halaman Tempat Tersimpan */}
          <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-black/30 text-[11px] flex flex-wrap items-center justify-between gap-1 text-emerald-200">
            <span>Tujuan Penyimpanan:</span>
            <span className="font-bold text-amber-300">
              {jenisKarya === 'buku' && '📍 Tersimpan di Halaman Buku (Katalog Utama OPAC)'}
              {jenisKarya === 'artikel' && '📍 Tersimpan di Halaman Artikel & Prosiding Seminar'}
              {jenisKarya === 'jurnal' && '📍 Tersimpan di Halaman Jurnal Ilmiah Kampus'}
              {jenisKarya === 'skripsi' && '📍 Tersimpan di Halaman Repositori Skripsi & Tugas Akhir'}
            </span>
          </div>
        </div>

        {/* Error Alert jika ada */}
        {errorMsg && (
          <div className="bg-red-50 text-red-800 p-3 px-6 text-xs font-semibold flex items-center gap-2 border-b border-red-200 shrink-0">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs text-slate-700 bg-slate-50/40">
          
          {/* Deteksi Metadata & Cover Otomatis (ISBN / DOI / Judul) dengan Preview */}
          <MetadataLookupPanel
            isbnValue={isbn}
            doiValue={doi}
            judulValue={judul}
            onApplyMetadata={handleApplyLookup}
          />

          {/* Identitas Penulis (Autofill dari Akun) */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-emerald-700" />
                <span>Identitas Penulis (Sesuai Akun Masuk)</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                {isDosen ? 'Pendidik / Dosen UIM' : 'Mahasiswa Sivitas'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Penulis Utama <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={penulisUtama}
                  onChange={(e) => setPenulisUtama(e.target.value)}
                  placeholder="Nama lengkap & gelar"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600 font-medium"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tipePenulis === 'dosen' ? 'NIDN / NIP Dosen' : 'NIM / Nomor Mahasiswa'} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nimNidn}
                  onChange={(e) => setNimNidn(e.target.value)}
                  placeholder="Nomor identitas akademik"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Program Studi <span className="text-red-500">*</span>
                </label>
                <select
                  value={prodi}
                  onChange={(e) => setProdi(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                >
                  {UIM_PRODI_LIST.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Penulis Tambahan / Co-Author <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <input
                  type="text"
                  value={rekanPenulis}
                  onChange={(e) => setRekanPenulis(e.target.value)}
                  placeholder="Contoh: Dosen Pembimbing, Rekan Peneliti (pisahkan koma)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* ================= FORM SPESIFIK 1: BUKU ================= */}
          {jenisKarya === 'buku' && (
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-emerald-100 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-emerald-800 border-b border-slate-100 pb-2">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <h3 className="font-bold text-slate-900 text-xs">
                  Metadata Koleksi Buku (Buku Teks, Ajar, Monograf, E-Book)
                </h3>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Judul Lengkap Buku <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Metodologi Penelitian Kuantitatif & Kualitatif Terapan Kampus"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600 font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kategori / Klasifikasi Koleksi</label>
                  <select
                    value={kategoriBuku}
                    onChange={(e) => setKategoriBuku(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  >
                    {KATEGORI_BUKU_LIST.map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ISBN (Jika Sudah Terdaftar)</label>
                  <input
                    type="text"
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    placeholder="Contoh: 978-602-xxx-xxx-x"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Penerbit</label>
                  <input
                    type="text"
                    value={penerbit}
                    onChange={(e) => setPenerbit(e.target.value)}
                    placeholder="Contoh: UIM Press Pamekasan"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kota Terbit</label>
                  <input
                    type="text"
                    value={kotaTerbit}
                    onChange={(e) => setKotaTerbit(e.target.value)}
                    placeholder="Pamekasan / Surabaya"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Terbit</label>
                  <input
                    type="number"
                    value={tahun}
                    onChange={(e) => setTahun(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-center focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Edisi / Cetakan</label>
                  <input
                    type="text"
                    value={edisi}
                    onChange={(e) => setEdisi(e.target.value)}
                    placeholder="Contoh: Cetakan ke-1 (Edisi Revisi)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jumlah Halaman / Tebal</label>
                  <input
                    type="text"
                    value={jumlahHalaman}
                    onChange={(e) => setJumlahHalaman(e.target.value)}
                    placeholder="Contoh: xiv + 230 halaman"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Sinopsis / Ringkasan Isi Buku <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={sinopsis}
                  onChange={(e) => setSinopsis(e.target.value)}
                  placeholder="Tuliskan ulasan ringkas atau sinopsis buku untuk informasi pembaca katalog..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>

              <CoverUploadField
                coverUrl={coverUrl}
                onChangeCover={setCoverUrl}
                judul={judul}
              />

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tautan File E-Book / Dokumen PDF (Google Drive / Direct Link)
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="url"
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/... atau tautan penyimpanan dokumen"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Tips: Masukkan tautan Google Drive / repository kampus agar sivitas lain dapat membaca fulltext naskah.
                </p>
              </div>
            </div>
          )}

          {/* ================= FORM SPESIFIK 2: ARTIKEL ================= */}
          {jenisKarya === 'artikel' && (
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-sky-100 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-sky-800 border-b border-slate-100 pb-2">
                <FileText className="w-4 h-4 text-sky-700" />
                <h3 className="font-bold text-slate-900 text-xs">
                  Metadata Artikel Ilmiah (Makalah Seminar, Konferensi, Prosiding)
                </h3>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Judul Artikel Ilmiah <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Penerapan Algoritma Cosine Similarity dalam Pencarian Semantik"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600 font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Forum / Acara Seminar <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={forumSeminar}
                    onChange={(e) => setForumSeminar(e.target.value)}
                    placeholder="Contoh: Seminar Nasional Sains dan Rekayasa UIM"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Buku Prosiding / Publikasi</label>
                  <input
                    type="text"
                    value={namaProsiding}
                    onChange={(e) => setNamaProsiding(e.target.value)}
                    placeholder="Contoh: Prosiding SNSR Vol. 3"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Publikasi</label>
                  <input
                    type="number"
                    value={tahun}
                    onChange={(e) => setTahun(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Rentang Halaman Prosiding</label>
                  <input
                    type="text"
                    value={halamanArtikel}
                    onChange={(e) => setHalamanArtikel(e.target.value)}
                    placeholder="Contoh: Hal. 45-56"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Abstrak Artikel Ilmiah <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={abstrakArtikel}
                  onChange={(e) => setAbstrakArtikel(e.target.value)}
                  placeholder="Ringkasan latar belakang, metode, hasil temuan, dan kesimpulan artikel..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kata Kunci (Keywords)</label>
                <input
                  type="text"
                  value={kataKunci}
                  onChange={(e) => setKataKunci(e.target.value)}
                  placeholder="Contoh: Machine Learning, Perpustakaan Digital, UIM (pisahkan koma)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tautan Dokumen PDF Fulltext</label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="url"
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="https://... URL naskah PDF"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= FORM SPESIFIK 3: JURNAL ================= */}
          {jenisKarya === 'jurnal' && (
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-purple-100 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-purple-800 border-b border-slate-100 pb-2">
                <Award className="w-4 h-4 text-purple-700" />
                <h3 className="font-bold text-slate-900 text-xs">
                  Metadata Artikel Jurnal Ilmiah (Berkala / Terindeks)
                </h3>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Judul Naskah Jurnal <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Analisis Kinerja Algoritma Rekomendasi SLiMS Berbasis IBCF"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-purple-600 font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Jurnal Ilmiah <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={namaJurnal}
                    onChange={(e) => setNamaJurnal(e.target.value)}
                    placeholder="Contoh: Jurnal Inovasi Sains dan Teknologi UIM"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-purple-600"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Volume</label>
                    <input
                      type="text"
                      value={volume}
                      onChange={(e) => setVolume(e.target.value)}
                      placeholder="Vol. 1"
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nomor</label>
                    <input
                      type="text"
                      value={nomor}
                      onChange={(e) => setNomor(e.target.value)}
                      placeholder="No. 1"
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tahun</label>
                    <input
                      type="number"
                      value={tahun}
                      onChange={(e) => setTahun(e.target.value)}
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Halaman</label>
                  <input
                    type="text"
                    value={halamanJurnal}
                    onChange={(e) => setHalamanJurnal(e.target.value)}
                    placeholder="1-12"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ISSN / e-ISSN</label>
                  <input
                    type="text"
                    value={issn}
                    onChange={(e) => setIssn(e.target.value)}
                    placeholder="xxxx-xxxx"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">DOI (Digital Object Identifier)</label>
                  <input
                    type="text"
                    value={doi}
                    onChange={(e) => setDoi(e.target.value)}
                    placeholder="10.xxxxx/..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Abstrak (Bahasa Indonesia) <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={abstrakId}
                  onChange={(e) => setAbstrakId(e.target.value)}
                  placeholder="Abstrak naskah jurnal..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-purple-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kata Kunci</label>
                <input
                  type="text"
                  value={kataKunci}
                  onChange={(e) => setKataKunci(e.target.value)}
                  placeholder="Kata kunci dipisahkan koma"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tautan Dokumen PDF Fulltext</label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="url"
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="https://... URL file dokumen jurnal PDF"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= FORM SPESIFIK 4: SKRIPSI & TUGAS AKHIR ================= */}
          {jenisKarya === 'skripsi' && (
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-amber-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-amber-900 border-b border-slate-100 pb-2">
                <GraduationCap className="w-4 h-4 text-amber-700" />
                <h3 className="font-bold text-slate-900 text-xs">
                  Metadata Skripsi, Tesis, & Tugas Akhir (Tersimpan di Halaman Repositori)
                </h3>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Judul Lengkap Skripsi / Tugas Akhir <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Rancang Bangun Sistem Temu Kembali Dokumen Berbasis Cosine Similarity"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-600 font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenjang Pendidikan</label>
                  <select
                    value={jenjang}
                    onChange={(e) => setJenjang(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-600 cursor-pointer"
                  >
                    <option value="S1 - Sarjana">S1 - Sarjana</option>
                    <option value="S2 - Magister">S2 - Magister</option>
                    <option value="D3 - Ahli Madya">D3 - Ahli Madya</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Ujian / Kelulusan</label>
                  <input
                    type="number"
                    value={tahunLulus}
                    onChange={(e) => setTahunLulus(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-center focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Dosen Pembimbing 1 (Utama) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={dosenPembimbing1}
                    onChange={(e) => setDosenPembimbing1(e.target.value)}
                    placeholder="Nama dosen pembimbing utama & gelar"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Dosen Pembimbing 2 (Pendamping)
                  </label>
                  <input
                    type="text"
                    value={dosenPembimbing2}
                    onChange={(e) => setDosenPembimbing2(e.target.value)}
                    placeholder="Nama dosen pembimbing kedua & gelar"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Dosen Penguji / Dewan Sidang
                </label>
                <input
                  type="text"
                  value={dosenPenguji}
                  onChange={(e) => setDosenPenguji(e.target.value)}
                  placeholder="Nama penguji sidang (pisahkan koma jika lebih dari satu)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Abstrak Skripsi / Ringkasan Penelitian <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={abstrakSkripsi}
                  onChange={(e) => setAbstrakSkripsi(e.target.value)}
                  placeholder="Ringkasan latar belakang, rumusan masalah, metodologi, hasil penelitian, dan kesimpulan..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kata Kunci (Keywords)</label>
                <input
                  type="text"
                  value={kataKunci}
                  onChange={(e) => setKataKunci(e.target.value)}
                  placeholder="Contoh: Skripsi, Algoritma, UIM Pamekasan"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tautan File Dokumen Skripsi PDF Fulltext</label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="url"
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="https://... URL file dokumen naskah skripsi PDF"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Notifikasi Prosedur Kurasi */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-[11px] text-emerald-900">
            <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold block">
                {isDosen
                  ? 'Akses Khusus Dosen Sivitas Akademika UIM:'
                  : 'Prosedur Kurasi Karya Mandiri Sivitas:'}
              </span>
              <p className="text-slate-600 leading-relaxed">
                {jenisKarya === 'buku'
                  ? 'Karya Buku yang Anda simpan akan langsung masuk ke Halaman Buku (Katalog Koleksi Utama Perpustakaan) dan dapat dicari di OPAC publik.'
                  : jenisKarya === 'artikel'
                  ? 'Naskah Artikel akan langsung tersimpan di Halaman Artikel & Prosiding Seminar Civitas.'
                  : jenisKarya === 'skripsi'
                  ? 'Skripsi / Tugas Akhir akan langsung tersimpan di Halaman Repositori Skripsi Civitas UIM.'
                  : 'Jurnal Ilmiah akan langsung tersimpan di Halaman Portal Jurnal Kampus.'}
              </p>
            </div>
          </div>

          {/* Submit Actions */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 bg-[#047857] hover:bg-[#064e3b] text-white font-bold rounded-xl transition-all shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Menyimpan ke Halaman {jenisKarya === 'buku' ? 'Buku' : jenisKarya === 'artikel' ? 'Artikel' : jenisKarya === 'jurnal' ? 'Jurnal' : 'Skripsi'}...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    Simpan ke Halaman {jenisKarya === 'buku' ? 'Buku (Katalog)' : jenisKarya === 'artikel' ? 'Artikel & Prosiding' : jenisKarya === 'jurnal' ? 'Jurnal Ilmiah' : 'Repositori Skripsi'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
