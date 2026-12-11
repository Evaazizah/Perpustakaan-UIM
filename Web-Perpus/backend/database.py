"""
SQLite Persistence Layer for Web-Perpus (Books, Academic Journals, Data Staging).
Provides a durable server-side database when running with FastAPI, complementing
Cloud Firestore and browser IndexedDB.
"""

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "library_portal.db")


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_connection():
    conn = sqlite3.connect(DB_PATH, timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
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
            """
        )


def _safe_json_loads(raw: Optional[str], fallback: Any = None) -> Any:
    if not raw:
        return fallback
    try:
        return json.loads(raw)
    except Exception:
        return fallback


def list_books() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT data_json FROM books ORDER BY updated_at DESC").fetchall()
        result = []
        for r in rows:
            parsed = _safe_json_loads(r["data_json"])
            if isinstance(parsed, dict):
                result.append(parsed)
        return result


def upsert_books_batch(items: List[Dict[str, Any]]) -> int:
    if not items:
        return 0
    now = _utc_now_iso()
    with get_connection() as conn:
        for item in items:
            if not isinstance(item, dict) or not item.get("id"):
                continue
            item_id = str(item["id"])
            updated_at = str(item.get("updatedAt") or item.get("updated_at") or now)
            conn.execute(
                """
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
                """,
                (
                    item_id,
                    str(item.get("judul") or "Tanpa Judul"),
                    str(item.get("penulis") or ""),
                    str(item.get("jenis_karya") or "buku"),
                    1 if item.get("is_uim_owned") else 0,
                    str(item.get("status") or "published"),
                    updated_at,
                    json.dumps(item, ensure_ascii=False),
                ),
            )
    return len(items)


def delete_books_by_ids(ids: List[str]) -> int:
    clean_ids = [str(i).strip() for i in ids if str(i).strip()]
    if not clean_ids:
        return 0
    placeholders = ",".join("?" for _ in clean_ids)
    with get_connection() as conn:
        cur = conn.execute(f"DELETE FROM books WHERE id IN ({placeholders})", clean_ids)
        return cur.rowcount


def list_journals(status: Optional[str] = None) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        if status:
            rows = conn.execute(
                "SELECT data_json FROM academic_journals WHERE status = ? ORDER BY updated_at DESC",
                (status,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT data_json FROM academic_journals ORDER BY updated_at DESC"
            ).fetchall()
        result = []
        for r in rows:
            parsed = _safe_json_loads(r["data_json"])
            if isinstance(parsed, dict):
                result.append(parsed)
        return result


def upsert_journals_batch(items: List[Dict[str, Any]]) -> int:
    if not items:
        return 0
    now = _utc_now_iso()
    with get_connection() as conn:
        for item in items:
            if not isinstance(item, dict) or not item.get("id"):
                continue
            item_id = str(item["id"])
            updated_at = str(item.get("updatedAt") or item.get("updated_at") or item.get("published_at") or now)
            conn.execute(
                """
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
                """,
                (
                    item_id,
                    str(item.get("judul") or "Tanpa Judul"),
                    str(item.get("penulis") or item.get("penulis_utama") or ""),
                    str(item.get("jenis_karya") or "jurnal"),
                    str(item.get("status") or "published"),
                    1 if item.get("is_uim_owned") else 0,
                    updated_at,
                    json.dumps(item, ensure_ascii=False),
                ),
            )
    return len(items)


def update_journal_status_db(journal_id: str, new_status: str, catatan: str = "") -> Optional[Dict[str, Any]]:
    now = _utc_now_iso()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT data_json FROM academic_journals WHERE id = ?", (str(journal_id),)
        ).fetchone()
        if not row:
            return None
        item = _safe_json_loads(row["data_json"], {})
        item["status"] = new_status
        item["catatan_pustakawan"] = catatan or ""
        if new_status == "published":
            item["published_at"] = item.get("published_at") or now
        else:
            item["published_at"] = None
        item["updated_at"] = now
        conn.execute(
            "UPDATE academic_journals SET status = ?, updated_at = ?, data_json = ? WHERE id = ?",
            (new_status, now, json.dumps(item, ensure_ascii=False), str(journal_id)),
        )
        return item


def increment_journal_metric_db(journal_id: str, field: str) -> Optional[Dict[str, Any]]:
    if field not in ("view_count", "download_count"):
        return None
    with get_connection() as conn:
        row = conn.execute(
            "SELECT data_json FROM academic_journals WHERE id = ?", (str(journal_id),)
        ).fetchone()
        if not row:
            return None
        item = _safe_json_loads(row["data_json"], {})
        item[field] = int(item.get(field) or 0) + 1
        conn.execute(
            "UPDATE academic_journals SET data_json = ? WHERE id = ?",
            (json.dumps(item, ensure_ascii=False), str(journal_id)),
        )
        return item


def delete_journal_by_id(journal_id: str) -> int:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM academic_journals WHERE id = ?", (str(journal_id),))
        return cur.rowcount


def delete_journals_by_ids(ids: List[str]) -> int:
    clean_ids = [str(i).strip() for i in ids if str(i).strip()]
    if not clean_ids:
        return 0
    placeholders = ",".join("?" for _ in clean_ids)
    with get_connection() as conn:
        cur = conn.execute(f"DELETE FROM academic_journals WHERE id IN ({placeholders})", clean_ids)
        return cur.rowcount


def delete_staging_by_ids(ids: List[str]) -> int:
    clean_ids = [str(i).strip() for i in ids if str(i).strip()]
    if not clean_ids:
        return 0
    placeholders = ",".join("?" for _ in clean_ids)
    with get_connection() as conn:
        cur = conn.execute(f"DELETE FROM data_staging WHERE id IN ({placeholders})", clean_ids)
        return cur.rowcount


def list_staging(status: Optional[str] = None) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        if status:
            rows = conn.execute(
                "SELECT * FROM data_staging WHERE status = ? ORDER BY created_at DESC",
                (status,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM data_staging ORDER BY created_at DESC"
            ).fetchall()
        result = []
        for r in rows:
            result.append(
                {
                    "id": r["id"],
                    "sumber": r["sumber"],
                    "status": r["status"],
                    "status_verifikasi": r["status_verifikasi"],
                    "catatan_kurasi": r["catatan_kurasi"],
                    "created_at": r["created_at"],
                    "verified_at": r["verified_at"],
                    "metadata": _safe_json_loads(r["metadata_json"], {}),
                    "raw_json": _safe_json_loads(r["raw_json"], None),
                }
            )
        return result


def upsert_staging_batch(records: List[Dict[str, Any]]) -> int:
    if not records:
        return 0
    now = _utc_now_iso()
    with get_connection() as conn:
        for rec in records:
            if not isinstance(rec, dict) or not rec.get("id"):
                continue
            rec_id = str(rec["id"])
            created_at = str(rec.get("created_at") or now)
            status = str(rec.get("status") or rec.get("status_verifikasi") or "pending")
            status_verif = str(rec.get("status_verifikasi") or status)
            conn.execute(
                """
                INSERT INTO data_staging (
                    id, sumber, status, status_verifikasi, catatan_kurasi,
                    created_at, verified_at, metadata_json, raw_json
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    sumber = excluded.sumber,
                    status = excluded.status,
                    status_verifikasi = excluded.status_verifikasi,
                    catatan_kurasi = excluded.catatan_kurasi,
                    verified_at = excluded.verified_at,
                    metadata_json = excluded.metadata_json,
                    raw_json = excluded.raw_json
                """,
                (
                    rec_id,
                    str(rec.get("sumber") or "crawling"),
                    status,
                    status_verif,
                    str(rec.get("catatan_kurasi") or ""),
                    created_at,
                    rec.get("verified_at"),
                    json.dumps(rec.get("metadata") or {}, ensure_ascii=False),
                    json.dumps(rec.get("raw_json"), ensure_ascii=False)
                    if rec.get("raw_json") is not None
                    else None,
                ),
            )
    return len(records)


def update_staging_status_db(
    staging_id: str,
    new_status: str,
    catatan_kurasi: str = "",
    metadata: Optional[Dict[str, Any]] = None,
) -> bool:
    now = _utc_now_iso()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, metadata_json FROM data_staging WHERE id = ?", (str(staging_id),)
        ).fetchone()
        if not row:
            return False
        meta_json = (
            json.dumps(metadata, ensure_ascii=False)
            if metadata is not None
            else row["metadata_json"]
        )
        conn.execute(
            """
            UPDATE data_staging
            SET status = ?, status_verifikasi = ?, catatan_kurasi = ?, verified_at = ?, metadata_json = ?
            WHERE id = ?
            """,
            (new_status, new_status, catatan_kurasi, now, meta_json, str(staging_id)),
        )
        return True


def list_store_records(collection_name: str) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT data_json FROM portal_records WHERE collection = ? ORDER BY updated_at DESC",
            (str(collection_name),),
        ).fetchall()
        result = []
        for r in rows:
            parsed = _safe_json_loads(r["data_json"])
            if isinstance(parsed, dict):
                result.append(parsed)
        return result


def upsert_store_records_batch(collection_name: str, items: List[Dict[str, Any]]) -> int:
    if not items:
        return 0
    now = _utc_now_iso()
    with get_connection() as conn:
        for item in items:
            if not isinstance(item, dict) or not item.get("id"):
                continue
            updated_at = str(
                item.get("updatedAt")
                or item.get("updated_at")
                or item.get("createdAt")
                or item.get("created_at")
                or now
            )
            conn.execute(
                """
                INSERT INTO portal_records (collection, id, updated_at, data_json)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET
                    updated_at = excluded.updated_at,
                    data_json = excluded.data_json
                """,
                (str(collection_name), str(item["id"]), updated_at, json.dumps(item, ensure_ascii=False)),
            )
    return len(items)


def delete_store_records_by_ids(collection_name: str, ids: List[str]) -> int:
    clean_ids = [str(i).strip() for i in ids if str(i).strip()]
    if not clean_ids:
        return 0
    placeholders = ",".join("?" for _ in clean_ids)
    with get_connection() as conn:
        cur = conn.execute(
            f"DELETE FROM portal_records WHERE collection = ? AND id IN ({placeholders})",
            [str(collection_name), *clean_ids],
        )
        return cur.rowcount


def reset_all_collections_db() -> Dict[str, int]:
    with get_connection() as conn:
        b = conn.execute("DELETE FROM books").rowcount
        j = conn.execute("DELETE FROM academic_journals").rowcount
        s = conn.execute("DELETE FROM data_staging").rowcount
        p = conn.execute("DELETE FROM portal_records").rowcount
        return {"books": b, "academic_journals": j, "data_staging": s, "portal_records": p}


def get_db_counts() -> Dict[str, int]:
    with get_connection() as conn:
        b = conn.execute("SELECT COUNT(*) FROM books").fetchone()[0]
        j = conn.execute("SELECT COUNT(*) FROM academic_journals").fetchone()[0]
        s = conn.execute("SELECT COUNT(*) FROM data_staging WHERE status = 'pending'").fetchone()[0]
        return {"books": b, "academic_journals": j, "pending_staging": s}
