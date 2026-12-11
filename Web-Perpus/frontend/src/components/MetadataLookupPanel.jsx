import React, { useState, useEffect } from 'react';
import {
  Search,
  Sparkles,
  Check,
  X,
  BookOpen,
  AlertCircle,
  Loader2,
  Upload,
  Trash2,
  Image as ImageIcon
} from 'lucide-react';
import {
  lookupMetadataByDoi,
  lookupMetadataByIsbn,
  lookupMetadataByTitle,
  smartLookupMetadata
} from '../lib/metadataLookupService';
import {
  COLLECTION_TYPE_LABELS,
  sanitizeCoverUrl
} from '../lib/collectionService';
import { readAndCompressCoverFile } from '../lib/coverUploadHelper';

/**
 * Panel Pencarian Metadata & Cover Otomatis (ISBN / DOI / Judul) dengan Preview Sebelum Simpan.
 */
export function MetadataLookupPanel({
  isbnValue = '',
  doiValue = '',
  judulValue = '',
  onApplyMetadata,
  accentColor = 'emerald'
}) {
  const [searchMode, setSearchMode] = useState('auto'); // 'auto' | 'isbn' | 'doi' | 'judul'
  const [queryText, setQueryText] = useState('');
  const [loading, setLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState(null); // { found, candidates, reason }
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [appliedNotice, setAppliedNotice] = useState(false);

  // Sinkronkan default query jika admin sudah mengetik ISBN / DOI / Judul di form
  useEffect(() => {
    if (!queryText) {
      const prefill = isbnValue || doiValue || judulValue || '';
      if (prefill) setQueryText(prefill);
    }
  }, [isbnValue, doiValue, judulValue]);

  const handleLookup = async () => {
    const activeQuery = (queryText || isbnValue || doiValue || judulValue || '').trim();
    if (!activeQuery) {
      setLookupResult({
        found: false,
        candidates: [],
        reason: 'Masukkan ISBN, DOI, atau judul koleksi minimal 3 karakter terlebih dahulu.'
      });
      return;
    }

    setLoading(true);
    setAppliedNotice(false);
    setSelectedIndex(0);

    try {
      let res;
      if (searchMode === 'isbn') {
        res = await lookupMetadataByIsbn(activeQuery);
      } else if (searchMode === 'doi') {
        res = await lookupMetadataByDoi(activeQuery);
      } else if (searchMode === 'judul') {
        res = await lookupMetadataByTitle(activeQuery);
      } else {
        res = await smartLookupMetadata({
          isbn: isbnValue || (/^[0-9Xx-\s]{10,20}$/.test(activeQuery) ? activeQuery : ''),
          doi: doiValue || (/10\.\d{4,9}\//i.test(activeQuery) ? activeQuery : ''),
          judul: activeQuery
        });
      }
      setLookupResult(res);
    } catch (err) {
      setLookupResult({
        found: false,
        candidates: [],
        reason: err?.message || 'Gagal menghubungi layanan pencarian metadata.'
      });
    } finally {
      setLoading(false);
    }
  };

  const candidates = lookupResult?.candidates || [];
  const activeCandidate = candidates[selectedIndex] || candidates[0] || null;

  const handleApply = () => {
    if (!activeCandidate || !onApplyMetadata) return;
    onApplyMetadata(activeCandidate);
    setAppliedNotice(true);
  };

  const ringClass =
    accentColor === 'sky'
      ? 'border-sky-200 bg-sky-50/60'
      : 'border-emerald-200 bg-emerald-50/60';
  const btnClass =
    accentColor === 'sky'
      ? 'bg-[#0284c7] hover:bg-[#0369a1]'
      : 'bg-[#047857] hover:bg-[#064e3b]';

  return (
    <div className={`p-3.5 rounded-2xl border ${ringClass} space-y-2.5 text-xs`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <span>Deteksi Metadata & Cover Otomatis (ISBN / DOI / Judul)</span>
        </div>

        <select
          value={searchMode}
          onChange={(e) => setSearchMode(e.target.value)}
          className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700"
          aria-label="Mode Pencarian Metadata"
        >
          <option value="auto">Otomatis</option>
          <option value="isbn">Cari via ISBN</option>
          <option value="doi">Cari via DOI</option>
          <option value="judul">Cari via Judul</option>
        </select>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleLookup();
              }
            }}
            placeholder="Ketik ISBN (978...), DOI (10....), atau Judul Koleksi..."
            className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <button
          type="button"
          onClick={handleLookup}
          disabled={loading}
          className={`px-3.5 py-2 ${btnClass} text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all disabled:opacity-60 cursor-pointer shrink-0`}
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Mencari...</span>
            </>
          ) : (
            <>
              <Search className="w-3.5 h-3.5" />
              <span>Cari & Preview</span>
            </>
          )}
        </button>
      </div>

      {/* Status Tidak Ditemukan -> tetap arahkan ke pengisian manual */}
      {lookupResult && !lookupResult.found && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-bold block">Metadata otomatis tidak ditemukan.</span>
            <span className="text-amber-800">
              {lookupResult.reason || 'Silakan lengkapi metadata secara manual dan unggah cover sendiri pada form di bawah ini.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLookupResult(null)}
            className="text-amber-600 hover:text-amber-900 p-0.5"
            title="Tutup pesan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Preview Hasil Metadata Sebelum Disimpan */}
      {lookupResult?.found && activeCandidate && (
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                Preview Metadata ({activeCandidate.source_name || 'Sumber Eksternal'})
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                Deteksi: {COLLECTION_TYPE_LABELS[activeCandidate.jenis_karya] || 'Perlu Verifikasi'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLookupResult(null)}
              className="text-slate-400 hover:text-slate-600 p-0.5"
              title="Tutup preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Pilihan kandidat jika hasil pencarian judul > 1 */}
          {candidates.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="text-[10px] text-slate-500 font-semibold shrink-0">Kandidat:</span>
              {candidates.map((cand, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSelectedIndex(idx);
                    setAppliedNotice(false);
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold truncate max-w-[160px] border cursor-pointer ${
                    idx === selectedIndex
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                  title={cand.judul}
                >
                  #{idx + 1} {cand.judul}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-3">
            <div className="w-16 h-22 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
              {activeCandidate.cover_url ? (
                <img
                  src={activeCandidate.cover_url}
                  alt={activeCandidate.judul}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-1 text-slate-400">
                  <BookOpen className="w-5 h-5 mx-auto mb-0.5" />
                  <span className="text-[8px] block leading-tight">Tanpa Cover</span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h4 className="font-bold text-slate-900 text-xs leading-snug line-clamp-2">
                {activeCandidate.judul}
              </h4>
              <p className="text-[11px] text-slate-600 truncate">
                Penulis: <span className="font-semibold">{activeCandidate.penulis}</span>
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                {activeCandidate.penerbit} • {activeCandidate.tahun_terbit || activeCandidate.tahun}
                {activeCandidate.isbn ? ` • ISBN: ${activeCandidate.isbn}` : ''}
                {activeCandidate.doi ? ` • DOI: ${activeCandidate.doi}` : ''}
              </p>
              {activeCandidate.sinopsis && (
                <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed">
                  {activeCandidate.sinopsis}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
            <span className="text-[10px] text-slate-500">
              {appliedNotice
                ? '✓ Metadata telah diterapkan ke form. Silakan periksa sebelum menyimpan.'
                : 'Periksa preview di atas lalu terapkan ke form.'}
            </span>
            <button
              type="button"
              onClick={handleApply}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 shadow-2xs cursor-pointer shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{appliedNotice ? 'Terapkan Ulang' : 'Terapkan ke Form'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Komponen Input Cover dengan Preview Nyata, URL, dan Unggah File Lokal (Tanpa Cover Generik).
 */
export function CoverUploadField({
  coverUrl = '',
  onChangeCover,
  judul = '',
  label = 'Cover Koleksi (Otomatis / URL / Unggah Sendiri)'
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const validPreviewUrl = sanitizeCoverUrl(coverUrl);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const dataUrl = await readAndCompressCoverFile(file);
      onChangeCover(dataUrl);
    } catch (err) {
      setUploadError(err?.message || 'Gagal mengunggah gambar cover.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2 text-xs">
      <label className="block font-bold text-slate-700">{label}</label>
      <div className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
        {/* Preview Thumbnail Cover */}
        <div className="w-16 h-22 rounded-lg border border-slate-300 bg-white overflow-hidden shrink-0 flex items-center justify-center">
          {validPreviewUrl ? (
            <img
              src={validPreviewUrl}
              alt={judul || 'Preview cover'}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-center px-1 text-slate-400">
              <ImageIcon className="w-5 h-5 mx-auto mb-0.5" />
              <span className="text-[8px] block leading-tight">Belum ada cover</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <input
            type="url"
            value={coverUrl.startsWith('data:image/') ? '' : coverUrl}
            onChange={(e) => {
              setUploadError('');
              onChangeCover(e.target.value);
            }}
            placeholder={
              coverUrl.startsWith('data:image/')
                ? 'Cover lokal terunggah (klik Hapus jika ingin ganti URL)'
                : 'https://... URL cover asli (kosongkan jika tidak ada)'
            }
            disabled={coverUrl.startsWith('data:image/')}
            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 disabled:bg-slate-100"
          />

          <div className="flex flex-wrap items-center gap-2">
            <label className="px-2.5 py-1.5 bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-300 hover:border-emerald-400 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 text-emerald-600" />
              <span>{uploading ? 'Memproses...' : 'Unggah Cover Lokal'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {coverUrl && (
              <button
                type="button"
                onClick={() => {
                  setUploadError('');
                  onChangeCover('');
                }}
                className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus Cover</span>
              </button>
            )}
          </div>

          {uploadError && (
            <p className="text-[11px] text-red-600 font-medium">{uploadError}</p>
          )}
          {coverUrl && !validPreviewUrl && (
            <p className="text-[11px] text-amber-700">
              URL gambar placeholder/generik tidak digunakan. Gunakan cover asli koleksi atau unggah gambar lokal.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
