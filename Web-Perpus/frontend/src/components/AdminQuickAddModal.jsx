import React, { useState, useMemo } from 'react';
import { addBibliografi } from '../lib/bookService';
import { submitJournal } from '../lib/journalService';
import {
  COLLECTION_TYPES,
  COLLECTION_TYPE_LABELS,
  classifyCollectionMetadata,
  sanitizeCoverUrl
} from '../lib/collectionService';
import { MetadataLookupPanel, CoverUploadField } from './MetadataLookupPanel';
import { X, BookPlus, Check } from 'lucide-react';

const DEFAULT_FORM = {
  judul: '',
  penulis: '',
  kategori: 'Ilmu-ilmu Sosial',
  jenis_karya: 'auto',
  isbn: '',
  doi: '',
  penerbit: 'UIM Press Pamekasan',
  tahun_terbit: new Date().getFullYear(),
  salin: 1,
  lokasi_rak: 'Rak Koleksi Utama',
  universitas: 'Universitas Islam Madura',
  is_uim_owned: true,
  sinopsis: '',
  cover_url: '',
  file_url: '',
  download_allowed: false
};

export default function AdminQuickAddModal({ isOpen, onClose, onBookAdded }) {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [loading, setLoading] = useState(false);

  const detectedClassification = useMemo(() => {
    if (form.jenis_karya !== 'auto') {
      return {
        jenis_karya: form.jenis_karya,
        reason: 'Dipilih manual oleh Admin'
      };
    }
    const res = classifyCollectionMetadata({
      ...form,
      source: form.is_uim_owned ? 'Input Manual Admin UIM' : 'Referensi Eksternal'
    });
    return {
      jenis_karya: res.jenis_karya,
      reason: res.classification_reason
    };
  }, [form]);

  if (!isOpen) return null;

  const handleApplyLookup = (candidate) => {
    setForm((prev) => ({
      ...prev,
      judul: candidate.judul && candidate.judul !== 'Tanpa Judul' ? candidate.judul : prev.judul,
      penulis: candidate.penulis && candidate.penulis !== 'Anonim' ? candidate.penulis : prev.penulis,
      kategori: candidate.kategori && candidate.kategori !== 'Umum' ? candidate.kategori : prev.kategori,
      isbn: candidate.isbn || prev.isbn,
      doi: candidate.doi || prev.doi,
      penerbit: candidate.penerbit || prev.penerbit,
      tahun_terbit: candidate.tahun_terbit || candidate.tahun || prev.tahun_terbit,
      sinopsis: candidate.sinopsis || candidate.abstrak_id || prev.sinopsis,
      cover_url: sanitizeCoverUrl(candidate.cover_url) || prev.cover_url,
      file_url: candidate.pdf_url || candidate.source_url || prev.file_url,
      jenis_karya:
        candidate.jenis_karya && candidate.jenis_karya !== COLLECTION_TYPES.PERLU_VERIFIKASI
          ? candidate.jenis_karya
          : prev.jenis_karya
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.judul.trim() || !form.penulis.trim()) return;

    setLoading(true);
    try {
      const targetType = detectedClassification.jenis_karya;
      const isManualChoice = form.jenis_karya !== 'auto';
      const cleanCover = sanitizeCoverUrl(form.cover_url);

      let savedRecord;
      if (
        targetType === COLLECTION_TYPES.JURNAL ||
        targetType === COLLECTION_TYPES.ARTIKEL ||
        targetType === COLLECTION_TYPES.SKRIPSI
      ) {
        savedRecord = await submitJournal({
          ...form,
          jenis_karya: targetType,
          manual_override: isManualChoice,
          penulis_utama: form.penulis.trim(),
          tahun: Number(form.tahun_terbit) || new Date().getFullYear(),
          abstrak_id: form.sinopsis.trim(),
          cover_url: cleanCover,
          uploader_role: 'admin',
          uploader_nama: 'Admin Pustakawan UIM',
          source_name: form.is_uim_owned ? 'Input Manual Admin UIM' : 'Referensi Eksternal (Admin)'
        });
      } else {
        savedRecord = await addBibliografi({
          ...form,
          judul: form.judul.trim(),
          penulis: form.penulis.trim(),
          isbn: form.isbn.trim(),
          doi: form.doi.trim(),
          penerbit: form.penerbit.trim() || 'UIM Press Pamekasan',
          tahun_terbit: Number(form.tahun_terbit) || new Date().getFullYear(),
          salin: form.is_uim_owned ? Math.max(0, Number(form.salin) || 0) : 0,
          total_eksemplar: form.is_uim_owned ? Math.max(0, Number(form.salin) || 0) : 0,
          sinopsis: form.sinopsis.trim(),
          cover_url: cleanCover,
          jenis_karya: targetType,
          manual_override: isManualChoice,
          source_name: form.is_uim_owned ? 'Input Manual Admin UIM' : 'Referensi Eksternal (Admin)'
        });
      }

      if (onBookAdded) onBookAdded(savedRecord);
      onClose();
      setForm(DEFAULT_FORM);
    } catch (err) {
      alert(err.message || 'Gagal menambahkan koleksi');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200">
        <div className="p-5 bg-gradient-to-r from-[#064e3b] to-[#047857] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              <BookPlus className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">Input Cepat Koleksi Bibliografi</h3>
              <p className="text-[11px] text-emerald-100">
                Cari otomatis via ISBN / DOI / Judul dengan preview, atau isi manual lengkap beserta cover
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-xl text-emerald-100 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
          {/* Pencarian Otomatis + Preview */}
          <MetadataLookupPanel
            isbnValue={form.isbn}
            doiValue={form.doi}
            judulValue={form.judul}
            onApplyMetadata={handleApplyLookup}
          />

          {/* Jenis Koleksi & Status Klasifikasi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Jenis Koleksi</label>
              <select
                value={form.jenis_karya}
                onChange={(e) => setForm({ ...form, jenis_karya: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
              >
                <option value="auto">Otomatis (Deteksi Metadata)</option>
                <option value="buku">Buku Teks</option>
                <option value="jurnal">Jurnal Ilmiah</option>
                <option value="artikel">Artikel & Prosiding</option>
                <option value="skripsi">Repository Skripsi</option>
              </select>
            </div>
            <div className="flex flex-col justify-center">
              <span className="text-[10px] font-bold uppercase text-slate-500">Hasil Klasifikasi</span>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                    detectedClassification.jenis_karya === 'perlu_verifikasi'
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  {COLLECTION_TYPE_LABELS[detectedClassification.jenis_karya] || 'Perlu Verifikasi'}
                </span>
              </div>
              <span className="text-[10px] text-slate-500 mt-1 line-clamp-1" title={detectedClassification.reason}>
                {detectedClassification.reason}
              </span>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Judul Koleksi <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.judul}
              onChange={(e) => setForm({ ...form, judul: e.target.value })}
              placeholder="Contoh: Metodologi Penelitian Hukum Islam"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Pengarang / Penulis <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.penulis}
                onChange={(e) => setForm({ ...form, penulis: e.target.value })}
                placeholder="Nama Pengarang"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Subjek / Kategori</label>
              <select
                value={form.kategori}
                onChange={(e) => setForm({ ...form, kategori: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
              >
                <option value="Ilmu-ilmu Sosial">Ilmu-ilmu Sosial</option>
                <option value="Ilmu Agama Islam">Ilmu Agama Islam</option>
                <option value="Teknologi Informasi">Teknologi Informasi</option>
                <option value="Ekonomi Islam">Ekonomi Islam</option>
                <option value="Kesusastraan">Kesusastraan</option>
                <option value="Ilmu-ilmu Terapan">Ilmu-ilmu Terapan</option>
                <option value="Kesenian, Hiburan, dan Olahraga">Kesenian, Hiburan, dan Olahraga</option>
                <option value="Umum">Umum</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">ISBN / ISSN</label>
              <input
                type="text"
                value={form.isbn}
                onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                placeholder="978-602-xxx"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">DOI (Opsional)</label>
              <input
                type="text"
                value={form.doi}
                onChange={(e) => setForm({ ...form, doi: e.target.value })}
                placeholder="10.xxxx/..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Tahun Terbit</label>
              <input
                type="number"
                value={form.tahun_terbit}
                onChange={(e) => setForm({ ...form, tahun_terbit: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Eksemplar Fisik</label>
              <input
                type="number"
                min={0}
                disabled={!form.is_uim_owned}
                value={form.is_uim_owned ? form.salin : 0}
                onChange={(e) => setForm({ ...form, salin: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Penerbit</label>
              <input
                type="text"
                value={form.penerbit}
                onChange={(e) => setForm({ ...form, penerbit: e.target.value })}
                placeholder="UIM Press Pamekasan"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Lokasi Rak / Penempatan</label>
              <input
                type="text"
                value={form.lokasi_rak}
                onChange={(e) => setForm({ ...form, lokasi_rak: e.target.value })}
                placeholder="Rak 101 - FAI"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
              />
            </div>
          </div>

          {/* Kepemilikan Institusi & Akses Digital */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_uim_owned}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      is_uim_owned: e.target.checked,
                      universitas: e.target.checked ? 'Universitas Islam Madura' : form.universitas === 'Universitas Islam Madura' ? '' : form.universitas
                    })
                  }
                />
                <span>Inventaris / Koleksi Resmi Milik Perpustakaan UIM</span>
              </label>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.download_allowed}
                  onChange={(e) => setForm({ ...form, download_allowed: e.target.checked })}
                />
                <span>Izinkan Download File Digital</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Institusi Pemilik / Afiliasi</label>
                <input
                  type="text"
                  value={form.universitas}
                  onChange={(e) => setForm({ ...form, universitas: e.target.value })}
                  placeholder="Universitas Islam Madura atau Kampus Mitra"
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tautan File PDF / Sumber Digital (Opsional)</label>
                <input
                  type="url"
                  value={form.file_url}
                  onChange={(e) => setForm({ ...form, file_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Cover Upload + Preview (Tanpa Fallback Unsplash) */}
          <CoverUploadField
            coverUrl={form.cover_url}
            onChangeCover={(val) => setForm({ ...form, cover_url: val })}
            judul={form.judul}
          />

          <div>
            <label className="block font-bold text-slate-700 mb-1">Sinopsis & Catatan Ringkas</label>
            <textarea
              rows={3}
              value={form.sinopsis}
              onChange={(e) => setForm({ ...form, sinopsis: e.target.value })}
              placeholder="Ringkasan isi buku atau deskripsi singkat koleksi perpustakaan..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{loading ? 'Menyimpan...' : 'Simpan Koleksi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
