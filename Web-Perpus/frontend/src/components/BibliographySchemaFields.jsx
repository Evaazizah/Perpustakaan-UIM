import React from 'react';
import {
  BAHASA_OPTIONS,
  LOKASI_KOLEKSI_OPTIONS,
  OPAC_VISIBILITY_OPTIONS,
  PROMOSI_BERANDA_OPTIONS,
  SUBJEK_SUGGESTIONS,
  SUMBER_PEROLEHAN_OPTIONS,
  TIPE_KOLEKSI_OPTIONS
} from '../lib/bibliographySchema';
import { cleanIsbn, isValidIssnFormat } from '../lib/collectionService';

/**
 * Komponen Kerangka Ruas Bibliografi Standar Perpustakaan UIM
 * Dipakai bersama oleh form Tambah/Sunting Bibliografi dan Quick-Add Admin.
 */
export default function BibliographySchemaFields({
  formData,
  setFormData,
  datalistId = 'biblio-subjek-list'
}) {
  const updateField = (patch) => setFormData((prev) => ({ ...prev, ...patch }));

  const handleIsbnIssnChange = (val) => {
    const cleaned = cleanIsbn(val);
    const isIssn = isValidIssnFormat(val);
    updateField({
      isbn_issn: val,
      isbn: isIssn ? formData.isbn || '' : cleaned || val,
      issn: isIssn ? val : formData.issn || ''
    });
  };

  return (
    <div className="space-y-3 text-xs text-slate-700">
      {/* 1. Judul Buku & Pengarang (;) */}
      <div>
        <label className="block font-bold text-slate-800 mb-1">
          Judul Buku / Koleksi <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          required
          value={formData.judul || ''}
          onChange={(e) => updateField({ judul: e.target.value })}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          placeholder="Judul lengkap koleksi..."
        />
      </div>

      <div>
        <label className="block font-bold text-slate-800 mb-1">
          Pengarang <span className="text-red-500">*</span>{' '}
          <span className="text-[10px] font-normal text-slate-500">
            (pisahkan dengan <code className="font-mono font-bold">;</code> jika lebih dari satu pengarang)
          </span>
        </label>
        <input
          type="text"
          required
          value={formData.penulis || ''}
          onChange={(e) => updateField({ penulis: e.target.value })}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          placeholder="Contoh: Dr. Ahmad Fauzan, M.Kom; Siti Aminah, M.Sc."
        />
      </div>

      {/* 2. ISBN/ISSN, DOI, Penerbit, Tempat Terbit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-bold text-slate-800 mb-1">ISBN / ISSN</label>
          <input
            type="text"
            value={formData.isbn_issn ?? formData.isbn ?? formData.issn ?? ''}
            onChange={(e) => handleIsbnIssnChange(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            placeholder="978-623-... atau 2549-8871"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">DOI (Opsional)</label>
          <input
            type="text"
            value={formData.doi || ''}
            onChange={(e) => updateField({ doi: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            placeholder="10.xxxx/..."
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block font-bold text-slate-800 mb-1">Penerbit</label>
          <input
            type="text"
            value={formData.penerbit || ''}
            onChange={(e) => updateField({ penerbit: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            placeholder="UIM Press Pamekasan"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Tempat Terbit</label>
          <input
            type="text"
            value={formData.tempat_terbit || ''}
            onChange={(e) => updateField({ tempat_terbit: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            placeholder="Pamekasan"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Tahun Terbit</label>
          <input
            type="number"
            value={formData.tahun_terbit || formData.tahun || new Date().getFullYear()}
            onChange={(e) => updateField({ tahun_terbit: e.target.value, tahun: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Edisi / Cetakan</label>
          <input
            type="text"
            value={formData.edisi || ''}
            onChange={(e) => updateField({ edisi: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            placeholder="Cet. 1 / Ed. Revisi"
          />
        </div>
      </div>

      {/* 3. Deskripsi Fisik/Kolasi, Bahasa, Subjek */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block font-bold text-slate-800 mb-1">Deskripsi Fisik / Kolasi</label>
          <input
            type="text"
            value={formData.kolasi ?? formData.deskripsi_fisik ?? ''}
            onChange={(e) => updateField({ kolasi: e.target.value, deskripsi_fisik: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            placeholder="xii, 240 hlm.; 21 cm"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Bahasa</label>
          <select
            value={formData.bahasa || 'Indonesia'}
            onChange={(e) => updateField({ bahasa: e.target.value })}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
          >
            {BAHASA_OPTIONS.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Subjek</label>
          <input
            type="text"
            list={datalistId}
            value={formData.subjek ?? formData.kategori ?? ''}
            onChange={(e) => updateField({ subjek: e.target.value, kategori: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            placeholder="Subjek / topik utama..."
          />
          <datalist id={datalistId}>
            {SUBJEK_SUGGESTIONS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      </div>

      {/* 4. Lokasi, Tipe Koleksi, Lokasi Rak (angka), Sumber Perolehan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block font-bold text-slate-800 mb-1">Lokasi</label>
          <select
            value={formData.lokasi || 'Umum'}
            onChange={(e) => updateField({ lokasi: e.target.value })}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
          >
            {LOKASI_KOLEKSI_OPTIONS.map((lok) => (
              <option key={lok} value={lok}>{lok}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Tipe Koleksi</label>
          <select
            value={formData.tipe_koleksi || 'Umum'}
            onChange={(e) => updateField({ tipe_koleksi: e.target.value })}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
          >
            {TIPE_KOLEKSI_OPTIONS.map((tk) => (
              <option key={tk} value={tk}>{tk}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Lokasi Rak (Angka di Perpus)</label>
          <input
            type="text"
            value={formData.lokasi_rak || ''}
            onChange={(e) => updateField({ lokasi_rak: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            placeholder="Contoh: 101"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Sumber Perolehan</label>
          <select
            value={formData.sumber_perolehan || 'Beli'}
            onChange={(e) => updateField({ sumber_perolehan: e.target.value })}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
          >
            {SUMBER_PEROLEHAN_OPTIONS.map((sp) => (
              <option key={sp} value={sp}>{sp}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 5. Klasifikasi, Nomor Panggil, Jumlah Eksemplar, Kode Eksemplar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block font-bold text-slate-800 mb-1">Klasifikasi</label>
          <input
            type="text"
            value={formData.klasifikasi || ''}
            onChange={(e) => updateField({ klasifikasi: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            placeholder="Contoh: 005.1"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Nomor Panggil</label>
          <input
            type="text"
            value={formData.nomor_panggil ?? formData.no_panggil ?? ''}
            onChange={(e) => updateField({ nomor_panggil: e.target.value, no_panggil: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            placeholder="005.1 FAU r"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Jumlah Eksemplar</label>
          <input
            type="number"
            min={0}
            disabled={formData.is_uim_owned === false}
            value={formData.is_uim_owned === false ? 0 : (formData.salin ?? 1)}
            onChange={(e) => updateField({ salin: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Kode Eksemplar</label>
          <input
            type="text"
            disabled={formData.is_uim_owned === false}
            value={formData.is_uim_owned === false ? '' : (formData.kode_eksemplar || '')}
            onChange={(e) => updateField({ kode_eksemplar: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
            placeholder="UIM-B0001"
          />
        </div>
      </div>

      {/* 6. Abstrak */}
      <div>
        <label className="block font-bold text-slate-800 mb-1">Abstrak</label>
        <textarea
          rows={3}
          value={formData.abstrak ?? formData.sinopsis ?? ''}
          onChange={(e) => updateField({ abstrak: e.target.value, sinopsis: e.target.value })}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          placeholder="Abstrak atau ringkasan isi koleksi..."
        />
      </div>

      {/* 7. Sembunyikan di OPAC & Promosikan Ke Beranda */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
        <div>
          <label className="block font-bold text-slate-800 mb-1">Sembunyikan di OPAC</label>
          <select
            value={formData.sembunyikan_opac || (formData.isHiddenInOpac ? 'sembunyikan' : 'tunjukan')}
            onChange={(e) => {
              const val = e.target.value;
              updateField({ sembunyikan_opac: val, isHiddenInOpac: val === 'sembunyikan' });
            }}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
          >
            {OPAC_VISIBILITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-slate-800 mb-1">Promosikan Ke Beranda</label>
          <select
            value={formData.promosikan_beranda || (formData.isPromoted === false ? 'jangan' : 'promosikan')}
            onChange={(e) => {
              const val = e.target.value;
              updateField({ promosikan_beranda: val, isPromoted: val === 'promosikan' });
            }}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
          >
            {PROMOSI_BERANDA_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
