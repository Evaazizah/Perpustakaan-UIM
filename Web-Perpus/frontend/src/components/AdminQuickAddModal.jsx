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
import BibliographySchemaFields from './BibliographySchemaFields';
import {
  DEFAULT_BIBLIO_FORM_STATE,
  formatAuthorsSemicolon,
  mapRecordToBiblioFormData,
  normalizeBibliographySchemaFields
} from '../lib/bibliographySchema';
import { X, BookPlus, Check } from 'lucide-react';

const DEFAULT_FORM = DEFAULT_BIBLIO_FORM_STATE;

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
      ...mapRecordToBiblioFormData({
        ...prev,
        ...candidate,
        judul: candidate.judul && candidate.judul !== 'Tanpa Judul' ? candidate.judul : prev.judul,
        penulis: candidate.penulis && candidate.penulis !== 'Anonim' ? candidate.penulis : prev.penulis,
        subjek: candidate.subjek || candidate.kategori || prev.subjek || 'Umum',
        abstrak: candidate.abstrak || candidate.sinopsis || candidate.abstrak_id || prev.abstrak || '',
        cover_url: sanitizeCoverUrl(candidate.cover_url) || prev.cover_url,
        file_url: candidate.pdf_url || candidate.source_url || prev.file_url,
        jenis_karya:
          candidate.jenis_karya && candidate.jenis_karya !== COLLECTION_TYPES.PERLU_VERIFIKASI
            ? candidate.jenis_karya
            : prev.jenis_karya
      }, DEFAULT_FORM)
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
      const isUimOwned = form.is_uim_owned !== false;
      const totalCopies = isUimOwned ? Math.max(0, Number(form.salin) || 0) : 0;
      const isbnIssnVal = String(form.isbn_issn || form.isbn || form.issn || '').trim();
      const isIssn = /^\d{4}[-\s]?\d{3}[\dXx]$/.test(isbnIssnVal);
      const schemaNormalized = normalizeBibliographySchemaFields(form, {
        jenis_karya: targetType,
        isbn: isIssn ? form.isbn || '' : isbnIssnVal,
        issn: isIssn ? isbnIssnVal : form.issn || '',
        publisher: (form.penerbit || (isUimOwned ? 'UIM Press Pamekasan' : '')).trim(),
        synopsis: form.abstrak || form.sinopsis || '',
        category: form.subjek || form.kategori || 'Umum',
        yearVal: Number(form.tahun_terbit || form.tahun) || new Date().getFullYear(),
        isUimOwned,
        totalCopies,
        authors: formatAuthorsSemicolon(form.penulis).split(';').map((s) => s.trim()).filter(Boolean)
      });

      const payload = {
        ...form,
        ...schemaNormalized,
        judul: form.judul.trim(),
        isbn: isIssn ? form.isbn || '' : isbnIssnVal,
        issn: isIssn ? isbnIssnVal : form.issn || '',
        doi: (form.doi || '').trim(),
        cover_url: cleanCover,
        jenis_karya: targetType,
        manual_override: isManualChoice,
        source_name: isUimOwned ? 'Input Manual Admin UIM' : 'Referensi Eksternal (Admin)'
      };

      let savedRecord;
      if (
        targetType === COLLECTION_TYPES.JURNAL ||
        targetType === COLLECTION_TYPES.ARTIKEL ||
        targetType === COLLECTION_TYPES.SKRIPSI
      ) {
        savedRecord = await submitJournal({
          ...payload,
          penulis_utama: payload.penulis,
          abstrak_id: payload.abstrak || payload.sinopsis || '',
          uploader_role: 'admin',
          uploader_nama: 'Admin Pustakawan UIM'
        });
      } else {
        savedRecord = await addBibliografi(payload);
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

          <BibliographySchemaFields
            formData={form}
            setFormData={setForm}
            datalistId="quick-add-biblio-subjek-list"
          />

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
