/**
 * ==============================================================================
 * COLLECTION ENGINE TERPADU: KLASIFIKASI, NORMALISASI, KEPEMILIKAN & AKSES
 * ==============================================================================
 * Single source of truth untuk:
 * 1. Klasifikasi koleksi berbasis metadata & sumber dokumen (bukan sekadar judul).
 * 2. Normalisasi payload crawling multi-sumber & deteksi duplikasi.
 * 3. Penentuan kepemilikan institusi (UIM vs Referensi Eksternal) & stok fisik.
 * 4. Pemisahan tautan DOI, URL sumber publikasi, akses online, dan file PDF unduhan.
 * 5. Validasi cover agar tidak memakai gambar stok generik yang tidak relevan.
 */

import { normalizeBibliographySchemaFields } from './bibliographySchema';

export const COLLECTION_TYPES = {
  BUKU: 'buku',
  JURNAL: 'jurnal',
  ARTIKEL: 'artikel',
  SKRIPSI: 'skripsi',
  PERLU_VERIFIKASI: 'perlu_verifikasi'
};

export const COLLECTION_TYPE_LABELS = {
  buku: 'Buku Teks',
  jurnal: 'Jurnal Ilmiah',
  artikel: 'Artikel & Prosiding',
  skripsi: 'Repository Skripsi',
  perlu_verifikasi: 'Perlu Verifikasi'
};

export const OWNERSHIP_STATUS = {
  UIM_INVENTORY: 'uim_inventory',
  UIM_REPOSITORY: 'uim_repository',
  EXTERNAL_REFERENCE: 'external_reference'
};

export const ACCESS_LEVELS = {
  PUBLIC: 'public',
  MEMBER_ONLY: 'member_only',
  VIEW_ONLY: 'view_only',
  EXTERNAL_REDIRECT: 'external_redirect'
};

export const LEGACY_CACHE_CLEANUP_FLAG = 'uim_digilib_crawling_purge_v20261201';

const TEST_STAGING_TITLES = new Set([
  'jurnal uji staging routing',
  'koleksi ambigu tanpa metadata',
  'penerapan fiqh muamalah kontemporer pada bank wakaf mikro madura',
  'pengantar sistem informasi berbasis ai di kampus',
  'metodologi penelitian kuantitatif, kualitatif, dan r&d',
  'kecerdasan buatan dan penerapannya dalam automasi perpustakaan digital',
  'waqf-based agri-financing for resilient local maize farming systems',
  'business performance analysis of universitas trunojoyo madura salt pond production',
  'peran maqasid syariah dalam mewujudkan keuangan berkelanjutan di era digital'
]);

const CRAWLED_SOURCE_PATTERN = /json crawling|csv crawling|web crawling|contoh crawling|openalex|crossref|semantic\s*scholar|doaj|garuda/i;

/**
 * Mengidentifikasi entri hasil crawling lama, dummy UTM bawaan, atau rekaman uji pada cache lokal.
 * Tidak menyentuh data asli UIM (uim-*) maupun koleksi manual milik UIM.
 */
export function isDummyOrTestCollectionRecord(item) {
  if (!item || typeof item !== 'object') return false;
  const meta = item.metadata && typeof item.metadata === 'object' ? item.metadata : {};
  const idStr = String(item.id || meta.id || '').trim().toLowerCase();
  const titleStr = String(item.judul || item.title || meta.judul || meta.title || '').trim().toLowerCase();
  const sourceStr = String(
    item.sumber ||
    item.source_name ||
    item.source ||
    meta.sumber ||
    meta.source_name ||
    meta.source ||
    ''
  ).trim();
  const isUimOwned = idStr.startsWith('uim-') || item.is_uim_owned === true || meta.is_uim_owned === true;

  if (idStr.startsWith('utm-') || idStr.startsWith('crawled-')) return true;
  if (idStr === 'col-1795959838001-0-hybu') return true;
  if (titleStr === 'jurnal uji staging routing' || titleStr === 'koleksi ambigu tanpa metadata') return true;
  if (TEST_STAGING_TITLES.has(titleStr)) return true;

  if (!isUimOwned) {
    if (String(item.sumber || '').trim().toLowerCase() === 'crawling') return true;
    if (sourceStr && CRAWLED_SOURCE_PATTERN.test(sourceStr)) return true;
    if (
      (item.is_uim_owned === false && item.ownership_status === 'external_reference') ||
      (meta.is_uim_owned === false && meta.ownership_status === 'external_reference')
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Pembersihan satu kali cache lokal lama (books/journals/staging) yang masih menyimpan
 * data dummy UTM atau entri uji dari sesi sebelum reset Firestore.
 * Tidak menghapus data pengguna, transaksi sirkulasi, anggota, rating, maupun seed UIM.
 */
export function runOneTimeLegacyCacheCleanup() {
  try {
    if (typeof localStorage === 'undefined') return { ran: false, removedCount: 0 };
    if (localStorage.getItem(LEGACY_CACHE_CLEANUP_FLAG) === 'done') {
      return { ran: false, removedCount: 0 };
    }

    let removedCount = 0;
    const cacheKeys = [
      'uim_digilib_books_cache_v1',
      'uim_digilib_books_cache_v5',
      'uim_digilib_journals_cache_v1',
      'uim_digilib_staging_cache_v1'
    ];

    cacheKeys.forEach((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return;
        const filtered = parsed.filter((entry) => {
          const dummy = isDummyOrTestCollectionRecord(entry);
          if (dummy) removedCount += 1;
          return !dummy;
        });
        if (key === 'uim_digilib_books_cache_v1' && filtered.length === 0) {
          localStorage.removeItem(key);
        } else if (filtered.length !== parsed.length) {
          localStorage.setItem(key, JSON.stringify(filtered));
        }
      } catch (e) {
        // Biarkan jika format bukan JSON array valid agar tidak merusak data lain
      }
    });

    localStorage.setItem(LEGACY_CACHE_CLEANUP_FLAG, 'done');
    return { ran: true, removedCount };
  } catch (e) {
    return { ran: false, removedCount: 0 };
  }
}

/**
 * Memastikan snapshot kosong dari Firestore benar-benar berasal dari server online
 * dan bukan hasil cache lokal saat perangkat sedang offline.
 */
export function isServerConfirmedEmptySnapshot(snapshot) {
  if (!snapshot) return false;
  const isEmpty = snapshot.empty === true || snapshot.size === 0;
  if (!isEmpty) return false;
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const isFromCache = snapshot.metadata?.fromCache === true;
  return !isOffline && !isFromCache;
}

// Pola URL / gambar placeholder stok yang tidak relevan dengan koleksi nyata
const IRRELEVANT_COVER_PATTERNS = [
  /images\.unsplash\.com\/photo-1544716278-ca5e3f4abd8c/i,
  /images\.unsplash\.com\/photo-1589829085413-56de8ae18c73/i,
  /images\.unsplash\.com\/photo-1516321318423-f06f85e504b3/i,
  /placeholder\.com/i,
  /via\.placeholder/i,
  /dummyimage\.com/i
];

// Pola institusi UIM
const UIM_INSTITUTION_REGEX =
  /universitas islam madura|uim pamekasan|\buim\b.*madura|upt perpustakaan uim|uim press|uim\.ac\.id|digilib\.uim/i;

const OTHER_UNIV_REGEX =
  /universitas trunojoyo|trunojoyo|universitas negeri|universitas airlangga|institut teknologi|politeknik|universitas sebelas|universitas hasanuddin|uin |iain |iai /i;

// Pola DOI seri prosiding konferensi terindeks
const CONFERENCE_DOI_PATTERNS = [
  /^10\.1051\/(bioconf|e3sconf|matecconf|itmconf|shsconf|epjconf|webconf)\b/i,
  /^10\.1088\/(1742-6596|1755-1315|1757-899x)\b/i,
  /^10\.1063\/(5\.|1\.)/i, // AIP Conference Proceedings
  /^10\.2991\//i, // Atlantis Press Proceedings
  /^10\.4108\/eai\./i, // EAI Conference Proceedings
  /^10\.4028\/p-/i, // Trans Tech / Scientific.Net Proceedings
  /^10\.1109\/(icvee|3ict|ic|is|icacs|icimtech|icodse|icitisee|iccosite|eecsi|icramet|isitia)/i
];

// Pola URL prosiding / konferensi
const CONFERENCE_URL_OR_VENUE_REGEX =
  /(^|\/\/|\.)conference\.|prosiding|proceeding|proceedings|seminar nasional|seminar internasional|symposium|conference series|bioconf|e3s web of conferences|iop conf|aip conf|\bicvee\b|\b3ict\b|\bsemapsi\b|\bconf\./i;

// Pola DOI/URL buku atau book-chapter
const BOOK_DOI_REGEX = /^10\.4018\/97[89]-/i;

// Pola OJS / jurnal online
const JOURNAL_URL_REGEX =
  /(\/article\/view\/|\/article\/download\/|\/index\.php\/|^https?:\/\/(ojs|ejournal|journal|jurnal|journals)\.)/i;

// Pola repository skripsi / tugas akhir
const REPO_URL_OR_VENUE_REGEX =
  /(^https?:\/\/(repository|eprints|etheses|digilib|dspace)\.|repositori tugas akhir|repositori skripsi|repository skripsi)/i;

// Pola tautan PDF langsung
const DIRECT_PDF_URL_REGEX =
  /(\.pdf(\?|#|$)|\/article\/download\/|\/bitstream\/|firebasestorage\.googleapis\.com|drive\.google\.com\/uc\?export=download|\/download(\?|\/|$))/i;

const DOI_LANDING_REGEX = /^https?:\/\/(dx\.)?doi\.org\//i;

/**
 * Normalisasi aman untuk nilai teks dari array, objek, angka, atau string.
 */
export function normalizeText(val, fallback = '') {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') return val.trim() || fallback;
  if (Array.isArray(val)) {
    const list = val
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (typeof item === 'object' && item !== null) {
          return (
            item.display_name ||
            item.nama ||
            item.name ||
            item.creator ||
            item.penulis ||
            item.title ||
            Object.values(item).find((v) => typeof v === 'string') ||
            ''
          );
        }
        return String(item || '').trim();
      })
      .filter(Boolean);
    return list.join(', ').trim() || fallback;
  }
  if (typeof val === 'object') {
    return (
      val.display_name ||
      val.nama ||
      val.name ||
      val.judul ||
      val.title ||
      val.value ||
      val.text ||
      ''
    ).toString().trim() || fallback;
  }
  return String(val).trim() || fallback;
}

/**
 * Rekonstruksi abstract dari OpenAlex abstract_inverted_index jika tersedia.
 */
export function reconstructOpenAlexAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object' || Array.isArray(invertedIndex)) {
    return '';
  }
  const words = [];
  for (const [token, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && pos >= 0) {
        words[pos] = token;
      }
    }
  }
  return words.filter(Boolean).join(' ').trim();
}

/**
 * Membersihkan ID dokumen agar selalu valid untuk Cloud Firestore, IndexedDB, dan SQLite
 * (tidak mengandung '/', '//', spasi, atau segmen path ilegal seperti URL OpenAlex).
 */
export function sanitizeCollectionId(rawId, fallbackPrefix = 'col', index = 0) {
  const s = String(rawId || '').trim();
  if (!s) {
    return `${fallbackPrefix}-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`;
  }
  const openAlexMatch = s.match(/openalex\.org\/([A-Za-z0-9_-]+)/i);
  if (openAlexMatch) {
    return `openalex-${openAlexMatch[1]}`;
  }
  const cleaned = s
    .replace(/^https?:\/\//i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return `${fallbackPrefix}-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`;
  }
  return cleaned;
}

const HEAVY_RAW_FIELDS = new Set([
  'abstract_inverted_index',
  'referenced_works',
  'referenced_works_count',
  'related_works',
  'concepts',
  'mesh',
  'sustainable_development_goals',
  'counts_by_year',
  'grants',
  'apc_list',
  'apc_paid',
  'authorships',
  'reference',
  'assertion',
  'funder',
  'license',
  'indexed_in',
  'open_access',
  'primary_location',
  'best_oa_location',
  'locations',
  'host_venue',
  'biblio',
  'issued',
  'deposited',
  'created',
  'indexed',
  'published',
  'published-print',
  'published-online',
  'update-policy',
  'content-domain',
  'short-container-title',
  'raw_json',
  'topics',
  'fwci',
  'citation_normalized_percentile',
  'cited_by_percentile_year',
  'corresponding_author_ids',
  'corresponding_institution_ids',
  '__normalized',
  '__isEnrichment',
  '__legacyDocId',
  '__legacyAction'
]);

/**
 * Mengembalikan salinan ringan dari raw metadata hasil crawling agar aman untuk
 * LocalStorage, IndexedDB, SQLite, dan batas 1MB dokumen Cloud Firestore.
 */
export function compactRawJsonSnapshot(rawEntry) {
  if (!rawEntry || typeof rawEntry !== 'object') return rawEntry;
  const compact = {};
  for (const [k, v] of Object.entries(rawEntry)) {
    if (!k || k.startsWith('__') || v === undefined) continue;
    if (
      k === 'abstract_inverted_index' ||
      k === 'referenced_works' ||
      k === 'related_works' ||
      k === 'reference'
    ) {
      continue;
    }
    if (Array.isArray(v) && v.length > 25) {
      compact[k] = v.slice(0, 25);
    } else {
      compact[k] = v;
    }
  }
  return sanitizeForFirestore(compact);
}

/**
 * Membersihkan nilai undefined, angka non-finite, key ilegal, dan nested array
 * secara rekursif agar 100% aman ditulis ke Cloud Firestore.
 */
export function sanitizeForFirestore(val) {
  if (val === undefined) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (val === null || typeof val !== 'object') return val;
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) {
    return val
      .filter((v) => v !== undefined)
      .map((v) => {
        if (Array.isArray(v)) {
          return { items: sanitizeForFirestore(v) };
        }
        return sanitizeForFirestore(v);
      });
  }
  const clean = {};
  for (const [k, v] of Object.entries(val)) {
    if (!k || k.startsWith('__') || v === undefined) continue;
    clean[k] = sanitizeForFirestore(v);
  }
  return clean;
}

/**
 * Parser JSON fleksibel untuk array/objek standar maupun NDJSON (JSON Lines).
 */
export function parseFlexibleJsonInput(rawText) {
  if (typeof rawText !== 'string') return rawText;
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new Error('Berkas JSON kosong.');
  }

  try {
    return JSON.parse(cleaned);
  } catch (primaryErr) {
    // Dukungan NDJSON (setiap baris adalah objek JSON terpisah, umum dari export Python/pandas)
    const lines = cleaned
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//'));

    if (lines.length > 1 && lines.every((l) => l.startsWith('{') && l.endsWith('}'))) {
      const parsedLines = lines.map((line) => JSON.parse(line));
      return parsedLines;
    }
    throw primaryErr;
  }
}

/**
 * Ekstraksi daftar afiliasi / institusi pemilik dari berbagai format field (Flat, Indonesia, OpenAlex, Crossref).
 */
export function extractAffiliations(raw = {}) {
  if (!raw || typeof raw !== 'object') return [];
  const collected = [];
  const pushInst = (val) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(pushInst);
      return;
    }
    if (typeof val === 'object') {
      const name = val.display_name || val.name || val.nama || val.institution || val.afiliasi || '';
      if (name) pushInst(name);
      return;
    }
    String(val)
      .split(/\s*;\s*/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((s) => {
        if (!collected.includes(s)) collected.push(s);
      });
  };

  pushInst(raw.owner_institution);
  pushInst(raw.universitas);
  pushInst(raw.nama_universitas);
  pushInst(raw.institution);
  pushInst(raw.institusi);
  pushInst(raw.instansi);
  pushInst(raw.kampus);
  pushInst(raw.asal_kampus);
  pushInst(raw.affiliations);
  pushInst(raw.affiliation);
  pushInst(raw.afiliasi);
  pushInst(raw.afiliasi_institusi);
  pushInst(raw.author_affiliations);

  // Nested OpenAlex authorships (institutions maupun raw_affiliation_strings)
  if (Array.isArray(raw.authorships)) {
    raw.authorships.forEach((authorship) => {
      if (!authorship || typeof authorship !== 'object') return;
      if (Array.isArray(authorship.institutions) && authorship.institutions.length > 0) {
        authorship.institutions.forEach((inst) => pushInst(inst?.display_name || inst?.name || inst));
      } else if (Array.isArray(authorship.raw_affiliation_strings)) {
        authorship.raw_affiliation_strings.forEach((s) => pushInst(s));
      }
      if (authorship.raw_affiliation_string) {
        pushInst(authorship.raw_affiliation_string);
      }
    });
  }

  // Nested Crossref / ETL author[].affiliation
  const authorLists = [raw.author, raw.authors, raw.pengarang, raw.creators];
  for (const list of authorLists) {
    if (!Array.isArray(list)) continue;
    list.forEach((entry) => {
      if (entry && typeof entry === 'object') {
        pushInst(entry.affiliation || entry.affiliations || entry.afiliasi || entry.institution || entry.institusi);
      }
    });
  }

  return collected;
}

/**
 * Ekstraksi array/nilai teks ISSN atau ISBN secara aman dari field string, array, atau huruf kapital.
 */
function pickIdentifierCandidate(...candidates) {
  for (const cand of candidates) {
    if (!cand) continue;
    if (Array.isArray(cand)) {
      const joined = cand.map((c) => normalizeText(c, '')).filter(Boolean);
      if (joined.length > 0) return joined[0];
    } else {
      const txt = normalizeText(cand, '');
      if (txt && txt !== '-' && txt !== 'N/A') return txt;
    }
  }
  return '';
}

function extractIsbnToken(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  const match = s.match(/(?:97[89][-\s]?(?:\d[-\s]?){9}\d|(?:\d[-\s]?){9}[\dXx])/);
  return match ? match[0].trim() : '';
}

/**
 * Normalisasi daftar penulis dari format string, array string, Crossref, OpenAlex, atau ETL Indonesia.
 */
export function extractAuthors(raw = {}) {
  const candidates = [
    raw.authors,
    raw.authorships,
    raw.creators,
    raw['dc:creator'],
    raw.author,
    raw.pengarang,
    raw.nama_penulis,
    raw.creator,
    raw.contributor,
    raw.penulis
  ];

  const names = [];
  const pushName = (n) => {
    const clean = String(n || '').replace(/\s+/g, ' ').trim();
    if (clean && !names.includes(clean)) names.push(clean);
  };

  // Pecah string daftar penulis tanpa memecah gelar akademik atau format "Nama Belakang, Inisial."
  const splitAuthorString = (str) => {
    const cleaned = String(str || '').trim();
    if (!cleaned) return;
    const primaryParts = cleaned.split(/\s*[;\n|]\s*/).filter(Boolean);
    for (const part of primaryParts) {
      // Jangan pecah koma jika hanya ada gelar akademik (mis. "Prof. Dr. H. Abdurrahman, M.Ag")
      // atau format "Belakang, B." / "Belakang, B. D."
      const commaParts = part.split(/,\s*/).map((s) => s.trim()).filter(Boolean);
      if (commaParts.length <= 1) {
        pushName(part);
        continue;
      }
      const isTrailingDegree = (seg) =>
        /^(?:S\.[A-Za-z.]+|M\.[A-Za-z.]+|Dr\.?|Ph\.?D\.?|Prof\.?|Ir\.?|H\.?|Hj\.?|A\.Md\.?)$/i.test(seg);
      const isInitials = (seg) => /^(?:[A-Z]\.(?:\s*[A-Z]\.)*|[A-Z]{1,3})$/.test(seg);

      if (commaParts.length === 2 && (isInitials(commaParts[1]) || isTrailingDegree(commaParts[1]))) {
        pushName(part);
        continue;
      }

      // Gabungkan kembali fragmen gelar ke nama sebelumnya bila perlu
      let buffer = '';
      commaParts.forEach((seg, i) => {
        if (i === 0) {
          buffer = seg;
        } else if (isTrailingDegree(seg) || isInitials(seg)) {
          buffer = `${buffer}, ${seg}`;
        } else {
          if (buffer) pushName(buffer);
          buffer = seg;
        }
      });
      if (buffer) pushName(buffer);
    }
  };

  for (const cand of candidates) {
    if (!cand) continue;
    if (Array.isArray(cand)) {
      for (const entry of cand) {
        if (typeof entry === 'string') {
          splitAuthorString(entry);
        } else if (entry && typeof entry === 'object') {
          if (entry.author?.display_name) {
            pushName(entry.author.display_name);
          } else if (entry.given || entry.family) {
            pushName([entry.given, entry.family].filter(Boolean).join(' '));
          } else {
            const nameVal =
              entry.display_name ||
              entry.full_name ||
              entry.author_name ||
              entry.nama_lengkap ||
              entry.nama ||
              entry.name ||
              entry.creator ||
              entry.penulis;
            if (nameVal) pushName(nameVal);
          }
        }
      }
      if (names.length > 0) break;
    } else if (typeof cand === 'string' && cand.trim()) {
      splitAuthorString(cand);
      if (names.length > 0) break;
    } else if (typeof cand === 'object' && cand !== null) {
      const nameVal = cand.display_name || cand.full_name || cand.nama || cand.name || (cand.given || cand.family ? [cand.given, cand.family].filter(Boolean).join(' ') : '');
      if (nameVal) {
        pushName(nameVal);
        break;
      }
    }
  }

  const penulisUtama = normalizeText(raw.penulis_utama, '') || names[0] || '';
  const rekanPenulis =
    normalizeText(raw.rekan_penulis, '') ||
    (names.length > 1 ? names.slice(1).join('; ') : '');
  const penulis = names.length > 0 ? names.join('; ') : penulisUtama || 'Anonim';

  return {
    authors: names.length > 0 ? names : penulisUtama ? [penulisUtama] : [],
    penulis,
    penulis_utama: penulisUtama || 'Anonim',
    rekan_penulis: rekanPenulis
  };
}

/**
 * Ekstrak tahun publikasi dari berbagai format metadata.
 */
export function extractYear(raw = {}) {
  const issuedParts = raw?.issued?.['date-parts']?.[0] || raw?.published?.['date-parts']?.[0];
  const candidates = [
    raw.tahun_terbit,
    raw.tahun_publikasi,
    raw.tahun,
    raw.year,
    raw.publication_year,
    raw.publish_year,
    Array.isArray(issuedParts) ? issuedParts[0] : null,
    raw.publishedDate,
    raw.publication_date,
    raw.tanggal_terbit,
    raw.tahun_lulus,
    raw.date
  ];

  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;
    if (typeof val === 'number' && val >= 1800 && val <= 2100) return val;
    const match = String(val).match(/\b(19\d{2}|20\d{2})\b/);
    if (match) return Number(match[1]);
  }
  return null;
}

/**
 * Bersihkan DOI menjadi string DOI murni (tanpa prefix https://doi.org/).
 */
export function cleanDoi(rawDoi) {
  const s = normalizeText(rawDoi, '');
  if (!s) return '';
  return s
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

/**
 * Bersihkan & validasi format ISBN/ISSN.
 */
export function cleanIsbn(rawIsbn) {
  const s = normalizeText(rawIsbn, '');
  if (!s || s === '-' || s === 'N/A') return '';
  return s.trim();
}

export function isValidIsbnFormat(val) {
  const clean = String(val || '').replace(/[^0-9Xx]/g, '');
  if (clean.length === 10 || clean.length === 13) return true;
  // Mendukung ISBN yang mengandung suffix chapter/catatan (mis. "979-8-3373-4987-9.8")
  const token = extractIsbnToken(val).replace(/[^0-9Xx]/g, '');
  return token.length === 10 || token.length === 13;
}

export function isValidIssnFormat(val) {
  return /^\d{4}-\d{3}[\dXx]$/i.test(String(val || '').trim());
}

/**
 * Validasi apakah URL cover benar-benar gambar relevan (bukan placeholder/stok tak terkait).
 */
export function isRelevantCoverUrl(url, { allowEmpty = false } = {}) {
  const clean = normalizeText(url, '');
  if (!clean) return allowEmpty;
  if (IRRELEVANT_COVER_PATTERNS.some((re) => re.test(clean))) return false;
  if (clean.startsWith('data:image/')) return true;
  if (clean.startsWith('/') && /\.(jpg|jpeg|png|webp|gif|svg)(\?.*)?$/i.test(clean)) return true;
  if (/^https?:\/\//i.test(clean)) {
    // Pastikan bukan halaman HTML artikel/DOI yang salah masuk sebagai cover_url
    if (DOI_LANDING_REGEX.test(clean) || /\/article\/view\//i.test(clean)) return false;
    return true;
  }
  return false;
}

export function sanitizeCoverUrl(url) {
  const clean = normalizeText(url, '');
  return isRelevantCoverUrl(clean) ? clean : '';
}

/**
 * Klasifikasi koleksi otomatis berbasis METADATA & SUMBER DOKUMEN (bukan hanya kata kunci judul).
 * Membedakan: 'buku' | 'jurnal' | 'artikel' | 'skripsi' | 'perlu_verifikasi'
 */
export function classifyCollectionMetadata(raw = {}) {
  if (!raw || typeof raw !== 'object') {
    return {
      jenis_karya: COLLECTION_TYPES.PERLU_VERIFIKASI,
      document_type: COLLECTION_TYPES.PERLU_VERIFIKASI,
      classification_status: 'needs_verification',
      classification_confidence: 0,
      classification_reason: 'Data metadata kosong atau tidak valid',
      signals: []
    };
  }

  const signals = [];
  const scores = {
    buku: 0,
    jurnal: 0,
    artikel: 0,
    skripsi: 0
  };

  const explicitJenis = normalizeText(raw.jenis_karya, '').toLowerCase();
  const explicitDocType = normalizeText(
    raw.document_type ||
      raw.type_crossref ||
      raw.publication_type ||
      raw.doc_type ||
      raw.work_type ||
      raw.source_type ||
      raw.collection_type ||
      raw.biblio_type ||
      raw.resource_type ||
      raw.type ||
      raw.jenis ||
      raw.tipe ||
      raw.genre,
    ''
  ).toLowerCase();
  const explicitSource = normalizeText(
    raw.source_name || raw.source || raw.sumber_data || raw.sumber || raw.sumber_integrasi || raw.provider || raw.crawler_source,
    ''
  );
  const doi = cleanDoi(raw.doi || raw.DOI || raw.tautan_doi || raw.doi_url || raw.doi_link || raw?.ids?.doi);
  const isbnRaw = pickIdentifierCandidate(raw.isbn, raw.ISBN, raw.isbn_13, raw.isbn13, raw.isbn_10, raw.isbn10, raw.isbn_issn, raw?.ids?.isbn, raw.identifier);
  const issnRaw = pickIdentifierCandidate(
    raw.issn,
    raw.ISSN,
    raw.e_issn,
    raw.eissn,
    raw.p_issn,
    raw.pissn,
    raw?.primary_location?.source?.issn_l,
    raw?.primary_location?.source?.issn,
    raw?.host_venue?.issn_l,
    raw?.host_venue?.issn,
    raw?.ids?.issn
  );
  const url = normalizeText(
    raw.source_url ||
      raw.url ||
      raw.URL ||
      raw.link ||
      raw.tautan ||
      raw.landing_page_url ||
      raw.article_url ||
      raw?.primary_location?.landing_page_url ||
      raw?.best_oa_location?.landing_page_url,
    ''
  );
  const fileUrl = normalizeText(
    raw.file_url ||
      raw.pdf_url ||
      raw.pdf_link ||
      raw.link_pdf ||
      raw.fulltext_url ||
      raw?.primary_location?.pdf_url ||
      raw?.best_oa_location?.url_for_pdf,
    ''
  );
  const venue = normalizeText(
    raw.nama_prosiding ||
      raw.conference_name ||
      raw.nama_konferensi ||
      raw.forum_seminar ||
      raw.nama_jurnal ||
      raw.journal_name ||
      raw.journal ||
      raw.venue ||
      raw.venue_name ||
      raw.nama_publikasi ||
      raw.publication_name ||
      raw.sumber_publikasi ||
      raw.source_title ||
      raw.host_venue_name ||
      raw['container-title'] ||
      raw.container_title ||
      raw?.host_venue?.display_name ||
      raw?.primary_location?.source?.display_name,
    ''
  );
  const venueSourceType = normalizeText(raw?.primary_location?.source?.type || raw?.host_venue?.type, '').toLowerCase();
  const publisher = normalizeText(
    raw.penerbit || raw.publisher || raw.publisher_name || raw.nama_penerbit || raw.host_organization || raw?.primary_location?.source?.host_organization_name || raw?.host_venue?.publisher,
    ''
  );
  const combinedUrls = `${url} ${fileUrl}`.trim();

  // Jika sebelumnya sudah ditandai manual sebagai perlu verifikasi tanpa koreksi baru
  if (
    (explicitJenis === 'perlu_verifikasi' || explicitDocType === 'perlu_verifikasi') &&
    raw.classification_locked !== false &&
    raw.manual_override !== true
  ) {
    // Tetap cek apakah sekarang sudah ada metadata kuat dari kurasi
    if (!isbnRaw && !issnRaw && !doi && !venue && !raw.dosen_pembimbing1 && !raw.lokasi_rak) {
      return {
        jenis_karya: COLLECTION_TYPES.PERLU_VERIFIKASI,
        document_type: COLLECTION_TYPES.PERLU_VERIFIKASI,
        classification_status: 'needs_verification',
        classification_confidence: 0.2,
        classification_reason: 'Ditandai perlu verifikasi karena metadata bibliografi belum memadai',
        signals: ['explicit_needs_verification']
      };
    }
  }

  // 1. Sinyal kuat prosiding / konferensi dari DOI, URL, dan field prosiding
  const hasConferenceDoi = Boolean(doi && CONFERENCE_DOI_PATTERNS.some((re) => re.test(doi)));
  const hasConferenceUrl = CONFERENCE_URL_OR_VENUE_REGEX.test(combinedUrls);
  const isSyntheticUtmVenue = /^(jurnal publikasi ilmiah terakreditasi utm|prosiding seminar ilmiah nasional utm|penerbit igi global)$/i.test(venue);

  if (raw.nama_prosiding || raw.conference_name || raw.nama_konferensi || raw.forum_seminar || raw.event || venueSourceType === 'conference') {
    scores.artikel += 6;
    signals.push('proceeding_venue_fields');
  }
  if (hasConferenceDoi) {
    scores.artikel += 8;
    signals.push(`conference_doi:${doi}`);
  }
  if (hasConferenceUrl) {
    scores.artikel += 7;
    signals.push('conference_url');
  }
  if (CONFERENCE_URL_OR_VENUE_REGEX.test(venue) || CONFERENCE_URL_OR_VENUE_REGEX.test(publisher)) {
    scores.artikel += 4;
    signals.push('conference_venue_name');
  }

  // 2. Sinyal kuat Repository Skripsi / Tugas Akhir (metadata akademik khusus)
  if (raw.dosen_pembimbing1 || raw.dosen_pembimbing2 || raw.dosen_penguji || raw.tahun_lulus || raw.jenjang) {
    scores.skripsi += 7;
    signals.push('thesis_advisor_degree_metadata');
  }
  if (REPO_URL_OR_VENUE_REGEX.test(`${combinedUrls} ${venue} ${explicitSource}`)) {
    scores.skripsi += 5;
    signals.push('repository_source_or_url');
  }

  // 3. Sinyal kuat Buku Teks / Monograf
  if (isValidIsbnFormat(isbnRaw) && !isValidIssnFormat(isbnRaw)) {
    scores.buku += 6;
    signals.push(`valid_isbn:${isbnRaw}`);
  }
  if (doi && BOOK_DOI_REGEX.test(doi)) {
    scores.buku += 5;
    signals.push(`book_doi:${doi}`);
  }
  if (/slims/i.test(explicitSource) || raw.biblio_id || raw.call_number || (raw.lokasi_rak && !/digital|referensi eksternal/i.test(raw.lokasi_rak))) {
    scores.buku += 4;
    signals.push('slims_or_physical_shelf_metadata');
  }
  if (raw.edisi || raw.kota_terbit || raw.jumlah_halaman) {
    scores.buku += 2;
    signals.push('book_edition_pages_metadata');
  }

  // 4. Sinyal kuat Jurnal Ilmiah
  if (issnRaw || isValidIssnFormat(isbnRaw)) {
    scores.jurnal += 6;
    signals.push(`issn:${issnRaw || isbnRaw}`);
  }
  if (venueSourceType === 'journal') {
    scores.jurnal += 4;
    signals.push('openalex_source_type:journal');
  }
  if (JOURNAL_URL_REGEX.test(combinedUrls) && !hasConferenceUrl) {
    scores.jurnal += 5;
    signals.push('journal_ojs_url');
  }
  if (
    venue &&
    !isSyntheticUtmVenue &&
    !CONFERENCE_URL_OR_VENUE_REGEX.test(venue) &&
    !REPO_URL_OR_VENUE_REGEX.test(venue) &&
    !/penerbit|press/i.test(venue)
  ) {
    scores.jurnal += 3;
    signals.push('journal_container_title');
  } else if (venue && isSyntheticUtmVenue && !hasConferenceDoi && !hasConferenceUrl && /jurnal/i.test(venue)) {
    scores.jurnal += 2;
    signals.push('venue_journal_label');
  }
  const hasBiblioPagination = Boolean(
    raw.volume ||
      raw.nomor ||
      raw.issue ||
      raw.halaman ||
      raw?.biblio?.volume ||
      raw?.biblio?.issue ||
      raw?.biblio?.first_page
  );
  if (hasBiblioPagination && !hasConferenceDoi && !hasConferenceUrl && scores.buku === 0) {
    scores.jurnal += 2;
    signals.push('volume_issue_pagination');
  }
  if (doi && !BOOK_DOI_REGEX.test(doi) && !hasConferenceDoi && !isValidIsbnFormat(isbnRaw)) {
    scores.jurnal += 2;
    signals.push('academic_doi');
  }

  // 5. Sinyal tipe eksplisit dari standar Crossref / OpenAlex / ETL Indonesia / Input Manual
  const mapExplicit = (val) => {
    if (!val) return null;
    if (/(\bbuku\b|\bbook\b|monograph|edited-book|reference-book|book-chapter|e-?book)/i.test(val)) return COLLECTION_TYPES.BUKU;
    if (/(\bskripsi\b|\btesis\b|\bdisertasi\b|\bthesis\b|\bdissertation\b|tugas[-_ ]akhir|karya tulis ilmiah)/i.test(val)) return COLLECTION_TYPES.SKRIPSI;
    if (/(artikel jurnal|journal[-_ ]article|research[-_ ]article|review[-_ ]article|\bjurnal\b|\bjournal\b|^article$)/i.test(val)) return COLLECTION_TYPES.JURNAL;
    if (/(\bprosiding\b|\bproceeding\b|proceedings-article|proceedings|conference|seminar|symposium|artikel ilmiah|artikel prosiding|\bartikel\b|makalah)/i.test(val)) return COLLECTION_TYPES.ARTIKEL;
    return null;
  };

  const mappedJenis = mapExplicit(explicitJenis);
  const mappedDoc = mapExplicit(explicitDocType);
  const authoritativeExplicit = mappedJenis || mappedDoc;

  // Opsi A: apabila document_type / jenis_karya eksplisit tersedia dan valid,
  // jadikan acuan utama klasifikasi (jangan ubah menjadi kategori lain berdasar pola DOI).
  if (authoritativeExplicit) {
    const canonicalDocType =
      authoritativeExplicit === COLLECTION_TYPES.ARTIKEL
        ? 'prosiding'
        : authoritativeExplicit;
    const matchedLabel = explicitJenis || explicitDocType;
    return {
      jenis_karya: authoritativeExplicit,
      document_type: canonicalDocType,
      classification_status: raw.manual_override === true ? 'verified' : 'classified',
      classification_confidence: 1,
      classification_reason:
        raw.manual_override === true
          ? `Penetapan manual terverifikasi (${authoritativeExplicit})`
          : `Diklasifikasikan sesuai document_type eksplisit (${matchedLabel})`,
      signals: [
        ...signals,
        `${raw.manual_override === true ? 'manual_override' : 'explicit_document_type'}:${matchedLabel}`
      ]
    };
  }

  // 6. Evaluasi skor tertinggi vs ambiguitas / ketidakpastian
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [topType, topScore] = ranked[0];
  const [secondType, secondScore] = ranked[1];

  // Jika sinyal terlalu lemah (misal hanya nama penerbit atau judul tanpa metadata pembeda)
  if (topScore < 3) {
    return {
      jenis_karya: COLLECTION_TYPES.PERLU_VERIFIKASI,
      document_type: COLLECTION_TYPES.PERLU_VERIFIKASI,
      classification_status: 'needs_verification',
      classification_confidence: Number((topScore / 10).toFixed(2)),
      classification_reason: 'Metadata pembeda (ISBN/ISSN/DOI/wadah terbitan/pembimbing) tidak mencukupi',
      signals
    };
  }

  // Jika terdapat konflik kuat antara dua kategori berbeda (misal skor seri atau selisih 1 tanpa sinyal override kuat)
  if (
    secondScore >= 4 &&
    topScore - secondScore <= 1 &&
    !(topType === 'artikel' && (signals.includes('conference_url') || signals.some((s) => s.startsWith('conference_doi:'))))
  ) {
    return {
      jenis_karya: COLLECTION_TYPES.PERLU_VERIFIKASI,
      document_type: COLLECTION_TYPES.PERLU_VERIFIKASI,
      classification_status: 'needs_verification',
      classification_confidence: 0.45,
      classification_reason: `Sinyal metadata bertentangan antara ${topType} (${topScore}) dan ${secondType} (${secondScore})`,
      signals
    };
  }

  // Pertahankan document_type 'prosiding' untuk artikel prosiding agar kompatibel dengan data lama
  const canonicalDocType =
    topType === COLLECTION_TYPES.ARTIKEL
      ? 'prosiding'
      : topType;

  const confidence = Math.min(1, Number((topScore / 8).toFixed(2)));
  return {
    jenis_karya: topType,
    document_type: canonicalDocType,
    classification_status: confidence >= 0.5 ? 'classified' : 'needs_verification',
    classification_confidence: confidence,
    classification_reason: `Diklasifikasikan sebagai ${COLLECTION_TYPE_LABELS[topType]} berdasarkan sinyal: ${signals.join(', ')}`,
    signals
  };
}

/**
 * Menentukan kepemilikan institusi, status UIM vs referensi luar, dan ketersediaan fisik.
 */
export function resolveOwnershipAndAvailability(raw = {}, activeLoans = []) {
  const sourceName = normalizeText(
    raw.source_name || raw.source || raw.sumber_data || raw.sumber_integrasi || raw.sumber || raw.provider || raw.crawler_source,
    'Katalog Perpustakaan'
  );

  const affiliationsList = extractAffiliations(raw);

  const rawUniv = normalizeText(
    raw.owner_institution || raw.universitas || raw.nama_universitas || raw.institution || raw.institusi || affiliationsList[0],
    ''
  );

  // Deteksi apakah benar-benar milik / inventaris UIM
  let isUimOwned;
  if (typeof raw.is_uim_owned === 'boolean') {
    isUimOwned = raw.is_uim_owned;
  } else if (raw.ownership_status === OWNERSHIP_STATUS.EXTERNAL_REFERENCE) {
    isUimOwned = false;
  } else if (
    raw.ownership_status === OWNERSHIP_STATUS.UIM_INVENTORY ||
    raw.ownership_status === OWNERSHIP_STATUS.UIM_REPOSITORY
  ) {
    isUimOwned = true;
  } else {
    const idStr = String(raw.id || '').toLowerCase();
    const isCrawledUtm = idStr.startsWith('utm-') || idStr.startsWith('crawled-');
    const isExplicitExternalIndexer = /^(openalex|crossref|doaj|scopus|garuda|sinta|semantic scholar)$/i.test(sourceName);
    const hasUimPrimaryUniv = UIM_INSTITUTION_REGEX.test(rawUniv) && !OTHER_UNIV_REGEX.test(rawUniv);
    const hasLocalInventorySignals = Boolean(
      raw.status_verifikasi === 'tervalidasi_pustakawan' ||
      raw.sumber_input === 'ocr_upload_fusion' ||
      raw.kode_eksemplar ||
      raw.kode_inventaris ||
      (raw.sumber_perolehan && Number(raw.jumlah_eksemplar ?? raw.salin) > 0)
    );
    const isSlimsOrLocalUim =
      idStr.startsWith('uim-') ||
      /slims.*uim|repositori uim|uim press|perpustakaan uim/i.test(`${sourceName} ${raw.penerbit || ''} ${raw.lokasi_rak || ''}`);

    if (isCrawledUtm) {
      isUimOwned = false;
    } else if (isSlimsOrLocalUim || hasUimPrimaryUniv) {
      isUimOwned = true;
    } else if (isExplicitExternalIndexer || (rawUniv && OTHER_UNIV_REGEX.test(rawUniv))) {
      isUimOwned = false;
    } else if (hasLocalInventorySignals) {
      isUimOwned = true;
    } else if (/input manual|karya sivitas|admin/i.test(sourceName) && !rawUniv) {
      isUimOwned = true;
    } else {
      // Aman: jika tidak ada bukti kepemilikan UIM, jangan langsung klaim sebagai inventaris UIM
      isUimOwned = !rawUniv ? false : UIM_INSTITUTION_REGEX.test(rawUniv);
    }
  }

  const ownerInstitution =
    rawUniv ||
    (isUimOwned ? 'Universitas Islam Madura' : 'Institusi Mitra / Eksternal');

  const jenis = raw.jenis_karya || classifyCollectionMetadata(raw).jenis_karya;

  let ownershipStatus = raw.ownership_status;
  if (!ownershipStatus) {
    if (!isUimOwned) {
      ownershipStatus = OWNERSHIP_STATUS.EXTERNAL_REFERENCE;
    } else if (jenis === COLLECTION_TYPES.BUKU) {
      ownershipStatus = OWNERSHIP_STATUS.UIM_INVENTORY;
    } else {
      ownershipStatus = OWNERSHIP_STATUS.UIM_REPOSITORY;
    }
  }

  const rawCopies = Number(raw.total_eksemplar ?? raw.jumlah_eksemplar ?? raw.salin);
  const hasPhysicalHint =
    isUimOwned &&
    jenis === COLLECTION_TYPES.BUKU &&
    (raw.is_physical !== false && raw.media_type !== 'digital_only');

  const totalEksemplar = isUimOwned
    ? (Number.isFinite(rawCopies) && rawCopies >= 0 ? rawCopies : (hasPhysicalHint ? 1 : 0))
    : 0;

  const activeBorrowedCount = Array.isArray(activeLoans)
    ? activeLoans.filter(
        (l) =>
          String(l.bookId) === String(raw.id) &&
          (l.status === 'dipinjam' || l.status === 'terlambat')
      ).length
    : Number(raw.dipinjam) || 0;

  const availableCopies = isUimOwned ? Math.max(0, totalEksemplar - activeBorrowedCount) : 0;
  const isPhysical = Boolean(isUimOwned && jenis === COLLECTION_TYPES.BUKU && totalEksemplar > 0 && raw.media_type !== 'digital_only');

  return {
    source_name: sourceName,
    owner_institution: ownerInstitution,
    universitas: ownerInstitution,
    affiliations: affiliationsList.length > 0 ? affiliationsList : [ownerInstitution],
    is_uim_owned: isUimOwned,
    ownership_status: ownershipStatus,
    is_physical: isPhysical,
    total_eksemplar: totalEksemplar,
    salin: totalEksemplar,
    dipinjam: activeBorrowedCount,
    available_copies: availableCopies
  };
}

/**
 * Memisahkan tautan DOI, URL sumber asli, akses online, dan file PDF yang diizinkan diunduh.
 */
export function resolveLinksAndAccess(raw = {}, ownership = {}, classification = {}) {
  const doi = cleanDoi(raw.doi || raw.DOI || raw.tautan_doi || raw.doi_url || raw.doi_link || raw?.ids?.doi);
  const doiUrl = doi ? `https://doi.org/${doi}` : '';

  const rawSourceUrl = normalizeText(
    raw.source_url ||
      raw.url ||
      raw.URL ||
      raw.link ||
      raw.tautan ||
      raw.landing_page_url ||
      raw.article_url ||
      raw.page_url ||
      raw?.primary_location?.landing_page_url ||
      raw?.best_oa_location?.landing_page_url,
    ''
  );
  const rawFileUrl = normalizeText(raw.file_url, '');
  const crossrefPdfLink = Array.isArray(raw.link)
    ? raw.link.find((l) => l && /pdf/i.test(String(l['content-type'] || '')) && l.URL)?.URL
    : '';
  const rawExplicitPdf = normalizeText(
    raw.pdf_url ||
      raw.pdf_link ||
      raw.link_pdf ||
      raw.fulltext_url ||
      raw?.primary_location?.pdf_url ||
      raw?.best_oa_location?.url_for_pdf ||
      crossrefPdfLink,
    ''
  );
  const oaUrl = normalizeText(raw?.open_access?.oa_url || raw?.best_oa_location?.url, '');

  // URL sumber asli (bisa halaman OJS, halaman penerbit, atau fallback DOI URL)
  const sourceUrl =
    rawSourceUrl ||
    (!DIRECT_PDF_URL_REGEX.test(rawFileUrl) ? rawFileUrl : '') ||
    doiUrl;

  // Tentukan URL PDF aktual (hanya jika memang file PDF / link unduhan resmi, bukan halaman DOI)
  let pdfUrl = '';
  if (rawExplicitPdf && !DOI_LANDING_REGEX.test(rawExplicitPdf)) {
    pdfUrl = rawExplicitPdf;
  } else if (rawFileUrl && DIRECT_PDF_URL_REGEX.test(rawFileUrl)) {
    pdfUrl = rawFileUrl;
  } else if (oaUrl && DIRECT_PDF_URL_REGEX.test(oaUrl)) {
    pdfUrl = oaUrl;
  }

  // Tentukan akses online (bisa dibaca online)
  const isOpenAccessFlag =
    raw.is_open_access === true ||
    raw?.open_access?.is_oa === true ||
    raw?.primary_location?.is_oa === true ||
    Boolean(oaUrl) ||
    Boolean(pdfUrl);

  const onlineAccessUrl =
    normalizeText(raw.online_access_url, '') ||
    (isOpenAccessFlag ? (oaUrl || pdfUrl || sourceUrl) : '') ||
    (!ownership.is_uim_owned && sourceUrl && !DOI_LANDING_REGEX.test(sourceUrl) ? sourceUrl : '');

  // Tentukan kebijakan akses & izin download
  let accessLevel = raw.access_level || raw.akses;
  if (!accessLevel) {
    if (!ownership.is_uim_owned) {
      accessLevel = isOpenAccessFlag ? ACCESS_LEVELS.PUBLIC : ACCESS_LEVELS.EXTERNAL_REDIRECT;
    } else if (classification.jenis_karya === COLLECTION_TYPES.SKRIPSI) {
      accessLevel = ACCESS_LEVELS.MEMBER_ONLY;
    } else if (pdfUrl || onlineAccessUrl) {
      accessLevel = ACCESS_LEVELS.MEMBER_ONLY;
    } else {
      accessLevel = ACCESS_LEVELS.VIEW_ONLY;
    }
  }

  const downloadAllowed =
    typeof raw.download_allowed === 'boolean'
      ? raw.download_allowed && Boolean(pdfUrl)
      : Boolean(pdfUrl) && accessLevel !== ACCESS_LEVELS.VIEW_ONLY;

  const canReadOnline =
    typeof raw.can_read_online === 'boolean'
      ? raw.can_read_online && Boolean(onlineAccessUrl)
      : Boolean(onlineAccessUrl);

  return {
    doi,
    doi_url: doiUrl,
    source_url: sourceUrl,
    url: sourceUrl,
    online_access_url: onlineAccessUrl,
    can_read_online: canReadOnline,
    pdf_url: pdfUrl,
    file_url: pdfUrl || sourceUrl,
    is_open_access: isOpenAccessFlag,
    access_level: accessLevel,
    download_allowed: downloadAllowed
  };
}

/**
 * Menentukan tombol aksi yang sah ditampilkan dan diizinkan untuk suatu koleksi.
 */
export function getCollectionActionCapabilities(item, { currentUser = null, activeLoans = [], systemConfig = {} } = {}) {
  const normalized = item?.__normalized ? item : normalizeCollectionRecord(item, { activeLoans });

  const isMemberLoggedIn = Boolean(currentUser);
  const isVerifiedMember = Boolean(
    currentUser &&
      (currentUser.role === 'admin' ||
        currentUser.status_verifikasi === 'verified' ||
        currentUser.status === 'verified')
  );

  // 1. Aturan Pinjam Fisik
  let canBorrow = false;
  let borrowReason = '';
  if (!normalized.is_uim_owned) {
    borrowReason = `Koleksi referensi milik ${normalized.owner_institution} (tidak dipinjamkan melalui UIM)`;
  } else if (normalized.jenis_karya !== COLLECTION_TYPES.BUKU || !normalized.is_physical) {
    borrowReason = 'Koleksi digital/non-fisik tidak menggunakan peminjaman fisik';
  } else if (normalized.available_copies <= 0) {
    borrowReason = 'Seluruh eksemplar UIM sedang dipinjam / stok kosong';
  } else {
    canBorrow = true;
  }

  // 2. Aturan Lihat Sumber Asli
  const externalSourceUrl = normalized.source_url || normalized.doi_url || '';
  const showSourceButton = Boolean(externalSourceUrl);

  // 3. Aturan Akses Online
  const showOnlineButton = Boolean(normalized.can_read_online && normalized.online_access_url);

  // 4. Aturan Download PDF
  const uimPolicyMemberOnly =
    normalized.access_level === ACCESS_LEVELS.MEMBER_ONLY ||
    (normalized.is_uim_owned && String(systemConfig?.izinUnduh || '').toLowerCase().includes('anggota'));
  const showDownloadButton = Boolean(normalized.download_allowed && normalized.pdf_url);
  const requiresLoginForDownload = showDownloadButton && uimPolicyMemberOnly && !isVerifiedMember;
  const canDownloadNow = showDownloadButton && (!uimPolicyMemberOnly || isVerifiedMember || isMemberLoggedIn && currentUser?.role === 'admin');

  return {
    canBorrow,
    borrowReason,
    showSourceButton,
    externalSourceUrl,
    showOnlineButton,
    onlineAccessUrl: normalized.online_access_url,
    showDownloadButton,
    canDownloadNow,
    requiresLoginForDownload,
    pdfUrl: normalized.pdf_url
  };
}

/**
 * Mengubah sembarang record koleksi (lama, crawling, SLiMS, atau manual)
 * menjadi struktur data kanonis yang seragam tanpa menghapus field lama yang valid.
 */
export function normalizeCollectionRecord(raw = {}, { activeLoans = [], index = 0 } = {}) {
  const title = normalizeText(
    raw.judul ||
      raw.judul_artikel ||
      raw.judul_karya ||
      raw.judul_buku ||
      raw.nama_karya ||
      raw.title ||
      raw.article_title ||
      raw.book_title ||
      raw['dc:title'] ||
      raw.dc_title ||
      raw.work_title ||
      raw.name,
    'Tanpa Judul'
  );
  const authorInfo = extractAuthors(raw);
  const yearVal = extractYear(raw);

  const openAlexAbstract = reconstructOpenAlexAbstract(raw.abstract_inverted_index);
  const synopsis = normalizeText(
    raw.sinopsis ||
      raw.abstrak_id ||
      raw.abstract ||
      raw.abstrak ||
      raw.abstrak_en ||
      raw.description ||
      raw.deskripsi ||
      raw.summary ||
      raw.ringkasan ||
      raw.notes ||
      openAlexAbstract,
    ''
  );

  const rawKeywordSource = raw.keywords || raw.topics || raw.concepts || raw.subjects;
  const keywordsArr = Array.isArray(rawKeywordSource)
    ? rawKeywordSource.map((k) => normalizeText(k, '')).filter(Boolean)
    : typeof raw.kata_kunci === 'string' && raw.kata_kunci.trim()
    ? raw.kata_kunci.split(',').map((k) => k.trim()).filter(Boolean)
    : [];

  const category = normalizeText(
    raw.kategori || raw.category || raw.subject || raw.topic || raw.bidang || keywordsArr[0],
    'Umum'
  );

  const classification = classifyCollectionMetadata(raw);
  const ownership = resolveOwnershipAndAvailability(
    { ...raw, jenis_karya: classification.jenis_karya },
    activeLoans
  );
  const links = resolveLinksAndAccess(raw, ownership, classification);
  const cleanCover = sanitizeCoverUrl(raw.cover_url || raw.thumbnail || raw.image || raw.cover);

  const venueName = normalizeText(
    raw.nama_jurnal ||
      raw.nama_prosiding ||
      raw.conference_name ||
      raw.nama_konferensi ||
      raw.forum_seminar ||
      raw.journal_name ||
      raw.journal ||
      raw.venue ||
      raw.venue_name ||
      raw.nama_publikasi ||
      raw.publication_name ||
      raw.sumber_publikasi ||
      raw.source_title ||
      raw.host_venue_name ||
      raw['container-title'] ||
      raw.container_title ||
      raw?.host_venue?.display_name ||
      raw?.primary_location?.source?.display_name,
    ''
  );

  const publisher = normalizeText(
    raw.penerbit ||
      raw.publisher ||
      raw.publisher_name ||
      raw.nama_penerbit ||
      raw.host_organization ||
      raw?.primary_location?.source?.host_organization_name ||
      raw?.host_venue?.publisher,
    ownership.is_uim_owned ? 'UIM Press Pamekasan' : ownership.owner_institution
  );

  const isbnCandidate = pickIdentifierCandidate(
    raw.isbn,
    raw.ISBN,
    raw.isbn_13,
    raw.isbn13,
    raw.isbn_10,
    raw.isbn10,
    raw.isbn_issn,
    raw?.ids?.isbn,
    !isValidIssnFormat(raw.identifier) ? raw.identifier : ''
  );
  const issnCandidate = pickIdentifierCandidate(
    raw.issn,
    raw.ISSN,
    raw.e_issn,
    raw.eissn,
    raw.p_issn,
    raw.pissn,
    raw?.primary_location?.source?.issn_l,
    raw?.primary_location?.source?.issn,
    raw?.host_venue?.issn_l,
    raw?.host_venue?.issn,
    raw?.ids?.issn,
    isValidIssnFormat(raw.isbn) ? raw.isbn : ''
  );

  const biblioVolume = normalizeText(raw.volume || raw?.biblio?.volume, '');
  const biblioNomor = normalizeText(raw.nomor || raw.issue || raw?.biblio?.issue, '');
  const biblioPages = normalizeText(
    raw.halaman ||
      raw.pages ||
      raw.page ||
      (raw?.biblio?.first_page
        ? raw.biblio.last_page
          ? `${raw.biblio.first_page}-${raw.biblio.last_page}`
          : String(raw.biblio.first_page)
        : ''),
    ''
  );

  const rawIdCandidate = raw.id || raw.biblio_id || '';
  const id = sanitizeCollectionId(rawIdCandidate, 'col', index);

  const compactBase = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!HEAVY_RAW_FIELDS.has(k) && v !== undefined) {
      compactBase[k] = v;
    }
  }
  if (rawIdCandidate && String(rawIdCandidate) !== id) {
    compactBase.external_id = String(rawIdCandidate);
  }

  const cleanIsbnVal = cleanIsbn(isbnCandidate);
  const cleanIssnVal = cleanIsbn(issnCandidate);
  const biblioSchema = normalizeBibliographySchemaFields(raw, {
    jenis_karya: classification.jenis_karya,
    isbn: cleanIsbnVal,
    issn: cleanIssnVal,
    publisher,
    synopsis,
    category,
    yearVal: yearVal || new Date().getFullYear(),
    isUimOwned: ownership.is_uim_owned,
    totalCopies: ownership.total_eksemplar,
    authors: authorInfo.authors
  });

  return {
    ...compactBase,
    ...biblioSchema,
    __normalized: true,
    id,
    judul: title,
    penulis: biblioSchema.penulis || authorInfo.penulis,
    penulis_utama: authorInfo.penulis_utama,
    rekan_penulis: authorInfo.rekan_penulis,
    authors: authorInfo.authors,
    kategori: biblioSchema.kategori || category,
    jenis_karya: classification.jenis_karya,
    document_type: classification.document_type,
    classification_status: classification.classification_status,
    classification_confidence: classification.classification_confidence,
    classification_reason: classification.classification_reason,
    classification_signals: classification.signals,
    isbn: cleanIsbnVal,
    issn: cleanIssnVal,
    penerbit: publisher,
    nama_jurnal: venueName,
    volume: biblioVolume,
    nomor: biblioNomor,
    halaman: biblioPages,
    tahun: yearVal || new Date().getFullYear(),
    tahun_terbit: yearVal || new Date().getFullYear(),
    sinopsis: synopsis,
    abstrak_id: normalizeText(raw.abstrak_id, synopsis),
    abstrak_en: normalizeText(raw.abstrak_en, ''),
    keywords: keywordsArr,
    kata_kunci: normalizeText(raw.kata_kunci, keywordsArr.join(', ')),
    cover_url: cleanCover,
    ...ownership,
    lokasi_rak: biblioSchema.lokasi_rak || (ownership.is_uim_owned ? '' : `Referensi (${ownership.owner_institution})`),
    ...links,
    status: raw.status || 'published',
    updatedAt: raw.updatedAt || raw.updated_at || new Date().toISOString()
  };
}

/**
 * Membuat fingerprint untuk deteksi duplikasi koleksi lintas sumber.
 */
export function buildCollectionFingerprints(item = {}) {
  const keys = [];
  const doi = cleanDoi(item.doi).toLowerCase();
  if (doi) keys.push(`doi:${doi}`);

  const isbnClean = String(item.isbn || '').replace(/[^0-9Xx]/g, '').toLowerCase();
  if (isValidIsbnFormat(isbnClean)) keys.push(`isbn:${isbnClean}`);

  const sourceUrl = normalizeText(item.source_url || item.url, '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  if (sourceUrl && !sourceUrl.startsWith('doi.org/')) {
    keys.push(`url:${sourceUrl}`);
  }

  const normTitle = normalizeText(item.judul || item.title, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const normAuthor = normalizeText(item.penulis_utama || item.penulis, '')
    .toLowerCase()
    .split(/[,\s]+/)[0] || '';
  const yr = extractYear(item) || '';

  if (normTitle && normTitle !== 'tanpa judul') {
    keys.push(`title_author_year:${normTitle}|${normAuthor}|${yr}`);
    keys.push(`title_only:${normTitle}`);
  }

  return keys;
}

/**
 * Mengecek apakah dua koleksi merupakan duplikat berdasarkan DOI, ISBN, URL, atau Judul+Penulis+Tahun.
 */
export function findDuplicateMatch(candidate, existingIndex) {
  const fps = buildCollectionFingerprints(candidate);
  for (const fp of fps) {
    if (fp.startsWith('title_only:')) continue; // title_only terlalu agresif tanpa tahun/penulis
    if (existingIndex.has(fp)) {
      return { reason: fp, existing: existingIndex.get(fp) };
    }
  }
  return null;
}

export function buildDeduplicationIndex(existingItems = []) {
  const map = new Map();
  for (const item of existingItems) {
    if (!item) continue;
    const fps = buildCollectionFingerprints(item);
    for (const fp of fps) {
      if (!fp.startsWith('title_only:') && !map.has(fp)) {
        map.set(fp, item);
      }
    }
  }
  return map;
}

/**
 * Menentukan apakah rekaman lama merupakan hasil impor lama yang kehilangan metadata
 * (misal ID crawled-* lama tanpa DOI/document_type dan berstatus perlu_verifikasi)
 * sehingga layak diperkaya/dipindahkan (Enrich & Re-route) ketika JSON lengkap diunggah.
 */
export function isLegacyIncompleteRecord(existing) {
  if (!existing || typeof existing !== 'object') return false;
  if (existing.manual_override === true) return false;
  const existingJenis = existing.jenis_karya || classifyCollectionMetadata(existing).jenis_karya;
  const isCrawledPrefix = String(existing.id || '').startsWith('crawled-');
  const missingCoreMetadata = !cleanDoi(existing.doi) && (!existing.document_type || existing.document_type === 'perlu_verifikasi');
  return existingJenis === COLLECTION_TYPES.PERLU_VERIFIKASI || (isCrawledPrefix && missingCoreMetadata);
}

const PLACEHOLDER_TITLES = new Set([
  'tanpa judul',
  'untitled',
  'null',
  'undefined',
  'n/a',
  'na',
  'none',
  'nan',
  '-',
  'test',
  'testing',
  'contoh',
  'sample',
  'unknown'
]);

const UNSAFE_OR_CORRUPT_URL_REGEX = /^(?:javascript:|data:text\/html|vbscript:|file:)/i;

export function formatDuplicateReason(fp = '') {
  const s = String(fp || '');
  if (s.startsWith('doi:')) return `Duplikat DOI (${s.slice(4)})`;
  if (s.startsWith('isbn:')) return `Duplikat ISBN (${s.slice(5)})`;
  if (s.startsWith('url:')) return `Duplikat URL sumber (${s.slice(4)})`;
  if (s.startsWith('title_author_year:')) return 'Duplikat Judul + Penulis + Tahun yang sama';
  return `Duplikat metadata (${s})`;
}

/**
 * Validasi ketat satu rekaman koleksi. Mengembalikan { valid, reason } agar entri tidak valid
 * langsung disapu bersih dan dicantumkan keterangannya.
 */
export function validateCollectionRecord(record, rawEntry = null) {
  if (!record || typeof record !== 'object') {
    return { valid: false, reason: 'Entri bukan objek metadata yang valid' };
  }

  const title = normalizeText(record.judul || record.title, '').trim();
  const titleLower = title.toLowerCase();
  if (!title || PLACEHOLDER_TITLES.has(titleLower) || title.length < 3 || /^[\d\W_]+$/.test(title)) {
    return {
      valid: false,
      reason: `Judul kosong, placeholder, atau tidak valid ("${title || '-'}")`
    };
  }

  const rawUrl = normalizeText(
    (rawEntry && (rawEntry.url || rawEntry.source_url || rawEntry.link || rawEntry.pdf_url)) ||
      record.source_url ||
      record.url ||
      record.pdf_url,
    ''
  );
  if (rawUrl && UNSAFE_OR_CORRUPT_URL_REGEX.test(rawUrl)) {
    return {
      valid: false,
      reason: `Tautan URL tidak aman atau korup ("${rawUrl.slice(0, 60)}")`
    };
  }

  // Jika input mentah menyediakan tahun secara eksplisit, pastikan nilainya masuk akal
  if (rawEntry && typeof rawEntry === 'object') {
    const rawYearInput =
      rawEntry.tahun_terbit ?? rawEntry.tahun ?? rawEntry.year ?? rawEntry.publication_year;
    if (rawYearInput !== undefined && rawYearInput !== null && String(rawYearInput).trim() !== '') {
      const parsedYear = extractYear(rawEntry);
      const maxValidYear = new Date().getFullYear() + 2;
      if (!parsedYear || parsedYear < 1800 || parsedYear > maxValidYear) {
        return {
          valid: false,
          reason: `Tahun publikasi tidak valid ("${String(rawYearInput)}")`
        };
      }
    }
  }

  const hasDoi = Boolean(cleanDoi(record.doi));
  const hasIsbn = Boolean(cleanIsbn(record.isbn) && isValidIsbnFormat(record.isbn));
  const hasIssn = Boolean(cleanIsbn(record.issn));
  const hasHttpLink = Boolean(
    [record.source_url, record.url, record.online_access_url, record.pdf_url, record.doi_url].some(
      (u) => typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u.trim())
    )
  );
  const authorClean = normalizeText(record.penulis || record.penulis_utama, '').trim();
  const hasAuthor = Boolean(authorClean && authorClean.toLowerCase() !== 'anonim');
  const hasVenueOrPublisher = Boolean(
    normalizeText(record.nama_jurnal || record.penerbit, '').trim()
  );

  if (!hasDoi && !hasIsbn && !hasIssn && !hasHttpLink && !hasAuthor && !hasVenueOrPublisher) {
    return {
      valid: false,
      reason: 'Metadata inti tidak lengkap (tidak ada penulis, DOI/ISBN/ISSN, maupun tautan sumber)'
    };
  }

  if (!hasDoi && !hasIsbn && !hasIssn && !hasHttpLink && !hasAuthor) {
    return {
      valid: false,
      reason: 'Tidak memiliki identitas penulis maupun DOI/ISBN/ISSN/tautan yang dapat diverifikasi'
    };
  }

  return { valid: true, reason: '' };
}

/**
 * Menyapu bersih otomatis data tidak valid atau duplikat dari daftar koleksi/staging yang sudah ada
 * dan mengembalikan daftar yang bersih beserta daftar item yang dihapus dan keterangannya.
 */
export function sweepInvalidCollectionRecords(records = [], { isStaging = false } = {}) {
  if (!Array.isArray(records) || records.length === 0) {
    return { validItems: [], removedItems: [] };
  }

  const validItems = [];
  const removedItems = [];
  const seenIds = new Set();
  const dedupIndex = new Map();

  for (let i = 0; i < records.length; i++) {
    const entry = records[i];
    if (!entry || typeof entry !== 'object' || !entry.id) {
      removedItems.push({
        id: entry?.id ? String(entry.id) : `unknown-${i}`,
        judul: String(entry?.judul || entry?.metadata?.judul || `Baris #${i + 1}`),
        reason: 'Rekaman basis data korup atau tidak memiliki ID'
      });
      continue;
    }

    const idStr = String(entry.id);
    if (seenIds.has(idStr)) {
      removedItems.push({
        id: idStr,
        judul: String(entry?.judul || entry?.metadata?.judul || idStr),
        reason: `ID ganda pada basis data (${idStr})`
      });
      continue;
    }

    const targetMeta = isStaging ? entry.metadata : entry;
    const check = validateCollectionRecord(targetMeta, null);
    if (!check.valid) {
      removedItems.push({
        id: idStr,
        judul: String(targetMeta?.judul || idStr),
        reason: check.reason
      });
      continue;
    }

    const dup = findDuplicateMatch(targetMeta, dedupIndex);
    if (dup) {
      removedItems.push({
        id: idStr,
        judul: String(targetMeta?.judul || idStr),
        reason: `${formatDuplicateReason(dup.reason)} (duplikat di basis data)`
      });
      continue;
    }

    seenIds.add(idStr);
    buildCollectionFingerprints(targetMeta).forEach((fp) => {
      if (!fp.startsWith('title_only:') && !dedupIndex.has(fp)) {
        dedupIndex.set(fp, entry);
      }
    });
    validItems.push(entry);
  }

  return { validItems, removedItems };
}

/**
 * Normalisasi & validasi batch JSON hasil web crawling dari berbagai format sumber
 * (OpenAlex, Crossref, OAI-PMH, array biasa, wrapper {data/items/results/records}).
 */
export function normalizeCrawledCollectionBatch(rawInput, { existingItems = [], defaultSource = 'Web Crawling' } = {}) {
  let resolvedInput = rawInput;
  if (typeof rawInput === 'string') {
    resolvedInput = parseFlexibleJsonInput(rawInput);
  }

  let rawList = [];
  if (Array.isArray(resolvedInput)) {
    rawList = resolvedInput;
  } else if (resolvedInput && typeof resolvedInput === 'object') {
    const candidateArrays = [
      resolvedInput.data,
      resolvedInput.items,
      resolvedInput.results,
      resolvedInput.records,
      resolvedInput.books,
      resolvedInput.publications,
      resolvedInput.works,
      resolvedInput.articles,
      resolvedInput.entries,
      resolvedInput.dataset,
      resolvedInput.rows,
      resolvedInput.koleksi,
      resolvedInput.documents,
      resolvedInput.bibliography,
      resolvedInput.bibliografi,
      resolvedInput.catalog,
      resolvedInput.katalog,
      resolvedInput.payload,
      resolvedInput.message?.items,
      resolvedInput.data?.items,
      resolvedInput.data?.records,
      resolvedInput.results?.works,
      resolvedInput.payload?.items
    ];
    const matchedArray = candidateArrays.find((arr) => Array.isArray(arr));
    rawList = matchedArray || [resolvedInput];
  }

  if (!Array.isArray(rawList)) rawList = [];

  const dedupIndex = buildDeduplicationIndex(existingItems);
  const items = [];
  const enrichments = [];
  const rawMap = {};
  const duplicates = [];
  const invalid = [];

  rawList.forEach((rawEntry, idx) => {
    if (!rawEntry || typeof rawEntry !== 'object') {
      invalid.push({ index: idx, judul: `Entri #${idx + 1}`, reason: 'Entri bukan objek JSON valid', raw: rawEntry });
      return;
    }

    // Simpan salinan JSON mentah ringkas sebelum diadaptasi
    const originalRawSnapshot = compactRawJsonSnapshot(rawEntry);

    // Normalisasi struktur OpenAlex / Crossref / Python ETL tanpa menghilangkan field asli
    const preNormalized = {
      ...rawEntry,
      source:
        rawEntry.source ||
        rawEntry.source_name ||
        rawEntry.sumber_data ||
        rawEntry.sumber ||
        rawEntry.provider ||
        rawEntry.crawler_source ||
        defaultSource
    };

    const normalized = normalizeCollectionRecord(preNormalized, { index: idx });
    const validation = validateCollectionRecord(normalized, rawEntry);

    if (!validation.valid) {
      invalid.push({
        index: idx,
        judul: String(rawEntry.judul || rawEntry.title || normalized.judul || `Entri #${idx + 1}`),
        reason: validation.reason,
        raw: rawEntry
      });
      return;
    }

    const dup = findDuplicateMatch(normalized, dedupIndex);
    if (dup) {
      const existing = dup.existing;
      const hasVolatileOrEmptyCover =
        !existing?.cover_url ||
        /trycloudflare\.com|localhost:\d+|127\.0\.0\.1:\d+|ngrok|loca\.lt/i.test(String(existing.cover_url || ''));
      const canRefreshCover = Boolean(hasVolatileOrEmptyCover && normalized.cover_url);

      // Enrich & Re-route: jika rekaman lama cacat metadata atau sampulnya masih link tunnel sementara/kosong,
      // pulihkan/perbarui rekaman tanpa membuat duplikasi.
      if (
        (isLegacyIncompleteRecord(existing) && normalized.jenis_karya !== COLLECTION_TYPES.PERLU_VERIFIKASI) ||
        canRefreshCover
      ) {
        const legacyId = String(existing.id || '');
        const resolvedId = isLegacyIncompleteRecord(existing)
          ? normalized.jenis_karya === COLLECTION_TYPES.BUKU
            ? sanitizeCollectionId(legacyId, 'book', idx)
            : rawEntry.id && !String(rawEntry.id).startsWith('crawled-')
            ? sanitizeCollectionId(rawEntry.id, 'karya', idx)
            : `utm-${normalized.document_type || normalized.jenis_karya}-${idx + 1}`
          : sanitizeCollectionId(legacyId, 'col', idx);
        const enriched = {
          ...(isLegacyIncompleteRecord(existing) ? normalized : { ...existing, ...normalized }),
          id: resolvedId,
          __isEnrichment: true,
          __legacyDocId: legacyId,
          __legacyAction: normalized.jenis_karya === COLLECTION_TYPES.BUKU ? 'update_in_books' : 'move_to_journals'
        };
        buildCollectionFingerprints(enriched).forEach((fp) => {
          if (!fp.startsWith('title_only:')) {
            dedupIndex.set(fp, enriched);
          }
        });
        rawMap[enriched.id] = originalRawSnapshot;
        enrichments.push(enriched);
        items.push(enriched);
        return;
      }

      duplicates.push({
        index: idx,
        judul: normalized.judul,
        reason: formatDuplicateReason(dup.reason),
        existingId: existing?.id || null
      });
      return;
    }

    // Daftarkan ke index deduplikasi agar duplikat intra-file juga tersaring
    buildCollectionFingerprints(normalized).forEach((fp) => {
      if (!fp.startsWith('title_only:') && !dedupIndex.has(fp)) {
        dedupIndex.set(fp, normalized);
      }
    });

    rawMap[normalized.id] = originalRawSnapshot;
    items.push(normalized);
  });

  const removedReport = [
    ...invalid.map((inv) => ({
      index: inv.index,
      judul: inv.judul || `Entri #${inv.index + 1}`,
      category: 'invalid',
      reason: inv.reason
    })),
    ...duplicates.map((dup) => ({
      index: dup.index,
      judul: dup.judul || `Entri #${dup.index + 1}`,
      category: 'duplicate',
      reason: dup.reason
    }))
  ];

  const stats = {
    totalRead: rawList.length,
    validCount: items.length,
    upgradeCount: enrichments.length,
    duplicateCount: duplicates.length,
    invalidCount: invalid.length,
    byType: {
      buku: items.filter((i) => i.jenis_karya === COLLECTION_TYPES.BUKU).length,
      jurnal: items.filter((i) => i.jenis_karya === COLLECTION_TYPES.JURNAL).length,
      artikel: items.filter((i) => i.jenis_karya === COLLECTION_TYPES.ARTIKEL).length,
      skripsi: items.filter((i) => i.jenis_karya === COLLECTION_TYPES.SKRIPSI).length,
      perlu_verifikasi: items.filter((i) => i.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI).length
    }
  };

  return { items, enrichments, rawMap, duplicates, invalid, removedReport, stats };
}
