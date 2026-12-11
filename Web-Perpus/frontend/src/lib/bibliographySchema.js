/**
 * ==============================================================================
 * SKEMA TUNGGAL METADATA BIBLIOGRAFI PERPUSTAKAAN UIM (MANUAL, CRAWLING, & OCR)
 * ==============================================================================
 * Menyatukan 22 ruas bibliografi agar struktur input manual, impor crawling,
 * serta pemindai OCR (Kabel USB & API) selalu seragam dan tersimpan rapi.
 */

export const LOKASI_KOLEKSI_OPTIONS = [
  'Fak. Agama Islam',
  'Fak. Ekonomi',
  'Fak. Hukum',
  'Fak. Kesehatan',
  'Fak. Mipa',
  'Fak. Pendidikan',
  'Fak. Pertanian',
  'Fak. Teknik',
  'Karya Dosen',
  'Jurnal',
  'Artikel',
  'Skripsi',
  'Referensi',
  'Ensiklopedia',
  'Kamus',
  'Penelitian',
  'Umum'
];

export const TIPE_KOLEKSI_OPTIONS = [
  'Agama',
  'Agribisnis',
  'Agrobisnis',
  'Agroteknologi',
  'Ekonomi',
  'Hukum',
  'Fisika',
  'Biologi',
  'Inggris',
  'PAUD',
  'Matematika',
  'Sistem Informasi',
  'Teknik Informatika',
  'D3 Farmasi',
  'D3 Kebidanan',
  'Buku Ajar Dosen',
  'Ensiklopedia',
  'Jurnal Internasional',
  'Jurnal Nasional',
  'Skripsi',
  'Reference',
  'Umum'
];

export const BAHASA_OPTIONS = [
  'Indonesia',
  'Inggris',
  'Arab',
  'Madura',
  'Lainnya'
];

export const SUBJEK_SUGGESTIONS = [
  'Umum',
  'Teknologi Informasi',
  'Ilmu Agama Islam',
  'Studi Islam',
  'Ekonomi Islam',
  'Ilmu-ilmu Sosial',
  'Ilmu-ilmu Terapan',
  'Pendidikan',
  'Hukum',
  'Kesehatan & Farmasi',
  'Pertanian & Agribisnis',
  'Matematika & IPA',
  'Kesusastraan',
  'Kesenian, Hiburan, dan Olahraga'
];

export const SUMBER_PEROLEHAN_OPTIONS = ['Beli', 'Hadiah/Hibah'];

export const OPAC_VISIBILITY_OPTIONS = [
  { value: 'tunjukan', label: 'Tunjukan' },
  { value: 'sembunyikan', label: 'Sembunyikan' }
];

export const PROMOSI_BERANDA_OPTIONS = [
  { value: 'promosikan', label: 'Promosikan' },
  { value: 'jangan', label: 'Jangan Promosikan' }
];

export const DEFAULT_BIBLIO_FORM_STATE = {
  judul: '',
  penulis: '',
  isbn_issn: '',
  isbn: '',
  issn: '',
  doi: '',
  penerbit: 'UIM Press Pamekasan',
  tempat_terbit: 'Pamekasan',
  tahun_terbit: new Date().getFullYear(),
  edisi: '',
  kolasi: '',
  bahasa: 'Indonesia',
  subjek: 'Umum',
  kategori: 'Umum',
  abstrak: '',
  sinopsis: '',
  lokasi: 'Umum',
  tipe_koleksi: 'Umum',
  lokasi_rak: '',
  sumber_perolehan: 'Beli',
  klasifikasi: '',
  nomor_panggil: '',
  salin: 1,
  kode_eksemplar: '',
  sembunyikan_opac: 'tunjukan',
  promosikan_beranda: 'promosikan',
  isPromoted: true,
  isHiddenInOpac: false,
  jenis_karya: 'auto',
  is_uim_owned: true,
  universitas: 'Universitas Islam Madura',
  cover_url: '',
  file_url: '',
  download_allowed: false
};

function matchCanonicalOption(rawValue, options = []) {
  const val = String(rawValue || '').trim();
  if (!val) return '';
  const lower = val.toLowerCase();
  const exact = options.find((opt) => opt.toLowerCase() === lower);
  return exact || '';
}

export function formatAuthorsSemicolon(rawAuthors) {
  if (Array.isArray(rawAuthors)) {
    const cleaned = rawAuthors.map((a) => String(a || '').trim()).filter(Boolean);
    return cleaned.join('; ') || 'Anonim';
  }
  const str = String(rawAuthors || '').trim();
  if (!str) return 'Anonim';
  return str
    .split(/\s*[;\n|]\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join('; ');
}

export function normalizeLanguageValue(rawLang = '') {
  const val = String(rawLang || '').trim().toLowerCase();
  if (!val) return 'Indonesia';
  if (/^(id|ind|indonesia|indonesian|bahasa indonesia)$/.test(val)) return 'Indonesia';
  if (/^(en|eng|english|inggris|bahasa inggris)$/.test(val)) return 'Inggris';
  if (/^(ar|ara|arab|arabic|bahasa arab)$/.test(val)) return 'Arab';
  if (/^(mad|madura|bahasa madura)$/.test(val)) return 'Madura';
  const matched = matchCanonicalOption(rawLang, BAHASA_OPTIONS);
  return matched || String(rawLang).trim();
}

export function inferLokasiKoleksi(raw = {}, jenisKarya = 'buku') {
  const explicit =
    matchCanonicalOption(raw.lokasi, LOKASI_KOLEKSI_OPTIONS) ||
    matchCanonicalOption(raw.tipe_lokasi, LOKASI_KOLEKSI_OPTIONS);
  if (explicit) return explicit;

  const text = [
    raw.lokasi,
    raw.tipe_lokasi,
    raw.fakultas,
    raw.prodi,
    raw.subjek,
    raw.kategori,
    raw.judul,
    raw.nama_jurnal,
    raw.nama_prosiding
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (jenisKarya === 'skripsi' || /\b(skripsi|tesis|disertasi)\b/.test(text)) return 'Skripsi';
  if (jenisKarya === 'jurnal' || /\bjurnal\b/.test(text)) return 'Jurnal';
  if (jenisKarya === 'artikel' || /\b(artikel|prosiding|seminar|konferensi)\b/.test(text)) return 'Artikel';
  if (/\bensiklopedia\b/.test(text)) return 'Ensiklopedia';
  if (/\bkamus\b/.test(text)) return 'Kamus';
  if (/\breferensi|reference\b/.test(text)) return 'Referensi';
  if (/\b(agama\s*islam|fai|syariah|tarbiyah|ushuluddin|fiqih|tafsir|hadis)\b/.test(text)) return 'Fak. Agama Islam';
  if (/\b(ekonomi|akuntansi|manajemen|perbankan|syariah)\b/.test(text)) return 'Fak. Ekonomi';
  if (/\b(hukum|perdata|pidana|tata\s*negara)\b/.test(text)) return 'Fak. Hukum';
  if (/\b(kesehatan|farmasi|kebidanan|keperawatan|kedokteran|medis)\b/.test(text)) return 'Fak. Kesehatan';
  if (/\b(mipa|fisika|biologi|kimia|matematika)\b/.test(text)) return 'Fak. Mipa';
  if (/\b(pendidikan|paud|pgsd|fkip|keguruan)\b/.test(text)) return 'Fak. Pendidikan';
  if (/\b(pertanian|agribisnis|agrobisnis|agroteknologi|agronomi)\b/.test(text)) return 'Fak. Pertanian';
  if (/\b(teknik|informatika|sistem\s*informasi|elektro|sipil|mesin|komputer)\b/.test(text)) return 'Fak. Teknik';
  if (/\b(penelitian|riset|research)\b/.test(text)) return 'Penelitian';
  if (/\b(karya\s*dosen|buku\s*ajar)\b/.test(text)) return 'Karya Dosen';
  return 'Umum';
}

export function inferTipeKoleksi(raw = {}, jenisKarya = 'buku') {
  const explicit = matchCanonicalOption(raw.tipe_koleksi, TIPE_KOLEKSI_OPTIONS);
  if (explicit) return explicit;

  const text = [
    raw.tipe_koleksi,
    raw.subjek,
    raw.kategori,
    raw.prodi,
    raw.judul,
    raw.nama_jurnal,
    raw.keyword,
    raw.kata_kunci
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (jenisKarya === 'skripsi' || /\bskripsi\b/.test(text)) return 'Skripsi';
  if (/\bd3\s*farmasi|farmasi\b/.test(text)) return 'D3 Farmasi';
  if (/\bd3\s*kebidanan|kebidanan\b/.test(text)) return 'D3 Kebidanan';
  if (/\bteknik\s*informatika|informatika|computational|software\s*engineering\b/.test(text)) return 'Teknik Informatika';
  if (/\bsistem\s*informasi|information\s*system\b/.test(text)) return 'Sistem Informasi';
  if (/\bbuku\s*ajar\s*dosen\b/.test(text)) return 'Buku Ajar Dosen';
  if (/\bensiklopedia\b/.test(text)) return 'Ensiklopedia';
  if (/\bagroteknologi\b/.test(text)) return 'Agroteknologi';
  if (/\bagribisnis\b/.test(text)) return 'Agribisnis';
  if (/\bagrobisnis\b/.test(text)) return 'Agrobisnis';
  if (/\bpaud\b/.test(text)) return 'PAUD';
  if (/\bmatematika\b/.test(text)) return 'Matematika';
  if (/\bfisika\b/.test(text)) return 'Fisika';
  if (/\bbiologi\b/.test(text)) return 'Biologi';
  if (/\binggris|english\b/.test(text)) return 'Inggris';
  if (/\bhukum\b/.test(text)) return 'Hukum';
  if (/\bekonomi|akuntansi|manajemen\b/.test(text)) return 'Ekonomi';
  if (/\bagama|islam|fiqih|alquran|syariah\b/.test(text)) return 'Agama';
  if (/\breferensi|reference\b/.test(text)) return 'Reference';
  if (jenisKarya === 'jurnal' || jenisKarya === 'artikel') {
    const lang = normalizeLanguageValue(raw.bahasa || raw.language);
    if (lang === 'Inggris' || /\binternasional|international\b/.test(text)) {
      return 'Jurnal Internasional';
    }
    return 'Jurnal Nasional';
  }
  return 'Umum';
}

export function normalizeSumberPerolehan(rawVal = '') {
  const val = String(rawVal || '').trim().toLowerCase();
  if (/hadiah|hibah|sumbangan|wakaf|donasi|gift|grant/.test(val)) return 'Hadiah/Hibah';
  return 'Beli';
}

export function normalizeOpacVisibility(raw = {}) {
  const strVal = String(raw.sembunyikan_opac || raw.opac_visibility || '').trim().toLowerCase();
  if (raw.isHiddenInOpac === true || strVal === 'sembunyikan' || strVal === 'hide' || strVal === 'hidden' || strVal === 'ya' || strVal === 'true') {
    return { sembunyikan_opac: 'sembunyikan', isHiddenInOpac: true };
  }
  return { sembunyikan_opac: 'tunjukan', isHiddenInOpac: false };
}

export function normalizePromosiBeranda(raw = {}) {
  const strVal = String(raw.promosikan_beranda || raw.promote_home || '').trim().toLowerCase();
  if (raw.isPromoted === false || strVal === 'jangan' || strVal === 'jangan promosikan' || strVal === 'tidak' || strVal === 'no' || strVal === 'false') {
    return { promosikan_beranda: 'jangan', isPromoted: false };
  }
  if (raw.isPromoted === true || strVal === 'promosikan' || strVal === 'ya' || strVal === 'yes' || strVal === 'true') {
    return { promosikan_beranda: 'promosikan', isPromoted: true };
  }
  return { promosikan_beranda: 'promosikan', isPromoted: true };
}

export function normalizeBibliographySchemaFields(
  raw = {},
  {
    jenis_karya = 'buku',
    isbn = '',
    issn = '',
    publisher = '',
    synopsis = '',
    category = 'Umum',
    yearVal = new Date().getFullYear(),
    isUimOwned = true,
    totalCopies = 1,
    authors = []
  } = {}
) {
  const rawSubjek = raw.subjek ?? raw.subject ?? raw.kategori ?? category ?? 'Umum';
  const subjek = (
    Array.isArray(rawSubjek)
      ? rawSubjek.map((s) => String(s || '').trim()).filter(Boolean).join('; ')
      : String(rawSubjek || '').trim()
  ) || 'Umum';
  const abstrak = String(raw.abstrak || raw.abstrak_id || raw.sinopsis || raw.abstract || synopsis || '').trim();
  const isbnIssn = String(raw.isbn_issn || isbn || issn || '').trim();
  const tempatTerbit = String(
    raw.tempat_terbit || raw.kota_terbit || raw.place_of_publication || raw.publish_place || raw.kota || (isUimOwned ? 'Pamekasan' : '')
  ).trim();
  const edisi = String(raw.edisi || raw.edition || raw.cetakan || '').trim();
  const kolasi = String(raw.kolasi || raw.deskripsi_fisik || raw.collation || raw.physical_desc || '').trim();
  const bahasa = normalizeLanguageValue(raw.bahasa || raw.language || raw.lang);
  const lokasi = inferLokasiKoleksi(raw, jenis_karya);
  const tipeKoleksi = inferTipeKoleksi(raw, jenis_karya);
  const lokasiRakRaw = String(raw.lokasi_rak || raw.shelf_location || raw.rak || '').trim();
  const sumberPerolehan = normalizeSumberPerolehan(raw.sumber_perolehan || raw.acquisition_source);
  const klasifikasi = String(raw.klasifikasi || raw.ddc || raw.classification || '').trim();
  const nomorPanggil = String(raw.nomor_panggil || raw.no_panggil || raw.call_number || '').trim();
  const rawKodeEks =
    raw.kode_eksemplar ??
    raw.kode_inventaris ??
    (Array.isArray(raw.eksemplar) ? raw.eksemplar.map((e) => e?.kode_eksemplar || e).filter(Boolean) : null) ??
    raw.item_code ??
    raw.barcode ??
    '';
  const kodeEksemplar = Array.isArray(rawKodeEks)
    ? rawKodeEks.map((k) => String(k || '').trim()).filter(Boolean).join('; ')
    : String(rawKodeEks || '').trim();
  const resolvedCopies = Number.isFinite(Number(raw.jumlah_eksemplar ?? raw.total_eksemplar ?? raw.salin))
    ? Number(raw.jumlah_eksemplar ?? raw.total_eksemplar ?? raw.salin)
    : totalCopies;
  const opac = normalizeOpacVisibility(raw);
  const promosi = normalizePromosiBeranda(raw);
  const penulisSemicolon = formatAuthorsSemicolon(
    authors.length > 0 ? authors : raw.penulis || raw.pengarang || raw.author
  );

  return {
    penulis: penulisSemicolon,
    isbn_issn: isbnIssn,
    penerbit: publisher,
    tempat_terbit: tempatTerbit,
    tahun_terbit: Number(raw.tahun_terbit || raw.tahun || yearVal) || new Date().getFullYear(),
    tahun: Number(raw.tahun || raw.tahun_terbit || yearVal) || new Date().getFullYear(),
    edisi,
    kolasi,
    deskripsi_fisik: kolasi,
    bahasa,
    subjek,
    kategori: subjek,
    abstrak,
    sinopsis: abstrak,
    abstrak_id: String(raw.abstrak_id || abstrak).trim(),
    lokasi,
    tipe_koleksi: tipeKoleksi,
    lokasi_rak: lokasiRakRaw,
    sumber_perolehan: sumberPerolehan,
    klasifikasi,
    nomor_panggil: nomorPanggil,
    no_panggil: nomorPanggil,
    salin: isUimOwned ? Math.max(0, resolvedCopies || 0) : 0,
    total_eksemplar: isUimOwned ? Math.max(0, resolvedCopies || 0) : 0,
    kode_eksemplar: kodeEksemplar,
    ...opac,
    ...promosi
  };
}

export function mapRecordToBiblioFormData(record = {}, baseForm = DEFAULT_BIBLIO_FORM_STATE) {
  const yearVal = Number(record.tahun_terbit || record.tahun) || new Date().getFullYear();
  const isbnIssnVal = record.isbn_issn || record.isbn || record.issn || '';
  const subjekVal = record.subjek || record.kategori || baseForm.subjek || 'Umum';
  const abstrakVal = record.abstrak || record.sinopsis || record.abstrak_id || '';
  const opac = normalizeOpacVisibility(record);
  const promosi = normalizePromosiBeranda(record);
  const isManualType =
    record.jenis_karya && record.jenis_karya !== 'perlu_verifikasi'
      ? record.jenis_karya
      : 'auto';

  return {
    ...baseForm,
    ...record,
    judul: record.judul || '',
    penulis: formatAuthorsSemicolon(record.authors?.length ? record.authors : record.penulis || record.penulis_utama || ''),
    isbn_issn: isbnIssnVal,
    isbn: record.isbn || isbnIssnVal,
    issn: record.issn || '',
    doi: record.doi || '',
    penerbit: record.penerbit || record.nama_jurnal || record.nama_prosiding || '',
    tempat_terbit: record.tempat_terbit || baseForm.tempat_terbit || '',
    tahun_terbit: yearVal,
    edisi: record.edisi || '',
    kolasi: record.kolasi || record.deskripsi_fisik || '',
    bahasa: normalizeLanguageValue(record.bahasa),
    subjek: subjekVal,
    kategori: subjekVal,
    abstrak: abstrakVal,
    sinopsis: abstrakVal,
    lokasi: inferLokasiKoleksi(record, record.jenis_karya || 'buku'),
    tipe_koleksi: inferTipeKoleksi(record, record.jenis_karya || 'buku'),
    lokasi_rak: record.lokasi_rak || '',
    sumber_perolehan: normalizeSumberPerolehan(record.sumber_perolehan),
    klasifikasi: record.klasifikasi || '',
    nomor_panggil: record.nomor_panggil || record.no_panggil || '',
    salin: record.is_uim_owned === false ? 0 : Number(record.total_eksemplar ?? record.salin ?? baseForm.salin ?? 1),
    kode_eksemplar: record.kode_eksemplar || '',
    sembunyikan_opac: opac.sembunyikan_opac,
    isHiddenInOpac: opac.isHiddenInOpac,
    promosikan_beranda: promosi.promosikan_beranda,
    isPromoted: promosi.isPromoted,
    jenis_karya: isManualType,
    is_uim_owned: typeof record.is_uim_owned === 'boolean' ? record.is_uim_owned : true,
    universitas: record.universitas || record.owner_institution || '',
    file_url: record.file_url || record.pdf_url || record.source_url || '',
    cover_url: record.cover_url || '',
    download_allowed: Boolean(record.download_allowed)
  };
}

export function splitDelimitedRow(line, delimiter = ',') {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result.map((col) => col.replace(/^["']|["']$/g, '').trim());
}

/**
 * Parser CSV/TSV seragam untuk Crawling dan OCR sesuai kerangka 22 ruas bibliografi UIM.
 */
export function buildUnifiedCsvObjects(rawText, defaultSource = 'CSV Koleksi UIM') {
  const lines = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  if (/^\s*(?:judul|title|penulis|pengarang|author|isbn|issn|doi|penerbit|tahun)\s*[:=]/i.test(firstLine)) {
    return [];
  }

  const delimiter = firstLine.includes('\t')
    ? '\t'
    : (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length
    ? ';'
    : ',';

  const header = splitDelimitedRow(firstLine, delimiter).map((h) => h.toLowerCase());
  const hasHeaderKeyword =
    header.length >= 2 &&
    header.some((h) => /judul|title|penulis|pengarang|author|isbn|issn|doi|tahun|year|jurnal|jenis|type|subjek|lokasi/.test(h));
  if (!hasHeaderKeyword) return [];

  return lines.slice(1).map((line) => {
    const cols = splitDelimitedRow(line, delimiter);
    const getVal = (pattern) => {
      const idx = header.findIndex((h) => pattern.test(h));
      return idx >= 0 ? cols[idx] || '' : '';
    };
    const isbnIssn = getVal(/isbn|issn/);
    const subjek = getVal(/subjek|subject|kategori|category/) || 'Umum';
    const abstrak = getVal(/abstrak|abstract|sinopsis|desc/);
    return {
      judul: getVal(/judul|title/) || cols[0] || '',
      penulis: getVal(/pengarang|penulis|author/) || cols[1] || '',
      isbn_issn: isbnIssn || cols[2] || '',
      isbn: getVal(/\bisbn\b/) || (/^(?:97[89][-\s]?)?[\d-]{9,16}[\dXx]$/.test(isbnIssn) ? isbnIssn : ''),
      issn: getVal(/\bissn\b/) || (/^\d{4}[-\s]?\d{3}[\dXx]$/.test(isbnIssn) ? isbnIssn : ''),
      doi: getVal(/\bdoi\b/),
      penerbit: getVal(/penerbit|publisher/),
      tempat_terbit: getVal(/tempat\s*terbit|kota|place/),
      tahun_terbit: getVal(/tahun|year/),
      edisi: getVal(/edisi|cetakan|edition/),
      kolasi: getVal(/kolasi|deskripsi\s*fisik|collation|halaman/),
      bahasa: getVal(/bahasa|language/) || 'Indonesia',
      subjek,
      kategori: subjek,
      abstrak,
      sinopsis: abstrak,
      lokasi: getVal(/^lokasi$|lokasi\s*koleksi|unit/),
      tipe_koleksi: getVal(/tipe\s*koleksi|^tipe$/),
      lokasi_rak: getVal(/lokasi\s*rak|^rak$|shelf/),
      sumber_perolehan: getVal(/sumber\s*perolehan|perolehan/),
      klasifikasi: getVal(/klasifikasi|ddc/),
      nomor_panggil: getVal(/nomor\s*panggil|no\s*panggil|call/),
      salin: getVal(/jumlah\s*eksemplar|\bsalin\b|\bstok\b|^eksemplar$/),
      kode_eksemplar: getVal(/kode\s*eksemplar|barcode|item\s*code/),
      sembunyikan_opac: getVal(/sembunyikan|opac/),
      promosikan_beranda: getVal(/promosi|beranda/),
      nama_jurnal: getVal(/nama\s*jurnal|jurnal|journal|venue/),
      nama_prosiding: getVal(/prosiding|proceeding|conference/),
      jenis_karya: getVal(/jenis|type|format/),
      universitas: getVal(/universitas|institusi|institution/),
      url: getVal(/url|link|tautan/),
      cover_url: getVal(/cover|sampul/),
      source_name: defaultSource
    };
  });
}
