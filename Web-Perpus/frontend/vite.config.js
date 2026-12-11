
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SQLITE_DB_PATH = path.resolve(__dirname, '../backend/library_portal.db');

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
  res.end(JSON.stringify(payload));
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
