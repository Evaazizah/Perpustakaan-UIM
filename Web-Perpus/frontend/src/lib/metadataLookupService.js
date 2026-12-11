/**
 * ==============================================================================
 * LAYANAN DETEKSI METADATA & COVER OTOMATIS (ISBN / JUDUL / DOI)
 * ==============================================================================
 * Mengambil metadata bibliografi & cover resmi secara paralel dari sumber terbuka:
 * - Google Books API
 * - Open Library API (ISBN JSON, Books Data API, Search API, & Covers API)
 * - Crossref REST API (DOI & filter ISBN)
 * - OpenAlex REST API (DOI & Search Works)
 *
 * Seluruh hasil dinormalisasi menggunakan collectionService agar konsisten.
 */

import {
  cleanDoi,
  cleanIsbn,
  isValidIsbnFormat,
  normalizeCollectionRecord,
  reconstructOpenAlexAbstract,
  sanitizeCoverUrl
} from './collectionService';

const DEFAULT_TIMEOUT_MS = 10000;

async function fetchJsonWithTimeout(url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function upgradeHttpsUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return url.trim().replace(/^http:\/\//i, 'https://');
}

function parseGoogleBooksItems(gbData, fallbackIsbn = '') {
  if (!gbData?.items?.length) return [];
  return gbData.items
    .map((item) => {
      const v = item.volumeInfo || {};
      if (!v.title) return null;
      const ids = Array.isArray(v.industryIdentifiers) ? v.industryIdentifiers : [];
      const isbn13 =
        ids.find((i) => i.type === 'ISBN_13')?.identifier ||
        ids.find((i) => i.type === 'ISBN_10')?.identifier ||
        ids[0]?.identifier ||
        fallbackIsbn;
      const imgLinks = v.imageLinks || {};
      const cover = upgradeHttpsUrl(
        imgLinks.large || imgLinks.medium || imgLinks.thumbnail || imgLinks.smallThumbnail || ''
      );
      return normalizeCollectionRecord({
        judul: v.subtitle ? `${v.title}: ${v.subtitle}` : v.title,
        authors: v.authors || [],
        penerbit: v.publisher || '',
        tahun_terbit: v.publishedDate || '',
        kategori: Array.isArray(v.categories) && v.categories[0] ? v.categories[0] : 'Umum',
        sinopsis: v.description || '',
        isbn: cleanIsbn(isbn13),
        jumlah_halaman: v.pageCount ? String(v.pageCount) : '',
        cover_url: sanitizeCoverUrl(cover),
        source: 'Google Books API',
        document_type: 'buku',
        jenis_karya: 'buku',
        is_uim_owned: true,
        url: v.infoLink || ''
      });
    })
    .filter(Boolean);
}

/**
 * Mencari metadata buku berdasarkan ISBN secara paralel via Google Books, Open Library, & Crossref.
 */
export async function lookupMetadataByIsbn(rawIsbn) {
  const isbnClean = String(rawIsbn || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  if (!isValidIsbnFormat(isbnClean)) {
    return { found: false, candidates: [], reason: 'Format ISBN tidak valid (harus 10 atau 13 digit).' };
  }

  const olKey = `ISBN:${isbnClean}`;
  const [gbData, olBooksData, olIsbnData, crIsbnData] = await Promise.all([
    fetchJsonWithTimeout(`https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbnClean)}&maxResults=3`),
    fetchJsonWithTimeout(`https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(olKey)}&format=json&jscmd=data`),
    fetchJsonWithTimeout(`https://openlibrary.org/isbn/${encodeURIComponent(isbnClean)}.json`),
    fetchJsonWithTimeout(`https://api.crossref.org/works?filter=isbn:${encodeURIComponent(isbnClean)}&rows=2`)
  ]);

  const candidates = [...parseGoogleBooksItems(gbData, cleanIsbn(rawIsbn) || isbnClean)];

  // Open Library /api/books (lengkap dengan nama author & cover)
  if (olBooksData?.[olKey]?.title) {
    const b = olBooksData[olKey];
    const olCover = upgradeHttpsUrl(b.cover?.large || b.cover?.medium || b.cover?.small || '');
    candidates.push(
      normalizeCollectionRecord({
        judul: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title,
        authors: Array.isArray(b.authors) ? b.authors.map((a) => a.name).filter(Boolean) : [],
        penerbit: Array.isArray(b.publishers) && b.publishers[0] ? b.publishers[0].name : '',
        tahun_terbit: b.publish_date || '',
        kategori: Array.isArray(b.subjects) && b.subjects[0] ? b.subjects[0].name : 'Umum',
        sinopsis: typeof b.notes === 'string' ? b.notes : b.notes?.value || b.excerpts?.[0]?.text || '',
        isbn: cleanIsbn(rawIsbn) || isbnClean,
        jumlah_halaman: b.number_of_pages ? String(b.number_of_pages) : '',
        cover_url: sanitizeCoverUrl(olCover),
        source: 'Open Library API',
        document_type: 'buku',
        jenis_karya: 'buku',
        is_uim_owned: true,
        url: b.url || ''
      })
    );
  }

  // Open Library /isbn/{isbn}.json (cadangan cepat jika /api/books lambat)
  if (olIsbnData?.title) {
    const olDirectCover =
      Array.isArray(olIsbnData.covers) && olIsbnData.covers[0]
        ? `https://covers.openlibrary.org/b/id/${olIsbnData.covers[0]}-L.jpg`
        : '';
    let authorNames = [];
    if (Array.isArray(olIsbnData.authors) && olIsbnData.authors.length > 0) {
      const authorResults = await Promise.all(
        olIsbnData.authors
          .slice(0, 3)
          .map((a) => (a?.key ? fetchJsonWithTimeout(`https://openlibrary.org${a.key}.json`, 5000) : null))
      );
      authorNames = authorResults.map((a) => a?.name).filter(Boolean);
    }
    candidates.push(
      normalizeCollectionRecord({
        judul: olIsbnData.subtitle ? `${olIsbnData.title}: ${olIsbnData.subtitle}` : olIsbnData.title,
        authors: authorNames,
        penerbit: Array.isArray(olIsbnData.publishers) && olIsbnData.publishers[0] ? olIsbnData.publishers[0] : '',
        tahun_terbit: olIsbnData.publish_date || '',
        sinopsis: typeof olIsbnData.description === 'string' ? olIsbnData.description : olIsbnData.description?.value || '',
        isbn: cleanIsbn(rawIsbn) || isbnClean,
        jumlah_halaman: olIsbnData.number_of_pages ? String(olIsbnData.number_of_pages) : '',
        cover_url: sanitizeCoverUrl(olDirectCover),
        source: 'Open Library ISBN',
        document_type: 'buku',
        jenis_karya: 'buku',
        is_uim_owned: true,
        url: olIsbnData.key ? `https://openlibrary.org${olIsbnData.key}` : ''
      })
    );
  }

  // Crossref ISBN fallback (sering memiliki buku akademik / book chapter berbahasa Indonesia/Inggris)
  if (crIsbnData?.message?.items?.length) {
    for (const m of crIsbnData.message.items) {
      const rawTitle = Array.isArray(m.title) ? m.title[0] : m.title;
      if (!rawTitle) continue;
      candidates.push(
        normalizeCollectionRecord({
          judul: rawTitle,
          author: m.author || [],
          penerbit: m.publisher || '',
          isbn: cleanIsbn(rawIsbn) || isbnClean,
          doi: m.DOI || '',
          issued: m.issued,
          abstract: (m.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          type: m.type || 'book',
          document_type: 'buku',
          jenis_karya: 'buku',
          url: m.URL || '',
          source: 'Crossref ISBN'
        })
      );
    }
  }

  // Gabungkan atribut pelengkap dari kandidat lain ke kandidat utama
  if (candidates.length >= 2) {
    const primary = { ...candidates[0] };
    for (const extra of candidates.slice(1)) {
      if (!primary.cover_url && extra.cover_url) primary.cover_url = extra.cover_url;
      if (!primary.sinopsis && extra.sinopsis) {
        primary.sinopsis = extra.sinopsis;
        primary.abstrak_id = extra.sinopsis;
      }
      if (!primary.penerbit && extra.penerbit) primary.penerbit = extra.penerbit;
      if ((!primary.penulis || primary.penulis === 'Anonim') && extra.penulis !== 'Anonim') {
        primary.penulis = extra.penulis;
        primary.penulis_utama = extra.penulis_utama;
        primary.authors = extra.authors;
      }
    }
    candidates[0] = primary;
  }

  return {
    found: candidates.length > 0,
    best: candidates[0] || null,
    candidates
  };
}

/**
 * Mencari metadata artikel/jurnal/prosiding/buku berdasarkan DOI secara paralel via Crossref & OpenAlex.
 */
export async function lookupMetadataByDoi(rawDoi) {
  const doi = cleanDoi(rawDoi);
  if (!doi) {
    return { found: false, candidates: [], reason: 'Format DOI kosong.' };
  }

  const [crData, oaData] = await Promise.all([
    fetchJsonWithTimeout(`https://api.crossref.org/works/${encodeURIComponent(doi)}`),
    fetchJsonWithTimeout(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`)
  ]);

  const candidates = [];

  if (crData?.message) {
    const m = crData.message;
    const rawTitle = Array.isArray(m.title) ? m.title[0] : m.title;
    if (rawTitle) {
      const venue = Array.isArray(m['container-title']) ? m['container-title'][0] : m['container-title'];
      const pdfLink = Array.isArray(m.link)
        ? m.link.find((l) => /pdf/i.test(l['content-type'] || '') || /\.pdf/i.test(l.URL || ''))?.URL
        : '';
      const affiliations = Array.isArray(m.author)
        ? Array.from(
            new Set(
              m.author
                .flatMap((a) => a.affiliation || [])
                .map((af) => af.name)
                .filter(Boolean)
            )
          )
        : [];

      candidates.push(
        normalizeCollectionRecord({
          judul: rawTitle,
          author: m.author || [],
          penerbit: m.publisher || '',
          nama_jurnal: venue || '',
          volume: m.volume || '',
          nomor: m.issue || '',
          halaman: m.page || '',
          isbn: Array.isArray(m.ISBN) ? m.ISBN[0] : m.ISBN || '',
          issn: Array.isArray(m.ISSN) ? m.ISSN[0] : m.ISSN || '',
          doi,
          issued: m.issued,
          abstract: (m.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          type: m.type || '',
          url: m.URL || `https://doi.org/${doi}`,
          pdf_url: pdfLink || '',
          affiliations,
          source: 'Crossref'
        })
      );
    }
  }

  if (oaData?.id && (oaData.title || oaData.display_name)) {
    const abstractText = reconstructOpenAlexAbstract(oaData.abstract_inverted_index);
    const oaRecord = normalizeCollectionRecord({
      judul: oaData.title || oaData.display_name || '',
      authorships: oaData.authorships || [],
      tahun: oaData.publication_year,
      doi,
      type: oaData.type || '',
      primary_location: oaData.primary_location,
      open_access: oaData.open_access,
      best_oa_location: oaData.best_oa_location,
      abstract: abstractText,
      keywords: Array.isArray(oaData.keywords) ? oaData.keywords.map((k) => k.display_name).filter(Boolean) : [],
      source: 'OpenAlex'
    });

    if (candidates.length > 0) {
      const merged = { ...candidates[0] };
      if (!merged.sinopsis && oaRecord.sinopsis) {
        merged.sinopsis = oaRecord.sinopsis;
        merged.abstrak_id = oaRecord.abstrak_id;
      }
      if (!merged.pdf_url && oaRecord.pdf_url) {
        merged.pdf_url = oaRecord.pdf_url;
        merged.download_allowed = oaRecord.download_allowed;
      }
      if (!merged.online_access_url && oaRecord.online_access_url) {
        merged.online_access_url = oaRecord.online_access_url;
        merged.can_read_online = oaRecord.can_read_online;
      }
      candidates[0] = merged;
    } else {
      candidates.push(oaRecord);
    }
  }

  return {
    found: candidates.length > 0,
    best: candidates[0] || null,
    candidates
  };
}

/**
 * Mencari kandidat metadata & cover berdasarkan judul secara paralel (Google Books, Open Library, & OpenAlex).
 */
export async function lookupMetadataByTitle(queryTitle, { limit = 5 } = {}) {
  const q = String(queryTitle || '').trim();
  if (q.length < 3) {
    return { found: false, candidates: [], reason: 'Masukkan minimal 3 karakter judul.' };
  }

  const [gbData, olData, oaData] = await Promise.all([
    fetchJsonWithTimeout(`https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(q)}&maxResults=${limit}`),
    fetchJsonWithTimeout(`https://openlibrary.org/search.json?title=${encodeURIComponent(q)}&limit=${limit}`),
    fetchJsonWithTimeout(`https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=2`)
  ]);

  const candidates = [...parseGoogleBooksItems(gbData)];

  if (olData?.docs?.length) {
    for (const doc of olData.docs.slice(0, limit)) {
      if (!doc.title) continue;
      const isbn = Array.isArray(doc.isbn) ? doc.isbn[0] : '';
      const cover = doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
        : '';
      candidates.push(
        normalizeCollectionRecord({
          judul: doc.title,
          authors: doc.author_name || [],
          penerbit: Array.isArray(doc.publisher) ? doc.publisher[0] : '',
          tahun_terbit: doc.first_publish_year || '',
          kategori: Array.isArray(doc.subject) && doc.subject[0] ? doc.subject[0] : 'Umum',
          isbn,
          cover_url: sanitizeCoverUrl(cover),
          source: 'Open Library Search',
          document_type: 'buku',
          jenis_karya: 'buku',
          is_uim_owned: true
        })
      );
    }
  }

  if (oaData?.results?.length) {
    for (const work of oaData.results) {
      if (!work.title) continue;
      candidates.push(
        normalizeCollectionRecord({
          judul: work.title,
          authorships: work.authorships || [],
          tahun: work.publication_year,
          doi: work.doi || '',
          type: work.type || '',
          primary_location: work.primary_location,
          open_access: work.open_access,
          best_oa_location: work.best_oa_location,
          abstract: reconstructOpenAlexAbstract(work.abstract_inverted_index),
          keywords: Array.isArray(work.keywords) ? work.keywords.map((k) => k.display_name).filter(Boolean) : [],
          source: 'OpenAlex'
        })
      );
    }
  }

  // Prioritaskan kandidat yang memiliki cover atau abstrak lebih lengkap
  candidates.sort((a, b) => {
    const scoreA = (a.cover_url ? 2 : 0) + (a.sinopsis ? 1 : 0) + (a.isbn ? 1 : 0);
    const scoreB = (b.cover_url ? 2 : 0) + (b.sinopsis ? 1 : 0) + (b.isbn ? 1 : 0);
    return scoreB - scoreA;
  });

  const sliced = candidates.slice(0, limit);
  return {
    found: sliced.length > 0,
    best: sliced[0] || null,
    candidates: sliced
  };
}

/**
 * Auto-lookup cerdas berdasarkan input ISBN, DOI, atau Judul.
 */
export async function smartLookupMetadata({ isbn = '', doi = '', judul = '' } = {}) {
  const cleanIsbnInput = String(isbn || '').replace(/[^0-9Xx]/g, '');
  const cleanDoiInput = cleanDoi(doi);

  if (isValidIsbnFormat(cleanIsbnInput)) {
    const res = await lookupMetadataByIsbn(cleanIsbnInput);
    if (res.found) return res;
  }

  if (cleanDoiInput) {
    const res = await lookupMetadataByDoi(cleanDoiInput);
    if (res.found) return res;
  }

  if (String(judul || '').trim().length >= 3) {
    return await lookupMetadataByTitle(judul);
  }

  return { found: false, best: null, candidates: [], reason: 'Masukkan ISBN, DOI, atau Judul minimal 3 karakter.' };
}

/**
 * Mencari URL cover asli untuk koleksi (terutama data crawling ber-ISBN) tanpa fallback stok palsu.
 */
export async function detectRelevantCoverUrl({ isbn = '', judul = '', existingCover = '' } = {}) {
  const validExisting = sanitizeCoverUrl(existingCover);
  if (validExisting) return validExisting;

  if (isValidIsbnFormat(String(isbn || '').replace(/[^0-9Xx]/g, ''))) {
    const res = await lookupMetadataByIsbn(isbn);
    if (res.best?.cover_url) return res.best.cover_url;
  }

  if (String(judul || '').trim().length >= 4) {
    const res = await lookupMetadataByTitle(judul, { limit: 2 });
    if (res.best?.cover_url) return res.best.cover_url;
  }

  return '';
}
