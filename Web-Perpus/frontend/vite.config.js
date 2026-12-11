
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SQLITE_DB_PATH = path.resolve(__dirname, '../backend/library_portal.db');
const COVERS_DIR_PATH = path.resolve(__dirname, '../backend/covers');

function inferImageExtension(contentType = '', sourceUrl = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('gif')) return 'gif';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  const match = String(sourceUrl || '').match(/\.(png|webp|gif|jpe?g)(?:\?|$)/i);
  if (match) return match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  return 'jpg';
}

function getContentTypeByExt(filename = '') {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg';
}

function openPortalSqlite() {
  fs.mkdirSync(path.dirname(SQLITE_DB_PATH), { recursive: true });
  const db = new DatabaseSync(SQLITE_DB_PATH);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      judul TEXT NOT NULL,
      penulis TEXT DEFAULT '',
      jenis_karya TEXT DEFAULT 'buku',
      is_uim_owned INTEGER DEFAULT 0,
      status TEXT DEFAULT 'published',
      updated_at TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_books_updated ON books(updated_at DESC);
    CREATE TABLE IF NOT EXISTS academic_journals (
      id TEXT PRIMARY KEY,
      judul TEXT NOT NULL,
      penulis TEXT DEFAULT '',
      jenis_karya TEXT DEFAULT 'jurnal',
      status TEXT DEFAULT 'published',
      is_uim_owned INTEGER DEFAULT 0,
      updated_at TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_journals_status ON academic_journals(status);
    CREATE INDEX IF NOT EXISTS idx_journals_updated ON academic_journals(updated_at DESC);
    CREATE TABLE IF NOT EXISTS data_staging (
      id TEXT PRIMARY KEY,
      sumber TEXT DEFAULT 'crawling',
      status TEXT DEFAULT 'pending',
      status_verifikasi TEXT DEFAULT 'pending',
      catatan_kurasi TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      verified_at TEXT DEFAULT NULL,
      metadata_json TEXT NOT NULL,
      raw_json TEXT DEFAULT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_staging_status ON data_staging(status);
    CREATE TABLE IF NOT EXISTS portal_records (
      collection TEXT NOT NULL,
      id TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      data_json TEXT NOT NULL,
      PRIMARY KEY (collection, id)
    );
    CREATE INDEX IF NOT EXISTS idx_portal_records_col ON portal_records(collection, updated_at DESC);
  `);
  return db;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(payload));
}

function classifyAndNormalizeOcrEntry(raw = {}, idx = 0, now = new Date().toISOString()) {
  const src = raw && typeof raw === 'object' ? (raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : raw) : null;
  if (!src) return { valid: false, reason: 'Entri bukan objek JSON valid' };

  const judul = String(src.judul || src.title || '').trim();
  if (!judul || judul.length < 3 || /^[\d\W_]+$/.test(judul) || /^(tanpa judul|untitled|null|undefined|n\/a|-)$/i.test(judul)) {
    return { valid: false, reason: `Judul kosong atau tidak valid ("${judul || '-'}")` };
  }

  const penulisRaw = src.penulis || src.penulis_utama || src.author || '';
  const penulis = Array.isArray(penulisRaw)
    ? penulisRaw.map((a) => String(a || '').trim()).filter(Boolean).join('; ')
    : String(penulisRaw).split(/\s*[;\n|]\s*/).map((s) => s.trim()).filter(Boolean).join('; ');
  const isbn = String(src.isbn || '').trim();
  const issn = String(src.issn || '').trim();
  const isbnIssn = String(src.isbn_issn || isbn || issn || '').trim();
  const doi = String(src.doi || '').trim();
  const url = String(src.url || src.source_url || src.file_url || src.pdf_url || '').trim();
  const penerbit = String(src.penerbit || src.publisher || '').trim();
  const namaJurnal = String(src.nama_jurnal || src.journal || '').trim();
  const namaProsiding = String(src.nama_prosiding || src.prosiding || src.conference || '').trim();

  if (!penulis && !isbn && !issn && !isbnIssn && !doi && !url && !penerbit && !namaJurnal && !namaProsiding) {
    return { valid: false, reason: 'Metadata inti tidak lengkap (wajib ada penulis, ISBN/ISSN/DOI, penerbit/jurnal, atau URL)' };
  }

  const explicitType = String(src.jenis_karya || src.jenis || src.type || '').trim().toLowerCase();
  const combinedText = `${judul} ${namaJurnal} ${namaProsiding} ${src.subjek || src.kategori || ''} ${src.lokasi || ''} ${src.tipe_koleksi || ''} ${src.prodi || ''}`.toLowerCase();
  let jenisKarya = 'perlu_verifikasi';
  if (/jurnal|journal|serial/.test(explicitType)) jenisKarya = 'jurnal';
  else if (/artikel|article|prosiding|proceeding|seminar|konferensi/.test(explicitType)) jenisKarya = 'artikel';
  else if (/skripsi|tesis|disertasi|repository|tugas\s*akhir/.test(explicitType)) jenisKarya = 'skripsi';
  else if (/buku|book|monograf|textbook/.test(explicitType)) jenisKarya = 'buku';
  else if (/\b(skripsi|tesis|disertasi|tugas\s+akhir)\b/.test(combinedText)) jenisKarya = 'skripsi';
  else if (namaProsiding || /\b(prosiding|proceedings?|conference|seminar)\b/.test(combinedText)) jenisKarya = 'artikel';
  else if (issn || namaJurnal || /\bjurnal\b/.test(combinedText)) jenisKarya = 'jurnal';
  else if (doi && !isbn) jenisKarya = 'jurnal';
  else if (isbn || penerbit || src.lokasi_rak || src.klasifikasi || src.nomor_panggil) jenisKarya = 'buku';

  const universitas = String(src.universitas || src.owner_institution || src.institution || '').trim();
  const isUimOwned =
    typeof src.is_uim_owned === 'boolean'
      ? src.is_uim_owned
      : /universitas\s+islam\s+madura|\buim\b|pamekasan/i.test(`${universitas} ${penerbit} ${src.source_name || ''}`);

  const yearRaw = Number(src.tahun_terbit || src.tahun || src.year);
  const tahunTerbit = Number.isFinite(yearRaw) && yearRaw >= 1800 && yearRaw <= new Date().getFullYear() + 2 ? yearRaw : new Date().getFullYear();

  const recordId = String(
    src.id || raw.id || `ocr-${jenisKarya}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`
  );

  const subjekVal = String(src.subjek || src.subject || src.kategori || src.category || 'Umum').trim();
  const abstrakVal = String(src.abstrak || src.abstrak_id || src.sinopsis || src.abstract || '').trim();
  const nomorPanggilVal = String(src.nomor_panggil || src.no_panggil || src.call_number || '').trim();
  const isHidden = src.isHiddenInOpac === true || String(src.sembunyikan_opac || '').toLowerCase() === 'sembunyikan';
  const isPromoted = !(src.isPromoted === false || String(src.promosikan_beranda || '').toLowerCase() === 'jangan');

  const normalized = {
    ...src,
    id: recordId,
    judul,
    penulis: penulis || 'Anonim',
    penulis_utama: String(src.penulis_utama || penulis || 'Anonim').trim(),
    isbn,
    issn,
    isbn_issn: isbnIssn,
    doi,
    penerbit,
    tempat_terbit: String(src.tempat_terbit || (isUimOwned ? 'Pamekasan' : '')).trim(),
    edisi: String(src.edisi || src.edition || src.cetakan || '').trim(),
    kolasi: String(src.kolasi || src.deskripsi_fisik || '').trim(),
    deskripsi_fisik: String(src.kolasi || src.deskripsi_fisik || '').trim(),
    bahasa: String(src.bahasa || src.language || 'Indonesia').trim(),
    subjek: subjekVal,
    kategori: subjekVal,
    abstrak: abstrakVal,
    sinopsis: abstrakVal,
    abstrak_id: String(src.abstrak_id || abstrakVal).trim(),
    lokasi: String(src.lokasi || (jenisKarya === 'jurnal' ? 'Jurnal' : jenisKarya === 'artikel' ? 'Artikel' : jenisKarya === 'skripsi' ? 'Skripsi' : 'Umum')).trim(),
    tipe_koleksi: String(src.tipe_koleksi || (jenisKarya === 'skripsi' ? 'Skripsi' : jenisKarya === 'jurnal' ? 'Jurnal Nasional' : 'Umum')).trim(),
    nama_jurnal: namaJurnal,
    nama_prosiding: namaProsiding,
    universitas: universitas || (isUimOwned ? 'Universitas Islam Madura' : ''),
    owner_institution: universitas || (isUimOwned ? 'Universitas Islam Madura' : 'Referensi Eksternal'),
    tahun_terbit: tahunTerbit,
    tahun: tahunTerbit,
    lokasi_rak: String(src.lokasi_rak || '').trim(),
    sumber_perolehan: /hadiah|hibah/i.test(String(src.sumber_perolehan || '')) ? 'Hadiah/Hibah' : 'Beli',
    klasifikasi: String(src.klasifikasi || src.ddc || '').trim(),
    nomor_panggil: nomorPanggilVal,
    no_panggil: nomorPanggilVal,
    salin: isUimOwned && jenisKarya === 'buku' ? Math.max(1, Number(src.salin ?? src.total_eksemplar ?? 1) || 1) : Number(src.salin || 0),
    total_eksemplar: isUimOwned && jenisKarya === 'buku' ? Math.max(1, Number(src.total_eksemplar ?? src.salin ?? 1) || 1) : Number(src.total_eksemplar || 0),
    kode_eksemplar: String(src.kode_eksemplar || '').trim(),
    sembunyikan_opac: isHidden ? 'sembunyikan' : 'tunjukan',
    isHiddenInOpac: isHidden,
    promosikan_beranda: isPromoted ? 'promosikan' : 'jangan',
    isPromoted,
    is_uim_owned: Boolean(isUimOwned),
    ownership_status: isUimOwned ? 'uim_owned' : 'external_reference',
    jenis_karya: jenisKarya,
    status: 'published',
    source_name: String(src.source_name || src.source || 'API OCR').trim(),
    file_url: String(src.file_url || src.pdf_url || url || '').trim(),
    source_url: url,
    published_at: src.published_at || now,
    created_at: src.created_at || now,
    updated_at: now,
    _backendSynced: true
  };

  return { valid: true, record: normalized, jenis_karya: jenisKarya };
}

function collectionsSqliteApiPlugin() {
  let db = null;
  const getDb = () => {
    if (!db) db = openPortalSqlite();
    return db;
  };

  const attachMiddleware = (middlewares) => {
    middlewares.use('/api/collections', async (req, res, next) => {
      try {
        const conn = getDb();
        const urlObj = new URL(req.url || '/', 'http://localhost');
        const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
        const method = (req.method || 'GET').toUpperCase();
        const now = new Date().toISOString();

        if (method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
          res.end();
          return;
        }

        if (method === 'GET' && pathname === '/health') {
          const b = conn.prepare('SELECT COUNT(*) AS c FROM books').get().c;
          const j = conn.prepare('SELECT COUNT(*) AS c FROM academic_journals').get().c;
          const s = conn.prepare("SELECT COUNT(*) AS c FROM data_staging WHERE status = 'pending'").get().c;
          return sendJson(res, 200, { ok: true, database: 'sqlite', counts: { books: b, academic_journals: j, pending_staging: s } });
        }

        if (method === 'GET' && pathname === '/books') {
          const rows = conn.prepare('SELECT data_json FROM books ORDER BY updated_at DESC').all();
          const items = rows.map((r) => JSON.parse(r.data_json));
          return sendJson(res, 200, { ok: true, items });
        }

        if (method === 'POST' && pathname === '/books/batch') {
          const body = await readJsonBody(req);
          const items = Array.isArray(body.items) ? body.items : [];
          const stmt = conn.prepare(`
            INSERT INTO books (id, judul, penulis, jenis_karya, is_uim_owned, status, updated_at, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              judul = excluded.judul,
              penulis = excluded.penulis,
              jenis_karya = excluded.jenis_karya,
              is_uim_owned = excluded.is_uim_owned,
              status = excluded.status,
              updated_at = excluded.updated_at,
              data_json = excluded.data_json
          `);
          conn.exec('BEGIN');
          try {
            for (const item of items) {
              if (!item || !item.id) continue;
              stmt.run(
                String(item.id),
                String(item.judul || 'Tanpa Judul'),
                String(item.penulis || ''),
                String(item.jenis_karya || 'buku'),
                item.is_uim_owned ? 1 : 0,
                String(item.status || 'published'),
                String(item.updatedAt || item.updated_at || now),
                JSON.stringify(item)
              );
            }
            conn.exec('COMMIT');
          } catch (e) {
            conn.exec('ROLLBACK');
            throw e;
          }
          return sendJson(res, 200, { ok: true, saved: items.length });
        }

        if (method === 'PUT' && pathname.startsWith('/books/')) {
          const bookId = decodeURIComponent(pathname.slice('/books/'.length));
          const item = await readJsonBody(req);
          item.id = bookId;
          conn.prepare(`
            INSERT INTO books (id, judul, penulis, jenis_karya, is_uim_owned, status, updated_at, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              judul = excluded.judul, penulis = excluded.penulis, jenis_karya = excluded.jenis_karya,
              is_uim_owned = excluded.is_uim_owned, status = excluded.status,
              updated_at = excluded.updated_at, data_json = excluded.data_json
          `).run(
            String(bookId),
            String(item.judul || 'Tanpa Judul'),
            String(item.penulis || ''),
            String(item.jenis_karya || 'buku'),
            item.is_uim_owned ? 1 : 0,
            String(item.status || 'published'),
            String(item.updatedAt || item.updated_at || now),
            JSON.stringify(item)
          );
          return sendJson(res, 200, { ok: true, saved: 1 });
        }

        if (method === 'DELETE' && pathname === '/books') {
          const body = await readJsonBody(req);
          const ids = (Array.isArray(body.ids) ? body.ids : []).map((i) => String(i || '').trim()).filter(Boolean);
          if (ids.length === 0) return sendJson(res, 200, { ok: true, deleted: 0 });
          const ph = ids.map(() => '?').join(',');
          const info = conn.prepare(`DELETE FROM books WHERE id IN (${ph})`).run(...ids);
          return sendJson(res, 200, { ok: true, deleted: info.changes });
        }

        if (method === 'GET' && pathname === '/journals') {
          const status = urlObj.searchParams.get('status');
          const rows = status
            ? conn.prepare('SELECT data_json FROM academic_journals WHERE status = ? ORDER BY updated_at DESC').all(status)
            : conn.prepare('SELECT data_json FROM academic_journals ORDER BY updated_at DESC').all();
          const items = rows.map((r) => JSON.parse(r.data_json));
          return sendJson(res, 200, { ok: true, items });
        }

        if (method === 'POST' && pathname === '/journals/batch') {
          const body = await readJsonBody(req);
          const items = Array.isArray(body.items) ? body.items : [];
          const stmt = conn.prepare(`
            INSERT INTO academic_journals (id, judul, penulis, jenis_karya, status, is_uim_owned, updated_at, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              judul = excluded.judul,
              penulis = excluded.penulis,
              jenis_karya = excluded.jenis_karya,
              status = excluded.status,
              is_uim_owned = excluded.is_uim_owned,
              updated_at = excluded.updated_at,
              data_json = excluded.data_json
          `);
          conn.exec('BEGIN');
          try {
            for (const item of items) {
              if (!item || !item.id) continue;
              stmt.run(
                String(item.id),
                String(item.judul || 'Tanpa Judul'),
                String(item.penulis || item.penulis_utama || ''),
                String(item.jenis_karya || 'jurnal'),
                String(item.status || 'published'),
                item.is_uim_owned ? 1 : 0,
                String(item.updatedAt || item.updated_at || item.published_at || now),
                JSON.stringify(item)
              );
            }
            conn.exec('COMMIT');
          } catch (e) {
            conn.exec('ROLLBACK');
            throw e;
          }
          return sendJson(res, 200, { ok: true, saved: items.length });
        }

        if (method === 'PATCH' && pathname.startsWith('/journals/') && pathname.endsWith('/status')) {
          const jId = decodeURIComponent(pathname.slice('/journals/'.length, -'/status'.length));
          const body = await readJsonBody(req);
          const row = conn.prepare('SELECT data_json FROM academic_journals WHERE id = ?').get(jId);
          if (!row) return sendJson(res, 404, { ok: false, detail: 'Not found' });
          const item = JSON.parse(row.data_json);
          item.status = body.status || item.status;
          item.catatan_pustakawan = body.catatan_pustakawan || '';
          item.published_at = item.status === 'published' ? (item.published_at || now) : null;
          item.updated_at = now;
          conn.prepare('UPDATE academic_journals SET status = ?, updated_at = ?, data_json = ? WHERE id = ?')
            .run(item.status, now, JSON.stringify(item), jId);
          return sendJson(res, 200, { ok: true, item });
        }

        if (method === 'POST' && pathname.startsWith('/journals/') && pathname.endsWith('/metric')) {
          const jId = decodeURIComponent(pathname.slice('/journals/'.length, -'/metric'.length));
          const body = await readJsonBody(req);
          if (body.field !== 'view_count' && body.field !== 'download_count') {
            return sendJson(res, 400, { ok: false });
          }
          const row = conn.prepare('SELECT data_json FROM academic_journals WHERE id = ?').get(jId);
          if (!row) return sendJson(res, 404, { ok: false });
          const item = JSON.parse(row.data_json);
          item[body.field] = Number(item[body.field] || 0) + 1;
          conn.prepare('UPDATE academic_journals SET data_json = ? WHERE id = ?').run(JSON.stringify(item), jId);
          return sendJson(res, 200, { ok: true, item });
        }

        if (method === 'DELETE' && pathname === '/journals') {
          const body = await readJsonBody(req);
          const ids = (Array.isArray(body.ids) ? body.ids : []).map((i) => String(i || '').trim()).filter(Boolean);
          if (ids.length === 0) return sendJson(res, 200, { ok: true, deleted: 0 });
          const ph = ids.map(() => '?').join(',');
          const info = conn.prepare(`DELETE FROM academic_journals WHERE id IN (${ph})`).run(...ids);
          return sendJson(res, 200, { ok: true, deleted: info.changes });
        }

        if (method === 'DELETE' && pathname.startsWith('/journals/')) {
          const jId = decodeURIComponent(pathname.slice('/journals/'.length));
          const info = conn.prepare('DELETE FROM academic_journals WHERE id = ?').run(jId);
          return sendJson(res, 200, { ok: true, deleted: info.changes });
        }

        if (method === 'GET' && pathname === '/staging') {
          const status = urlObj.searchParams.get('status');
          const rows = status
            ? conn.prepare('SELECT * FROM data_staging WHERE status = ? ORDER BY created_at DESC').all(status)
            : conn.prepare('SELECT * FROM data_staging ORDER BY created_at DESC').all();
          const items = rows.map((r) => ({
            id: r.id,
            sumber: r.sumber,
            status: r.status,
            status_verifikasi: r.status_verifikasi,
            catatan_kurasi: r.catatan_kurasi,
            created_at: r.created_at,
            verified_at: r.verified_at,
            metadata: JSON.parse(r.metadata_json || '{}'),
            raw_json: r.raw_json ? JSON.parse(r.raw_json) : null
          }));
          return sendJson(res, 200, { ok: true, items });
        }

        if (method === 'POST' && pathname === '/staging/batch') {
          const body = await readJsonBody(req);
          const items = Array.isArray(body.items) ? body.items : [];
          const stmt = conn.prepare(`
            INSERT INTO data_staging (id, sumber, status, status_verifikasi, catatan_kurasi, created_at, verified_at, metadata_json, raw_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              sumber = excluded.sumber, status = excluded.status, status_verifikasi = excluded.status_verifikasi,
              catatan_kurasi = excluded.catatan_kurasi, verified_at = excluded.verified_at,
              metadata_json = excluded.metadata_json, raw_json = excluded.raw_json
          `);
          conn.exec('BEGIN');
          try {
            for (const rec of items) {
              if (!rec || !rec.id) continue;
              const status = String(rec.status || rec.status_verifikasi || 'pending');
              stmt.run(
                String(rec.id),
                String(rec.sumber || 'crawling'),
                status,
                String(rec.status_verifikasi || status),
                String(rec.catatan_kurasi || ''),
                String(rec.created_at || now),
                rec.verified_at ? String(rec.verified_at) : null,
                JSON.stringify(rec.metadata || {}),
                rec.raw_json != null ? JSON.stringify(rec.raw_json) : null
              );
            }
            conn.exec('COMMIT');
          } catch (e) {
            conn.exec('ROLLBACK');
            throw e;
          }
          return sendJson(res, 200, { ok: true, saved: items.length });
        }

        if (method === 'DELETE' && pathname === '/staging') {
          const body = await readJsonBody(req);
          const ids = (Array.isArray(body.ids) ? body.ids : []).map((i) => String(i || '').trim()).filter(Boolean);
          if (ids.length === 0) return sendJson(res, 200, { ok: true, deleted: 0 });
          const ph = ids.map(() => '?').join(',');
          const info = conn.prepare(`DELETE FROM data_staging WHERE id IN (${ph})`).run(...ids);
          return sendJson(res, 200, { ok: true, deleted: info.changes });
        }

        if (method === 'POST' && pathname.startsWith('/staging/') && (pathname.endsWith('/approve') || pathname.endsWith('/reject'))) {
          const isApprove = pathname.endsWith('/approve');
          const sId = decodeURIComponent(
            pathname.slice('/staging/'.length, isApprove ? -'/approve'.length : -'/reject'.length)
          );
          const body = await readJsonBody(req);
          const newStatus = isApprove ? 'approved' : 'rejected';
          const row = conn.prepare('SELECT metadata_json FROM data_staging WHERE id = ?').get(sId);
          if (!row) return sendJson(res, 200, { ok: false });
          const metaJson = body.metadata ? JSON.stringify(body.metadata) : row.metadata_json;
          conn.prepare('UPDATE data_staging SET status = ?, status_verifikasi = ?, catatan_kurasi = ?, verified_at = ?, metadata_json = ? WHERE id = ?')
            .run(newStatus, newStatus, body.catatan_kurasi || '', now, metaJson, sId);
          return sendJson(res, 200, { ok: true });
        }

        if (method === 'GET' && pathname.startsWith('/store/')) {
          const colName = decodeURIComponent(pathname.slice('/store/'.length));
          const rows = conn.prepare('SELECT data_json FROM portal_records WHERE collection = ? ORDER BY updated_at DESC').all(colName);
          return sendJson(res, 200, { ok: true, items: rows.map((r) => JSON.parse(r.data_json)) });
        }

        if (method === 'POST' && pathname.startsWith('/store/') && pathname.endsWith('/batch')) {
          const colName = decodeURIComponent(pathname.slice('/store/'.length, -'/batch'.length));
          const body = await readJsonBody(req);
          const items = Array.isArray(body.items) ? body.items : [];
          const stmt = conn.prepare(`
            INSERT INTO portal_records (collection, id, updated_at, data_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET
              updated_at = excluded.updated_at,
              data_json = excluded.data_json
          `);
          conn.exec('BEGIN');
          try {
            for (const item of items) {
              if (!item || !item.id) continue;
              stmt.run(
                colName,
                String(item.id),
                String(item.updatedAt || item.updated_at || item.createdAt || item.created_at || now),
                JSON.stringify(item)
              );
            }
            conn.exec('COMMIT');
          } catch (e) {
            conn.exec('ROLLBACK');
            throw e;
          }
          return sendJson(res, 200, { ok: true, saved: items.length });
        }

        if (method === 'DELETE' && pathname.startsWith('/store/')) {
          const colName = decodeURIComponent(pathname.slice('/store/'.length));
          const body = await readJsonBody(req);
          const ids = (Array.isArray(body.ids) ? body.ids : []).map((i) => String(i || '').trim()).filter(Boolean);
          if (ids.length === 0) return sendJson(res, 200, { ok: true, deleted: 0 });
          const ph = ids.map(() => '?').join(',');
          const info = conn.prepare(`DELETE FROM portal_records WHERE collection = ? AND id IN (${ph})`).run(colName, ...ids);
          return sendJson(res, 200, { ok: true, deleted: info.changes });
        }

        if (method === 'GET' && pathname.startsWith('/covers/')) {
          const filename = path.basename(decodeURIComponent(pathname.slice('/covers/'.length)));
          if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
            res.statusCode = 400;
            res.end('Invalid filename');
            return;
          }
          const fullPath = path.join(COVERS_DIR_PATH, filename);
          if (!fs.existsSync(fullPath)) {
            res.statusCode = 404;
            res.end('Cover not found');
            return;
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', getContentTypeByExt(filename));
          res.setHeader('Cache-Control', 'public, max-age=31536000');
          res.setHeader('Access-Control-Allow-Origin', '*');
          fs.createReadStream(fullPath).pipe(res);
          return;
        }

        if (method === 'POST' && pathname === '/covers/cache') {
          const body = await readJsonBody(req);
          const urls = Array.isArray(body?.urls)
            ? body.urls
            : body?.url
            ? [body.url]
            : [];
          fs.mkdirSync(COVERS_DIR_PATH, { recursive: true });
          const results = {};

          for (const rawUrl of urls) {
            const urlStr = String(rawUrl || '').trim();
            if (!urlStr) continue;
            if (urlStr.startsWith('/api/collections/covers/') || urlStr.startsWith('data:image/')) {
              results[urlStr] = urlStr;
              continue;
            }
            let parsed;
            try {
              parsed = new URL(urlStr);
            } catch {
              continue;
            }
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 10000);
            try {
              const imgRes = await fetch(parsed.toString(), {
                method: 'GET',
                headers: { Accept: 'image/*,*/*;q=0.8' },
                signal: controller.signal
              });
              if (!imgRes.ok) continue;
              const contentType = imgRes.headers.get('content-type') || '';
              const buf = Buffer.from(await imgRes.arrayBuffer());
              if (buf.length < 64 || buf.length > 5 * 1024 * 1024) continue;
              if (contentType && !contentType.toLowerCase().startsWith('image/') && !contentType.toLowerCase().includes('octet-stream')) {
                continue;
              }
              const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
              const ext = inferImageExtension(contentType, urlStr);
              const fileName = `cov_${hash}.${ext}`;
              const destPath = path.join(COVERS_DIR_PATH, fileName);
              if (!fs.existsSync(destPath)) {
                fs.writeFileSync(destPath, buf);
              }
              results[urlStr] = `/api/collections/covers/${fileName}`;
            } catch {
              // Abaikan bila sumber gambar sedang offline; biar fallback UI menangani bersih
            } finally {
              clearTimeout(timer);
            }
          }

          const singleLocal = body?.url ? results[String(body.url).trim()] || null : null;
          return sendJson(res, 200, { ok: true, localUrl: singleLocal, results });
        }

        if (method === 'POST' && pathname === '/ocr/fetch') {
          const body = await readJsonBody(req);
          const rawTargetUrl = String(body?.url || '').trim();
          let parsedUrl;
          try {
            parsedUrl = new URL(rawTargetUrl);
          } catch {
            return sendJson(res, 400, { ok: false, error: 'URL endpoint API OCR tidak valid.' });
          }
          if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
            return sendJson(res, 400, { ok: false, error: 'Endpoint OCR harus menggunakan protokol http:// atau https://.' });
          }
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          try {
            const upstream = await fetch(parsedUrl.toString(), {
              method: 'GET',
              headers: { Accept: 'application/json, text/plain, */*' },
              signal: controller.signal
            });
            const rawText = await upstream.text();
            if (!upstream.ok) {
              return sendJson(res, upstream.status, {
                ok: false,
                status: upstream.status,
                error: `Server OCR merespons HTTP ${upstream.status}`,
                rawText
              });
            }
            let data = null;
            try {
              data = JSON.parse(rawText);
            } catch {
              data = { raw_text: rawText };
            }
            return sendJson(res, 200, { ok: true, status: upstream.status, data, rawText });
          } catch (err) {
            const detail = err?.cause?.code || err?.message || 'Endpoint tidak merespons';
            return sendJson(res, 502, {
              ok: false,
              error: `Endpoint API OCR tidak aktif atau tidak dapat dijangkau (${detail}).`
            });
          } finally {
            clearTimeout(timer);
          }
        }

        if (method === 'GET' && pathname === '/ocr/inbox') {
          const rows = conn
            .prepare("SELECT * FROM data_staging WHERE sumber = 'ocr' AND status = 'pending' ORDER BY created_at DESC")
            .all();
          const items = rows.map((r) => ({
            id: r.id,
            sumber: r.sumber,
            status: r.status,
            status_verifikasi: r.status_verifikasi,
            catatan_kurasi: r.catatan_kurasi,
            created_at: r.created_at,
            verified_at: r.verified_at,
            metadata: JSON.parse(r.metadata_json || '{}'),
            raw_json: r.raw_json ? JSON.parse(r.raw_json) : null
          }));
          return sendJson(res, 200, { ok: true, items });
        }

        if (method === 'POST' && pathname === '/ocr/ingest') {
          const body = await readJsonBody(req);
          const stageOnly = Boolean(body?.stage_only === true || body?.auto_route === false);
          const rawList = Array.isArray(body)
            ? body
            : Array.isArray(body?.items)
            ? body.items
            : Array.isArray(body?.data)
            ? body.data
            : Array.isArray(body?.results)
            ? body.results
            : Array.isArray(body?.records)
            ? body.records
            : [body?.metadata || body?.data || body].filter((x) => x && typeof x === 'object');

          const bookStmt = conn.prepare(`
            INSERT INTO books (id, judul, penulis, jenis_karya, is_uim_owned, status, updated_at, data_json)
            VALUES (?, ?, ?, 'buku', ?, 'published', ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              judul = excluded.judul, penulis = excluded.penulis, is_uim_owned = excluded.is_uim_owned,
              status = excluded.status, updated_at = excluded.updated_at, data_json = excluded.data_json
          `);
          const journalStmt = conn.prepare(`
            INSERT INTO academic_journals (id, judul, penulis, jenis_karya, status, is_uim_owned, updated_at, data_json)
            VALUES (?, ?, ?, ?, 'published', ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              judul = excluded.judul, penulis = excluded.penulis, jenis_karya = excluded.jenis_karya,
              status = excluded.status, is_uim_owned = excluded.is_uim_owned,
              updated_at = excluded.updated_at, data_json = excluded.data_json
          `);
          const stagingStmt = conn.prepare(`
            INSERT INTO data_staging (id, sumber, status, status_verifikasi, catatan_kurasi, created_at, verified_at, metadata_json, raw_json)
            VALUES (?, 'ocr', 'pending', 'pending', ?, ?, NULL, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              catatan_kurasi = excluded.catatan_kurasi,
              metadata_json = excluded.metadata_json,
              raw_json = excluded.raw_json
          `);

          const counts = { buku: 0, jurnal: 0, artikel: 0, skripsi: 0, staging: 0 };
          const idsByTarget = { books: [], academic_journals: [], staging: [] };
          const removedInvalid = [];
          const routedItems = [];

          conn.exec('BEGIN');
          try {
            rawList.forEach((entry, idx) => {
              const check = classifyAndNormalizeOcrEntry(entry, idx, now);
              if (!check.valid) {
                removedInvalid.push({
                  index: idx,
                  judul: String(entry?.judul || entry?.title || `Entri #${idx + 1}`),
                  reason: check.reason
                });
                return;
              }
              const rec = check.record;
              if (!stageOnly && check.jenis_karya === 'buku') {
                bookStmt.run(rec.id, rec.judul, rec.penulis, rec.is_uim_owned ? 1 : 0, now, JSON.stringify(rec));
                counts.buku += 1;
                idsByTarget.books.push(rec.id);
                routedItems.push({ id: rec.id, judul: rec.judul, target: 'books', jenis_karya: 'buku' });
              } else if (!stageOnly && (check.jenis_karya === 'jurnal' || check.jenis_karya === 'artikel' || check.jenis_karya === 'skripsi')) {
                journalStmt.run(rec.id, rec.judul, rec.penulis, check.jenis_karya, rec.is_uim_owned ? 1 : 0, now, JSON.stringify(rec));
                counts[check.jenis_karya] += 1;
                idsByTarget.academic_journals.push(rec.id);
                routedItems.push({ id: rec.id, judul: rec.judul, target: 'academic_journals', jenis_karya: check.jenis_karya });
              } else {
                const stgId = rec.id.startsWith('stg-') ? rec.id : `stg-${rec.id}`;
                stagingStmt.run(
                  stgId,
                  String(entry?.catatan_kurasi || body?.catatan || 'Diterima melalui API Push OCR'),
                  now,
                  JSON.stringify(rec),
                  JSON.stringify(entry?.raw_json || entry)
                );
                counts.staging += 1;
                idsByTarget.staging.push(stgId);
                routedItems.push({ id: stgId, judul: rec.judul, target: 'data_staging', jenis_karya: rec.jenis_karya });
              }
            });
            conn.exec('COMMIT');
          } catch (e) {
            conn.exec('ROLLBACK');
            throw e;
          }
          const savedTotal = counts.buku + counts.jurnal + counts.artikel + counts.skripsi + counts.staging;
          const flatIds = [...idsByTarget.books, ...idsByTarget.academic_journals, ...idsByTarget.staging];
          return sendJson(res, 200, {
            ok: true,
            saved: savedTotal,
            counts,
            ids: flatIds,
            routed_ids: idsByTarget,
            routed: routedItems,
            removed_invalid: removedInvalid
          });
        }

        if (method === 'DELETE' && pathname === '/reset') {
          const b = conn.prepare('DELETE FROM books').run().changes;
          const j = conn.prepare('DELETE FROM academic_journals').run().changes;
          const s = conn.prepare('DELETE FROM data_staging').run().changes;
          const p = conn.prepare('DELETE FROM portal_records').run().changes;
          return sendJson(res, 200, { ok: true, deleted: { books: b, academic_journals: j, data_staging: s, portal_records: p } });
        }

        next();
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err?.message || 'SQLite middleware error' });
      }
    });
  };

  return {
    name: 'uim-collections-sqlite-api',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    }
  };
}

export default defineConfig({
  // Server lokal
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/recommend': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true
      }
    }
  },

  plugins: [
    collectionsSqliteApiPlugin(),
    react(),

    // Progressive Web App
    VitePWA({
      registerType: 'autoUpdate',

      includeAssets: [
        'favicon.ico',
        'apple-touch-icon.png',
        'robots.txt'
      ],

      manifest: {
        name: 'Perpustakaan Universitas Islam Madura - Digilib UIM',
        short_name: 'Digilib UIM',
        description:
          'Portal Perpustakaan Digital UIM Madura dengan Sistem Rekomendasi Cerdas & PWA Offline',
        theme_color: '#047857',
        background_color: '#064e3b',
        display: 'standalone',
        start_url: '/',

        icons: [
          {
            src: '/icons/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/icons/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: '/icons/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },

      // Konfigurasi caching PWA
      workbox: {
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        globPatterns: [
          '**/*.{js,css,html,ico,png,svg,webp,woff2}'
        ],

        runtimeCaching: [
          {
            // Cache layanan Google dan Firebase
            urlPattern: /^https:\/\/.*googleapis\.com\/.*$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-data-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /\/api\/collections\/covers\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'local-library-covers',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'book-cover-images',
              expiration: {
                maxEntries: 150,
                maxAgeSeconds: 60 * 60 * 24 * 7
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365
              }
            }
          }
        ]
      }
    })
  ],

  // Optimasi pembagian JavaScript
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const cleanId = id.replace(/\\/g, '/');
          if (!cleanId.includes('/node_modules/')) {
            return;
          }

          // React Core
          if (
            cleanId.includes('/react/') ||
            cleanId.includes('/react-dom/') ||
            cleanId.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }

          // Firebase SDK
          if (cleanId.includes('/firebase/') || cleanId.includes('/@firebase/')) {
            return 'vendor-firebase';
          }

          // Icons
          if (cleanId.includes('/lucide-react/')) {
            return 'vendor-icons';
          }
        }
      }
    },

    // Batas peringatan ukuran chunk
    chunkSizeWarningLimit: 500
  }
});
