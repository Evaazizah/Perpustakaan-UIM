/**
 * ==============================================================================
 * LAYANAN PEMINDAI OCR & PENEMPATAN KOLEKSI OTOMATIS
 * ==============================================================================
 * - Memproses keluaran OCR dari berbagai sumber:
 *   1) USB Serial / WebUSB Scanner
 *   2) Endpoint API OCR Eksternal (GET via Proxy SQLite / direct fetch)
 *   3) Berkas OCR (JSON, CSV, TXT), Gambar Sampul, & Barcode/Teks Mentah
 * - Memvalidasi, mendeteksi duplikat, mengklasifikasi jenis koleksi
 *   (Buku Teks, Jurnal Ilmiah, Artikel & Prosiding, Repository Skripsi, Kurasi),
 *   lalu menyimpan langsung ke tabel SQLite / IndexedDB / Firestore yang tepat.
 */

import {
  COLLECTION_TYPES,
  cleanDoi,
  cleanIsbn,
  isValidIsbnFormat,
  isValidIssnFormat,
  normalizeCrawledCollectionBatch,
  parseFlexibleJsonInput,
  sanitizeCoverUrl
} from './collectionService';
import { smartLookupMetadata } from './metadataLookupService';
import { addBibliografiBatch, deleteBibliografi } from './bookService';
import { submitJournalBatch } from './journalService';
import { ingestStagingDataBatch } from './stagingService';
import { buildUnifiedCsvObjects, mapRecordToBiblioFormData } from './bibliographySchema';

function extractRegexIdentifiers(text = '') {
  const isbnMatch = text.match(/\bISBN(?:-1[03])?[:\s-]*((?:97[89][-\s]?)?\d[\d\s-]{8,16}[\dXx])\b/i)
    || text.match(/\b((?:97[89][-\s]?)(?:\d[-\s]?){9}[\dXx])\b/)
    || (/^\s*(?:97[89][-\s]?)?\d{9}[\dXx]\s*$/.test(text.trim()) ? [text.trim(), text.trim()] : null);
  const issnMatch = text.match(/\b(?:e-?ISSN|p-?ISSN|ISSN)[:\s-]*(\d{4}[-\s]?\d{3}[\dXx])\b/i)
    || text.match(/\b(\d{4}-\d{3}[\dXx])\b/);
  const doiMatch = text.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/i);
  const urlMatch = text.match(/\b(https?:\/\/[^\s<>"')]+)\b/i);
  const yearMatch = text.match(/\b((?:19|20)\d{2})\b/);

  const rawIsbn = isbnMatch ? cleanIsbn(isbnMatch[1]) : '';
  const rawIssn = issnMatch ? cleanIsbn(issnMatch[1]) : '';
  return {
    isbn: rawIsbn && isValidIsbnFormat(rawIsbn) ? rawIsbn : '',
    issn: rawIssn && isValidIssnFormat(rawIssn) ? `${rawIssn.slice(0, 4)}-${rawIssn.slice(4)}` : '',
    doi: doiMatch ? cleanDoi(doiMatch[1]) : '',
    url: urlMatch ? urlMatch[1] : '',
    tahun_terbit: yearMatch ? Number(yearMatch[1]) : null
  };
}

function parsePlainOcrBlock(blockText, { defaultSource = 'OCR Scanner UIM', coverUrl = '' } = {}) {
  const cleanText = String(blockText || '').trim();
  if (!cleanText) return null;

  const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const ids = extractRegexIdentifiers(cleanText);

  const labelMap = {
    judul: /^(?:judul|title)\s*[:=\-]\s*(.+)$/i,
    penulis: /^(?:penulis|pengarang|author|oleh)\s*[:=\-]\s*(.+)$/i,
    isbn: /^(?:isbn(?:-1[03])?)\s*[:=\-]\s*(.+)$/i,
    issn: /^(?:e-?issn|p-?issn|issn)\s*[:=\-]\s*(.+)$/i,
    doi: /^(?:doi)\s*[:=\-]\s*(.+)$/i,
    penerbit: /^(?:penerbit|publisher)\s*[:=\-]\s*(.+)$/i,
    tempat_terbit: /^(?:tempat\s*terbit|kota|place)\s*[:=\-]\s*(.+)$/i,
    tahun_terbit: /^(?:tahun(?:\s*terbit)?|year)\s*[:=\-]\s*(\d{4})/i,
    edisi: /^(?:edisi|cetakan|edition)\s*[:=\-]\s*(.+)$/i,
    kolasi: /^(?:deskripsi\s*fisik|kolasi|collation)\s*[:=\-]\s*(.+)$/i,
    bahasa: /^(?:bahasa|language)\s*[:=\-]\s*(.+)$/i,
    subjek: /^(?:subjek|kategori|subject|bidang)\s*[:=\-]\s*(.+)$/i,
    abstrak: /^(?:abstrak|sinopsis|abstract|ringkasan|deskripsi)\s*[:=\-]\s*(.+)$/i,
    lokasi: /^(?:lokasi(?:\s*koleksi)?|unit)\s*[:=\-]\s*(.+)$/i,
    tipe_koleksi: /^(?:tipe\s*koleksi|tipe)\s*[:=\-]\s*(.+)$/i,
    lokasi_rak: /^(?:lokasi\s*rak|rak)\s*[:=\-]\s*(.+)$/i,
    sumber_perolehan: /^(?:sumber\s*perolehan|perolehan)\s*[:=\-]\s*(.+)$/i,
    klasifikasi: /^(?:klasifikasi|ddc)\s*[:=\-]\s*(.+)$/i,
    nomor_panggil: /^(?:nomor\s*panggil|no\s*panggil|call\s*number)\s*[:=\-]\s*(.+)$/i,
    salin: /^(?:jumlah\s*eksemplar|eksemplar|salin)\s*[:=\-]\s*(\d+)/i,
    kode_eksemplar: /^(?:kode\s*eksemplar|barcode|item\s*code)\s*[:=\-]\s*(.+)$/i,
    sembunyikan_opac: /^(?:sembunyikan\s*di\s*opac|opac)\s*[:=\-]\s*(.+)$/i,
    promosikan_beranda: /^(?:promosikan\s*ke\s*beranda|promosi)\s*[:=\-]\s*(.+)$/i,
    nama_jurnal: /^(?:nama\s*jurnal|jurnal|journal)\s*[:=\-]\s*(.+)$/i,
    nama_prosiding: /^(?:prosiding|proceeding|conference|seminar)\s*[:=\-]\s*(.+)$/i,
    universitas: /^(?:universitas|kampus|institusi|institution|afiliasi)\s*[:=\-]\s*(.+)$/i,
    prodi: /^(?:prodi|program\s*studi|jurusan)\s*[:=\-]\s*(.+)$/i,
    fakultas: /^(?:fakultas|faculty)\s*[:=\-]\s*(.+)$/i,
    jenis_karya: /^(?:jenis(?:\s*koleksi|\s*karya)?|type)\s*[:=\-]\s*(.+)$/i,
    url: /^(?:url|link|tautan)\s*[:=\-]\s*(.+)$/i
  };

  const parsed = {
    source_name: defaultSource,
    ...(coverUrl ? { cover_url: sanitizeCoverUrl(coverUrl) } : {})
  };
  const unlabeledLines = [];

  lines.forEach((line) => {
    let matchedAny = false;
    for (const [key, regex] of Object.entries(labelMap)) {
      const m = line.match(regex);
      if (m && m[1]) {
        parsed[key] = m[1].trim();
        matchedAny = true;
        break;
      }
    }
    if (!matchedAny) {
      unlabeledLines.push(line);
    }
  });

  if (ids.isbn && !parsed.isbn) parsed.isbn = ids.isbn;
  if (ids.issn && !parsed.issn) parsed.issn = ids.issn;
  if (ids.doi && !parsed.doi) parsed.doi = ids.doi;
  if (ids.url && !parsed.url) parsed.url = ids.url;
  if (ids.tahun_terbit && !parsed.tahun_terbit) parsed.tahun_terbit = ids.tahun_terbit;

  if (parsed.jenis_karya) {
    const jk = String(parsed.jenis_karya).toLowerCase();
    if (/jurnal|journal|serial/.test(jk)) parsed.jenis_karya = COLLECTION_TYPES.JURNAL;
    else if (/artikel|prosiding|proceeding|seminar|konferensi/.test(jk)) parsed.jenis_karya = COLLECTION_TYPES.ARTIKEL;
    else if (/skripsi|tesis|disertasi|repository|tugas\s*akhir/.test(jk)) parsed.jenis_karya = COLLECTION_TYPES.SKRIPSI;
    else if (/buku|book|monograf/.test(jk)) parsed.jenis_karya = COLLECTION_TYPES.BUKU;
  }

  // Filter garis yang hanya berisi identifier atau label dokumen untuk mencari judul & penulis
  const contentLines = unlabeledLines.filter((l) => {
    const stripped = l.replace(/^(?:skripsi|tesis|jurnal|prosiding|artikel|laporan)\s*$/i, '').trim();
    if (!stripped) return false;
    if (/^(?:https?:\/\/|10\.\d{4,9}\/|(?:97[89][-\s]?)?\d{9,13}[\dXx]?|\d{4}-\d{3}[\dXx])$/i.test(stripped)) {
      return false;
    }
    return stripped.length >= 4;
  });

  if (!parsed.judul && contentLines.length > 0) {
    parsed.judul = contentLines[0];
  }
  if (!parsed.penulis && contentLines.length > 1) {
    const second = contentLines[1];
    if (!/penerbit|press|universitas|fakultas|tahun|\b20\d{2}\b|\b19\d{2}\b/i.test(second) && second.length <= 120) {
      parsed.penulis = second;
    }
  }
  if (!parsed.sinopsis && cleanText.length > 0 && !parsed.judul) {
    parsed.raw_ocr_text = cleanText;
  }
  if (!parsed.raw_ocr_text) {
    parsed.raw_ocr_text = cleanText.slice(0, 600);
  }

  const lowerFull = cleanText.toLowerCase();
  if (!parsed.universitas && /universitas\s+islam\s+madura|\buim\b|pamekasan/.test(lowerFull)) {
    parsed.universitas = 'Universitas Islam Madura';
    parsed.is_uim_owned = true;
  }

  const needsLookup = Boolean((parsed.isbn || parsed.doi) && (!parsed.judul || !parsed.penulis));
  return { ...parsed, _needsLookup: needsLookup };
}

function rewriteCoverUrlOrigin(rawUrl = '', apiOrigin = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  if (!apiOrigin) return str;
  try {
    const parsedCover = new URL(str);
    const parsedOrigin = new URL(apiOrigin);
    if (
      (parsedCover.hostname === 'localhost' || parsedCover.hostname === '127.0.0.1') &&
      parsedOrigin.hostname !== 'localhost' &&
      parsedOrigin.hostname !== '127.0.0.1'
    ) {
      return `${parsedOrigin.origin}${parsedCover.pathname}${parsedCover.search}`;
    }
  } catch {}
  return str;
}

function flattenOcrWrapperRecord(entry, { defaultSource = 'OCR Scanner UIM', coverUrl = '', apiOrigin = '' } = {}) {
  if (!entry || typeof entry !== 'object') return entry;

  const autoMeta = entry.metadata_otomatis && typeof entry.metadata_otomatis === 'object' ? entry.metadata_otomatis : null;
  const manualMeta = entry.metadata_manual && typeof entry.metadata_manual === 'object' ? entry.metadata_manual : null;
  const nestedMeta = entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : null;

  const merged = {
    ...entry,
    ...(nestedMeta || {}),
    ...(manualMeta || {}),
    ...(autoMeta || {})
  };
  delete merged.metadata_otomatis;
  delete merged.metadata_manual;

  if (Array.isArray(merged.pengarang)) {
    merged.penulis = merged.pengarang.map((p) => String(p || '').trim()).filter(Boolean).join('; ');
  }
  if (Array.isArray(merged.subjek)) {
    merged.subjek = merged.subjek.map((s) => String(s || '').trim()).filter(Boolean).join('; ');
    merged.kategori = merged.subjek;
  }
  if (!merged.tempat_terbit && merged.kota_terbit) {
    merged.tempat_terbit = merged.kota_terbit;
  }
  if (!merged.lokasi && merged.tipe_lokasi) {
    merged.lokasi = merged.tipe_lokasi;
  }
  if (merged.jumlah_eksemplar != null && merged.salin == null) {
    merged.salin = Number(merged.jumlah_eksemplar) || 0;
    merged.total_eksemplar = merged.salin;
  }
  if (!merged.kode_eksemplar && merged.kode_inventaris) {
    merged.kode_eksemplar = Array.isArray(merged.kode_inventaris)
      ? merged.kode_inventaris.join('; ')
      : String(merged.kode_inventaris);
  } else if (Array.isArray(merged.kode_eksemplar)) {
    merged.kode_eksemplar = merged.kode_eksemplar.join('; ');
  }
  if (merged.cover_url) {
    merged.cover_url = rewriteCoverUrlOrigin(merged.cover_url, apiOrigin);
  }
  if (coverUrl && !merged.cover_url) {
    merged.cover_url = sanitizeCoverUrl(coverUrl);
  }
  if (
    typeof merged.is_uim_owned !== 'boolean' &&
    (merged.status_verifikasi === 'tervalidasi_pustakawan' ||
      merged.sumber_input === 'ocr_upload_fusion' ||
      merged.kode_eksemplar ||
      merged.kode_inventaris ||
      Number(merged.jumlah_eksemplar ?? merged.salin) > 0)
  ) {
    merged.is_uim_owned = true;
  }
  merged.source_name = merged.source_name || merged.source || defaultSource;
  return merged;
}

function extractRecordsFromApiObject(obj, { defaultSource, coverUrl, apiOrigin = '' }) {
  if (!obj || typeof obj !== 'object') return [];
  if (Array.isArray(obj)) {
    return obj.map((item) => flattenOcrWrapperRecord(item, { defaultSource, coverUrl, apiOrigin }));
  }

  const textField =
    obj.raw_text ||
    obj.ocr_text ||
    obj.text ||
    obj.extracted_text ||
    obj.data?.raw_text ||
    obj.data?.ocr_text ||
    obj.data?.text;
  if (typeof textField === 'string' && textField.trim() && !obj.judul && !obj.title && !obj.metadata_otomatis && !obj.data?.judul && !obj.data?.title) {
    return parseOcrInputToCandidates(textField, { defaultSource, coverUrl, apiOrigin });
  }

  const wrapperArray =
    obj.items ||
    obj.records ||
    obj.results ||
    obj.works ||
    obj.books ||
    obj.articles ||
    (Array.isArray(obj.data) ? obj.data : null) ||
    obj.data?.items ||
    obj.data?.records ||
    obj.data?.results ||
    obj.result?.items ||
    obj.payload?.items;
  if (Array.isArray(wrapperArray)) {
    // Urutkan entri terbaru (berdasarkan synced_at / updated_at) lebih dulu agar data terbaru menang saat deduplikasi
    const sorted = [...wrapperArray].sort((a, b) => {
      const ta = new Date(a?.synced_at || a?.updated_at || a?.created_at || 0).getTime() || 0;
      const tb = new Date(b?.synced_at || b?.updated_at || b?.created_at || 0).getTime() || 0;
      return tb - ta;
    });
    return sorted.map((item) => flattenOcrWrapperRecord(item, { defaultSource, coverUrl, apiOrigin }));
  }

  if (obj.metadata_otomatis || obj.metadata_manual) {
    return [flattenOcrWrapperRecord(obj, { defaultSource, coverUrl, apiOrigin })];
  }

  const nestedSingle = [obj.data, obj.result, obj.metadata, obj.ocr_data, obj.payload, obj.book].find(
    (candidate) => candidate && typeof candidate === 'object' && !Array.isArray(candidate)
  );
  if (nestedSingle && !obj.judul && !obj.title) {
    return [flattenOcrWrapperRecord(nestedSingle, { defaultSource, coverUrl, apiOrigin })];
  }
  return [flattenOcrWrapperRecord(obj, { defaultSource, coverUrl, apiOrigin })];
}

export function parseOcrInputToCandidates(rawInput, { fileName = '', coverUrl = '', defaultSource = 'OCR Scanner UIM', apiOrigin = '' } = {}) {
  if (rawInput == null) return [];

  if (typeof rawInput !== 'string') {
    return extractRecordsFromApiObject(rawInput, { defaultSource, coverUrl, apiOrigin });
  }

  const trimmed = rawInput.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  const lowerFile = String(fileName || '').toLowerCase();
  if (lowerFile.endsWith('.json') || lowerFile.endsWith('.ndjson') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = parseFlexibleJsonInput(trimmed);
      return extractRecordsFromApiObject(parsed, { defaultSource, coverUrl, apiOrigin });
    } catch {
      // Lanjut fallback ke CSV / teks OCR biasa jika ternyata bukan JSON valid
    }
  }

  const csvRows = buildUnifiedCsvObjects(trimmed, defaultSource);
  if (csvRows.length > 0) {
    return csvRows.map((row) => ({
      ...row,
      ...(coverUrl && !row.cover_url ? { cover_url: sanitizeCoverUrl(coverUrl) } : {})
    }));
  }

  // Dukungan multiple records dalam teks OCR yang dipisah "---" atau "===" atau daftar ISBN/DOI baris demi baris
  const explicitBlocks = trimmed.split(/\r?\n\s*(?:-{3,}|={3,})\s*\r?\n/).filter((b) => b.trim());
  if (explicitBlocks.length > 1) {
    return explicitBlocks
      .map((blk) => parsePlainOcrBlock(blk, { defaultSource, coverUrl }))
      .filter(Boolean);
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const allShortIdentifiers = lines.length > 1 && lines.every((l) =>
    /^(?:97[89][-\s]?)?[\d-]{9,17}[\dXx]$/.test(l) || /^10\.\d{4,9}\/\S+$/.test(l)
  );
  if (allShortIdentifiers) {
    return lines
      .map((line) => parsePlainOcrBlock(line, { defaultSource, coverUrl }))
      .filter(Boolean);
  }

  const single = parsePlainOcrBlock(trimmed, { defaultSource, coverUrl });
  return single ? [single] : [];
}

async function enrichOcrCandidates(candidates = []) {
  const enrichedList = [];
  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue;
    const isbn = cleanIsbn(item.isbn);
    const doi = cleanDoi(item.doi);
    const judul = String(item.judul || item.title || '').trim();
    const shouldLookup = Boolean((isbn || doi) && (!judul || !item.penulis || item._needsLookup));

    if (!shouldLookup) {
      const copy = { ...item };
      delete copy._needsLookup;
      enrichedList.push(copy);
      continue;
    }

    try {
      const lookupRes = await smartLookupMetadata({ isbn, doi, judul });
      const best = lookupRes?.found && Array.isArray(lookupRes.candidates) ? lookupRes.candidates[0] : null;
      if (best) {
        enrichedList.push({
          ...best,
          ...item,
          judul: judul || best.judul || '',
          penulis: item.penulis || best.penulis || '',
          penerbit: item.penerbit || best.penerbit || '',
          tahun_terbit: item.tahun_terbit || best.tahun_terbit || best.tahun || undefined,
          kategori: item.kategori || best.kategori || 'Umum',
          isbn: item.isbn || best.isbn || '',
          issn: item.issn || best.issn || '',
          doi: item.doi || best.doi || '',
          nama_jurnal: item.nama_jurnal || best.nama_jurnal || '',
          cover_url: sanitizeCoverUrl(item.cover_url || best.cover_url || ''),
          sinopsis: item.sinopsis || best.sinopsis || best.abstrak_id || '',
          jenis_karya: item.jenis_karya || best.jenis_karya || undefined
        });
        continue;
      }
    } catch (err) {
      console.warn('Lookup metadata OCR dilewati:', err?.message);
    }
    const fallback = { ...item };
    delete fallback._needsLookup;
    enrichedList.push(fallback);
  }
  return enrichedList;
}

export async function processOcrBatch(
  rawInput,
  {
    existingItems = [],
    fileName = '',
    coverUrl = '',
    defaultSource = 'OCR Scanner UIM',
    apiOrigin = '',
    forceType = 'auto',
    forceUimOwned = null,
    enrichOnline = true
  } = {}
) {
  const parsedCandidates = parseOcrInputToCandidates(rawInput, { fileName, coverUrl, defaultSource, apiOrigin });
  const enrichedCandidates = enrichOnline ? await enrichOcrCandidates(parsedCandidates) : parsedCandidates;

  const normalizedInputs = enrichedCandidates.map((entry) => {
    const next = { ...entry };
    delete next._needsLookup;
    if (forceType && forceType !== 'auto') {
      next.jenis_karya = forceType;
      next.manual_override = true;
    }
    if (typeof forceUimOwned === 'boolean') {
      next.is_uim_owned = forceUimOwned;
      if (forceUimOwned && !next.universitas) {
        next.universitas = 'Universitas Islam Madura';
      }
    }
    return next;
  });

  return normalizeCrawledCollectionBatch(normalizedInputs, {
    existingItems,
    defaultSource
  });
}

export async function readSerialOcrPort(port, { timeoutMs = 8000 } = {}) {
  if (!port || !port.readable) {
    throw new Error('Port serial tidak memiliki stream data yang dapat dibaca.');
  }
  const decoder = new TextDecoder();
  const reader = port.readable.getReader();
  let collected = '';
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    reader.cancel().catch(() => {});
  }, timeoutMs);

  try {
    while (!timedOut) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        collected += decoder.decode(value, { stream: true });
        if (collected.includes('\n') && (collected.trim().endsWith('}') || collected.trim().endsWith(']') || collected.length >= 10)) {
          // Beri jeda singkat untuk chunk lanjutan lalu selesai
          await new Promise((r) => setTimeout(r, 250));
          break;
        }
      }
    }
  } finally {
    clearTimeout(timer);
    try {
      await reader.cancel();
    } catch {}
    try {
      reader.releaseLock();
    } catch {}
  }

  return collected.trim();
}

export function resolveSubTabFromItems(items = []) {
  const counts = {
    daftar: 0,
    jurnal: 0,
    artikel: 0,
    skripsi: 0,
    staging: 0
  };
  items.forEach((item) => {
    const jk = item?.jenis_karya;
    if (jk === COLLECTION_TYPES.BUKU) counts.daftar += 1;
    else if (jk === COLLECTION_TYPES.JURNAL) counts.jurnal += 1;
    else if (jk === COLLECTION_TYPES.ARTIKEL) counts.artikel += 1;
    else if (jk === COLLECTION_TYPES.SKRIPSI) counts.skripsi += 1;
    else counts.staging += 1;
  });

  const ordered = ['daftar', 'jurnal', 'artikel', 'skripsi', 'staging'];
  let bestTab = 'daftar';
  let bestCount = -1;
  ordered.forEach((tab) => {
    if (counts[tab] > bestCount) {
      bestCount = counts[tab];
      bestTab = tab;
    }
  });
  return { counts, targetSubTab: bestTab };
}

export async function saveOcrBatchToCollections(
  items = [],
  { rawMap = {}, removedReport = [], sourceLabel = 'Pemindaian OCR' } = {}
) {
  const booksToSave = items.filter((i) => i.jenis_karya === COLLECTION_TYPES.BUKU);
  const journalsToSave = items.filter(
    (i) =>
      i.jenis_karya === COLLECTION_TYPES.JURNAL ||
      i.jenis_karya === COLLECTION_TYPES.ARTIKEL ||
      i.jenis_karya === COLLECTION_TYPES.SKRIPSI
  );
  const verifyToSave = items
    .filter((i) => i.jenis_karya === COLLECTION_TYPES.PERLU_VERIFIKASI)
    .map((item) => ({ ...item, raw_json: rawMap[item.id] || item }));

  const syncWarnings = [];
  const sweptLogs = [...removedReport.map((r) => ({ ...r, source: 'Pemindaian OCR' }))];
  let backendSavedAny = false;
  let migratedLegacyRemoved = 0;

  if (booksToSave.length > 0) {
    const bRes = await addBibliografiBatch(booksToSave);
    if (bRes?.syncSummary?.backendSynced) backendSavedAny = true;
    if (bRes?.syncSummary?.failed > 0) {
      syncWarnings.push(`Books Firestore tertunda: ${bRes.syncSummary.failed}/${bRes.syncSummary.attempted}`);
    }
    (bRes?.syncSummary?.sweptExisting || []).forEach((s) =>
      sweptLogs.push({ ...s, category: 'invalid', source: 'Database Buku' })
    );
    (bRes?.syncSummary?.rejectedInvalid || []).forEach((s) =>
      sweptLogs.push({ ...s, category: 'invalid', source: 'Validasi Buku' })
    );
  }

  if (journalsToSave.length > 0) {
    const reroutePairs = journalsToSave
      .filter((j) => j.__legacyAction === 'move_to_journals' && j.__legacyDocId)
      .map((j) => ({ newId: String(j.id), oldBookId: String(j.__legacyDocId) }));

    const jRes = await submitJournalBatch(journalsToSave);
    if (jRes?.syncSummary?.backendSynced) backendSavedAny = true;
    if (jRes?.syncSummary?.failed > 0) {
      syncWarnings.push(`Academic Journals Firestore tertunda: ${jRes.syncSummary.failed}/${jRes.syncSummary.attempted}`);
    }
    (jRes?.syncSummary?.sweptExisting || []).forEach((s) =>
      sweptLogs.push({ ...s, category: 'invalid', source: 'Database Portal Jurnal' })
    );
    (jRes?.syncSummary?.rejectedInvalid || []).forEach((s) =>
      sweptLogs.push({ ...s, category: 'invalid', source: 'Validasi Jurnal' })
    );

    if (reroutePairs.length > 0) {
      const syncedSet = new Set(jRes?.syncSummary?.syncedIds || []);
      const safeOldIdsToDelete =
        jRes?.syncSummary?.firestoreConfigured && jRes?.syncSummary?.synced > 0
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
      sumber: 'ocr',
      catatan: `${sourceLabel} - klasifikasi perlu verifikasi pustakawan`
    });
    if (sRes?.syncSummary?.backendSynced) backendSavedAny = true;
    if (sRes?.syncSummary?.failed > 0) {
      syncWarnings.push(`Staging Firestore tertunda: ${sRes.syncSummary.failed}/${sRes.syncSummary.attempted}`);
    }
    (sRes?.syncSummary?.sweptExisting || []).forEach((s) =>
      sweptLogs.push({ ...s, category: 'invalid', source: 'Database Staging' })
    );
    (sRes?.syncSummary?.rejectedInvalid || []).forEach((s) =>
      sweptLogs.push({ ...s, category: 'invalid', source: 'Validasi Staging' })
    );
  }

  const { counts, targetSubTab } = resolveSubTabFromItems(items);
  return {
    counts,
    targetSubTab,
    savedTotal: booksToSave.length + journalsToSave.length + verifyToSave.length,
    booksCount: booksToSave.length,
    journalsCount: journalsToSave.length,
    verifyCount: verifyToSave.length,
    migratedLegacyRemoved,
    backendSavedAny,
    syncWarnings,
    sweptLogs
  };
}

export function mapRecordToBookFormData(item = {}, baseForm = {}) {
  return mapRecordToBiblioFormData(item, baseForm);
}
