"""
Backend Microservice API: Item-Based Collaborative Filtering & Collection Persistence
Dibuat menggunakan FastAPI, SQLite, & Pandas / NumPy / Scikit-Learn
"""

from contextlib import asynccontextmanager
import hashlib
import json
import os
import re
import uuid
from urllib.parse import urlparse
import urllib.request
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Any, Dict, List, Optional

try:
    import numpy as np
    import pandas as pd
    from sklearn.metrics.pairwise import cosine_similarity
    HAS_ML_LIBS = True
except ImportError:
    np = None
    pd = None
    cosine_similarity = None
    HAS_ML_LIBS = False

from database import (
    delete_books_by_ids,
    delete_journal_by_id,
    delete_journals_by_ids,
    delete_staging_by_ids,
    delete_store_records_by_ids,
    get_db_counts,
    increment_journal_metric_db,
    init_db,
    list_books,
    list_journals,
    list_staging,
    list_store_records,
    reset_all_collections_db,
    update_journal_status_db,
    update_staging_status_db,
    upsert_books_batch,
    upsert_journals_batch,
    upsert_staging_batch,
    upsert_store_records_batch,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Library Recommendation & Persistence API",
    description="Microservice untuk IBCF Collaborative Filtering & Basis Data Koleksi Perpustakaan UIM",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Model Data Input Rating
class RatingItem(BaseModel):
    id_user: str
    id_buku: int
    nilai_rating: float

class RecommendationRequest(BaseModel):
    user_id: str
    top_n: Optional[int] = 5
    ratings_data: List[RatingItem]

class RecommendedBook(BaseModel):
    id_buku: int
    predicted_score: float
    reason: str

@app.get("/")
def read_root():
    return {
        "status": "online",
        "service": "Item-Based Collaborative Filtering API",
        "algorithm": "Cosine Similarity with Weighted Average"
    }

@app.post("/recommend", response_model=List[RecommendedBook])
def compute_item_collaborative_filtering(request: RecommendationRequest):
    """
    Menghitung rekomendasi buku untuk user_id tertentu berdasarkan data rating seluruh pengguna.
    """
    if not HAS_ML_LIBS:
        raise HTTPException(
            status_code=503,
            detail="Dependensi ML (numpy/pandas/scikit-learn) belum terpasang di Python environment; gunakan engine frontend atau jalankan pip install -r requirements.txt."
        )
    if not request.ratings_data:
        raise HTTPException(status_code=400, detail="Data rating tidak boleh kosong")

    # 1. Konversi data rating ke format DataFrame Pandas
    data = [
        {"id_user": str(r.id_user), "id_buku": r.id_buku, "rating": float(r.nilai_rating)}
        for r in request.ratings_data
    ]
    df = pd.DataFrame(data)

    # 2. Bangun Pivot Table (User-Item Matrix): Baris = User, Kolom = Buku
    user_item_matrix = df.pivot_table(index="id_user", columns="id_buku", values="rating").fillna(0)

    # 3. Hitung Item-to-Item Similarity Matrix menggunakan Cosine Similarity
    # Transpose agar baris adalah Buku (Items) dan kolom adalah Users
    item_matrix = user_item_matrix.T
    similarity_matrix = cosine_similarity(item_matrix)
    similarity_df = pd.DataFrame(
        similarity_matrix,
        index=item_matrix.index,
        columns=item_matrix.index
    )

    # 4. Filter buku yang sudah pernah dinilai oleh target user
    user_id = str(request.user_id)
    if user_id not in user_item_matrix.index:
        # Fallback Cold-Start: User belum pernah memberi rating, return buku rating rata-rata tertinggi
        mean_ratings = df.groupby("id_buku")["rating"].mean().sort_values(ascending=False)
        top_books = mean_ratings.head(request.top_n)
        return [
            RecommendedBook(
                id_buku=int(book_id),
                predicted_score=round(float(score), 2),
                reason="Rekomendasi Populer (Pengguna Baru)"
            )
            for book_id, score in top_books.items()
        ]

    user_ratings = user_item_matrix.loc[user_id]
    rated_books = user_ratings[user_ratings > 0].index.tolist()
    unrated_books = [b for b in item_matrix.index if b not in rated_books]

    if not unrated_books:
        return []

    # 5. Prediksi skor untuk setiap buku yang belum dinilai
    # Formula Prediksi: sum(sim(i, j) * rating(u, j)) / sum(|sim(i, j)|)
    recommendations = []
    for unrated_book in unrated_books:
        sim_scores = similarity_df.loc[unrated_book, rated_books]
        ratings_given = user_ratings[rated_books]

        numerator = np.dot(sim_scores, ratings_given)
        denominator = np.sum(np.abs(sim_scores))

        if denominator > 0:
            predicted_rating = numerator / denominator
            # Cari buku yang paling mirip yang pernah disukai
            most_similar_book = sim_scores.idxmax()
            recommendations.append({
                "id_buku": int(unrated_book),
                "predicted_score": round(float(predicted_rating), 2),
                "reason": f"Mirip dengan buku ID #{most_similar_book} yang Anda sukai"
            })

    # Urutkan berdasarkan prediksi skor tertinggi
    recommendations.sort(key=lambda x: x["predicted_score"], reverse=True)
    return [RecommendedBook(**item) for item in recommendations[:request.top_n]]


# ==============================================================================
# ENDPOINTS BASIS DATA LOKAL (SQLITE): BOOKS, ACADEMIC JOURNALS, & DATA STAGING
# ==============================================================================


class BatchItemsPayload(BaseModel):
    items: List[Dict[str, Any]]


class DeleteIdsPayload(BaseModel):
    ids: List[str]


class JournalStatusPayload(BaseModel):
    status: str
    catatan_pustakawan: Optional[str] = ""


class JournalMetricPayload(BaseModel):
    field: str


class StagingDecisionPayload(BaseModel):
    catatan_kurasi: Optional[str] = ""
    metadata: Optional[Dict[str, Any]] = None


@app.get("/api/collections/health")
def collections_health():
    return {"ok": True, "database": "sqlite", "counts": get_db_counts()}


@app.get("/api/collections/books")
def api_get_books():
    return {"ok": True, "items": list_books()}


@app.post("/api/collections/books/batch")
def api_upsert_books_batch(payload: BatchItemsPayload):
    saved = upsert_books_batch(payload.items)
    return {"ok": True, "saved": saved}


@app.put("/api/collections/books/{book_id}")
def api_update_book(book_id: str, payload: Dict[str, Any]):
    payload["id"] = book_id
    saved = upsert_books_batch([payload])
    return {"ok": True, "saved": saved}


@app.delete("/api/collections/books")
def api_delete_books(payload: DeleteIdsPayload):
    deleted = delete_books_by_ids(payload.ids)
    return {"ok": True, "deleted": deleted}


@app.get("/api/collections/journals")
def api_get_journals(status: Optional[str] = Query(default=None)):
    return {"ok": True, "items": list_journals(status=status)}


@app.post("/api/collections/journals/batch")
def api_upsert_journals_batch(payload: BatchItemsPayload):
    saved = upsert_journals_batch(payload.items)
    return {"ok": True, "saved": saved}


@app.patch("/api/collections/journals/{journal_id}/status")
def api_update_journal_status(journal_id: str, payload: JournalStatusPayload):
    updated = update_journal_status_db(
        journal_id, payload.status, payload.catatan_pustakawan or ""
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Jurnal tidak ditemukan di database lokal")
    return {"ok": True, "item": updated}


@app.post("/api/collections/journals/{journal_id}/metric")
def api_increment_journal_metric(journal_id: str, payload: JournalMetricPayload):
    updated = increment_journal_metric_db(journal_id, payload.field)
    if not updated:
        raise HTTPException(status_code=404, detail="Jurnal atau field metrik tidak valid")
    return {"ok": True, "item": updated}


@app.delete("/api/collections/journals")
def api_delete_journals(payload: DeleteIdsPayload):
    deleted = delete_journals_by_ids(payload.ids)
    return {"ok": True, "deleted": deleted}


@app.delete("/api/collections/journals/{journal_id}")
def api_delete_journal(journal_id: str):
    deleted = delete_journal_by_id(journal_id)
    return {"ok": True, "deleted": deleted}


@app.get("/api/collections/staging")
def api_get_staging(status: Optional[str] = Query(default=None)):
    return {"ok": True, "items": list_staging(status=status)}


@app.post("/api/collections/staging/batch")
def api_upsert_staging_batch(payload: BatchItemsPayload):
    saved = upsert_staging_batch(payload.items)
    return {"ok": True, "saved": saved}


@app.delete("/api/collections/staging")
def api_delete_staging(payload: DeleteIdsPayload):
    deleted = delete_staging_by_ids(payload.ids)
    return {"ok": True, "deleted": deleted}


@app.post("/api/collections/staging/{staging_id}/approve")
def api_approve_staging(staging_id: str, payload: StagingDecisionPayload):
    ok = update_staging_status_db(
        staging_id, "approved", payload.catatan_kurasi or "", payload.metadata
    )
    return {"ok": ok}


@app.post("/api/collections/staging/{staging_id}/reject")
def api_reject_staging(staging_id: str, payload: StagingDecisionPayload):
    ok = update_staging_status_db(
        staging_id, "rejected", payload.catatan_kurasi or ""
    )
    return {"ok": ok}


@app.get("/api/collections/store/{collection_name}")
def api_get_store_records(collection_name: str):
    return {"ok": True, "items": list_store_records(collection_name)}


@app.post("/api/collections/store/{collection_name}/batch")
def api_upsert_store_records(collection_name: str, payload: BatchItemsPayload):
    saved = upsert_store_records_batch(collection_name, payload.items)
    return {"ok": True, "saved": saved}


@app.delete("/api/collections/store/{collection_name}")
def api_delete_store_records(collection_name: str, payload: DeleteIdsPayload):
    deleted = delete_store_records_by_ids(collection_name, payload.ids)
    return {"ok": True, "deleted": deleted}


COVERS_DIR_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "covers")


def _infer_image_ext(content_type: str, source_url: str) -> str:
    ct = (content_type or "").lower()
    if "png" in ct:
        return "png"
    if "webp" in ct:
        return "webp"
    if "gif" in ct:
        return "gif"
    m = re.search(r"\.(png|webp|gif|jpe?g)(?:\?|$)", source_url or "", re.I)
    if m:
        ext = m.group(1).lower()
        return "jpg" if ext == "jpeg" else ext
    return "jpg"


@app.get("/api/collections/covers/{filename}")
def api_serve_cached_cover(filename: str):
    clean_name = os.path.basename(filename or "")
    if not clean_name or not re.match(r"^[a-zA-Z0-9._-]+$", clean_name):
        raise HTTPException(status_code=400, detail="Nama berkas tidak valid")
    full_path = os.path.join(COVERS_DIR_PATH, clean_name)
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Cover tidak ditemukan")
    return FileResponse(full_path, headers={"Cache-Control": "public, max-age=31536000"})


@app.post("/api/collections/covers/cache")
def api_cache_covers(payload: Dict[str, Any]):
    os.makedirs(COVERS_DIR_PATH, exist_ok=True)
    raw_urls = payload.get("urls") if isinstance(payload.get("urls"), list) else ([payload.get("url")] if payload.get("url") else [])
    results = {}
    for raw_url in raw_urls:
        url_str = str(raw_url or "").strip()
        if not url_str:
            continue
        if url_str.startswith("/api/collections/covers/") or url_str.startswith("data:image/"):
            results[url_str] = url_str
            continue
        parsed = urlparse(url_str)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            continue
        req = urllib.request.Request(url_str, headers={"Accept": "image/*,*/*;q=0.8"}, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                ctype = resp.headers.get("Content-Type", "")
                data = resp.read(5 * 1024 * 1024 + 1)
                if len(data) < 64 or len(data) > 5 * 1024 * 1024:
                    continue
                if ctype and not ctype.lower().startswith("image/") and "octet-stream" not in ctype.lower():
                    continue
                digest = hashlib.sha256(data).hexdigest()[:24]
                ext = _infer_image_ext(ctype, url_str)
                fname = f"cov_{digest}.{ext}"
                dest = os.path.join(COVERS_DIR_PATH, fname)
                if not os.path.isfile(dest):
                    with open(dest, "wb") as f:
                        f.write(data)
                results[url_str] = f"/api/collections/covers/{fname}"
        except Exception:
            continue
    single = results.get(str(payload.get("url") or "").strip()) if payload.get("url") else None
    return {"ok": True, "localUrl": single, "results": results}


class OcrFetchPayload(BaseModel):
    url: str


@app.post("/api/collections/ocr/fetch")
def api_fetch_external_ocr(payload: OcrFetchPayload):
    target_url = str(payload.url or "").strip()
    parsed = urlparse(target_url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(status_code=400, detail="URL endpoint API OCR tidak valid")
    req = urllib.request.Request(
        target_url,
        headers={"Accept": "application/json, text/plain, */*"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw_text = resp.read().decode("utf-8", errors="replace")
            try:
                data = json.loads(raw_text)
            except Exception:
                data = {"raw_text": raw_text}
            return {"ok": True, "status": resp.status, "data": data, "rawText": raw_text}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gagal menghubungi endpoint OCR: {exc}")


@app.get("/api/collections/ocr/inbox")
def api_get_ocr_inbox():
    items = [item for item in list_staging(status="pending") if item.get("sumber") == "ocr"]
    return {"ok": True, "items": items}


def _classify_and_normalize_ocr_entry(entry: Any, idx: int) -> Dict[str, Any]:
    if not isinstance(entry, dict):
        return {"valid": False, "reason": "Entri bukan objek JSON valid"}
    src = entry.get("metadata") if isinstance(entry.get("metadata"), dict) else entry
    judul = str(src.get("judul") or src.get("title") or "").strip()
    if len(judul) < 3 or judul.lower() in ("tanpa judul", "untitled", "null", "undefined", "n/a", "-"):
        return {"valid": False, "reason": f'Judul kosong atau tidak valid ("{judul or "-"}")'}

    penulis_raw = src.get("penulis") or src.get("penulis_utama") or src.get("author") or ""
    if isinstance(penulis_raw, list):
        penulis = "; ".join(str(a or "").strip() for a in penulis_raw if str(a or "").strip())
    else:
        penulis = "; ".join(p.strip() for p in re.split(r"\s*[;\n|]\s*", str(penulis_raw)) if p.strip())
    isbn = str(src.get("isbn") or "").strip()
    issn = str(src.get("issn") or "").strip()
    isbn_issn = str(src.get("isbn_issn") or isbn or issn or "").strip()
    doi = str(src.get("doi") or "").strip()
    url = str(src.get("url") or src.get("source_url") or src.get("file_url") or src.get("pdf_url") or "").strip()
    penerbit = str(src.get("penerbit") or src.get("publisher") or "").strip()
    nama_jurnal = str(src.get("nama_jurnal") or src.get("journal") or "").strip()
    nama_prosiding = str(src.get("nama_prosiding") or src.get("prosiding") or src.get("conference") or "").strip()

    if not any([penulis, isbn, issn, isbn_issn, doi, url, penerbit, nama_jurnal, nama_prosiding]):
        return {"valid": False, "reason": "Metadata inti tidak lengkap"}

    explicit = str(src.get("jenis_karya") or src.get("jenis") or src.get("type") or "").strip().lower()
    combined = f"{judul} {nama_jurnal} {nama_prosiding} {src.get('subjek', '')} {src.get('kategori', '')} {src.get('lokasi', '')} {src.get('tipe_koleksi', '')} {src.get('prodi', '')}".lower()
    jenis_karya = "perlu_verifikasi"
    if any(k in explicit for k in ("jurnal", "journal", "serial")):
        jenis_karya = "jurnal"
    elif any(k in explicit for k in ("artikel", "article", "prosiding", "proceeding", "seminar")):
        jenis_karya = "artikel"
    elif any(k in explicit for k in ("skripsi", "tesis", "disertasi", "repository", "tugas akhir")):
        jenis_karya = "skripsi"
    elif any(k in explicit for k in ("buku", "book", "monograf")):
        jenis_karya = "buku"
    elif any(k in combined for k in ("skripsi", "tesis", "disertasi", "tugas akhir")):
        jenis_karya = "skripsi"
    elif nama_prosiding or any(k in combined for k in ("prosiding", "proceeding", "conference", "seminar")):
        jenis_karya = "artikel"
    elif issn or nama_jurnal or "jurnal" in combined:
        jenis_karya = "jurnal"
    elif doi and not isbn:
        jenis_karya = "jurnal"
    elif isbn or penerbit or src.get("lokasi_rak") or src.get("klasifikasi") or src.get("nomor_panggil"):
        jenis_karya = "buku"

    universitas = str(src.get("universitas") or src.get("owner_institution") or "").strip()
    is_uim = src.get("is_uim_owned") if isinstance(src.get("is_uim_owned"), bool) else bool(
        re.search(r"universitas\s+islam\s+madura|\buim\b|pamekasan", f"{universitas} {penerbit} {src.get('source_name', '')}", re.I)
    )
    subjek_val = str(src.get("subjek") or src.get("kategori") or "Umum").strip() or "Umum"
    abstrak_val = str(src.get("abstrak") or src.get("abstrak_id") or src.get("sinopsis") or src.get("abstract") or "").strip()
    nomor_panggil_val = str(src.get("nomor_panggil") or src.get("no_panggil") or src.get("call_number") or "").strip()
    is_hidden = src.get("isHiddenInOpac") is True or str(src.get("sembunyikan_opac") or "").strip().lower() == "sembunyikan"
    is_promoted = not (src.get("isPromoted") is False or str(src.get("promosikan_beranda") or "").strip().lower() == "jangan")
    rec_id = str(src.get("id") or entry.get("id") or f"ocr-{jenis_karya}-{uuid.uuid4().hex[:10]}-{idx}")
    normalized = {
        **src,
        "id": rec_id,
        "judul": judul,
        "penulis": penulis or "Anonim",
        "penulis_utama": str(src.get("penulis_utama") or penulis or "Anonim").strip(),
        "isbn": isbn,
        "issn": issn,
        "isbn_issn": isbn_issn,
        "doi": doi,
        "penerbit": penerbit,
        "tempat_terbit": str(src.get("tempat_terbit") or ("Pamekasan" if is_uim else "")).strip(),
        "edisi": str(src.get("edisi") or src.get("edition") or "").strip(),
        "kolasi": str(src.get("kolasi") or src.get("deskripsi_fisik") or "").strip(),
        "deskripsi_fisik": str(src.get("kolasi") or src.get("deskripsi_fisik") or "").strip(),
        "bahasa": str(src.get("bahasa") or src.get("language") or "Indonesia").strip(),
        "subjek": subjek_val,
        "kategori": subjek_val,
        "abstrak": abstrak_val,
        "sinopsis": abstrak_val,
        "abstrak_id": str(src.get("abstrak_id") or abstrak_val).strip(),
        "lokasi": str(src.get("lokasi") or ("Jurnal" if jenis_karya == "jurnal" else "Artikel" if jenis_karya == "artikel" else "Skripsi" if jenis_karya == "skripsi" else "Umum")).strip(),
        "tipe_koleksi": str(src.get("tipe_koleksi") or ("Skripsi" if jenis_karya == "skripsi" else "Jurnal Nasional" if jenis_karya == "jurnal" else "Umum")).strip(),
        "nama_jurnal": nama_jurnal,
        "nama_prosiding": nama_prosiding,
        "universitas": universitas or ("Universitas Islam Madura" if is_uim else ""),
        "owner_institution": universitas or ("Universitas Islam Madura" if is_uim else "Referensi Eksternal"),
        "lokasi_rak": str(src.get("lokasi_rak") or "").strip(),
        "sumber_perolehan": "Hadiah/Hibah" if re.search(r"hadiah|hibah", str(src.get("sumber_perolehan") or ""), re.I) else "Beli",
        "klasifikasi": str(src.get("klasifikasi") or src.get("ddc") or "").strip(),
        "nomor_panggil": nomor_panggil_val,
        "no_panggil": nomor_panggil_val,
        "kode_eksemplar": str(src.get("kode_eksemplar") or "").strip(),
        "sembunyikan_opac": "sembunyikan" if is_hidden else "tunjukan",
        "isHiddenInOpac": is_hidden,
        "promosikan_beranda": "promosikan" if is_promoted else "jangan",
        "isPromoted": is_promoted,
        "is_uim_owned": bool(is_uim),
        "ownership_status": "uim_owned" if is_uim else "external_reference",
        "jenis_karya": jenis_karya,
        "status": "published",
        "source_name": str(src.get("source_name") or src.get("source") or "API OCR").strip(),
    }
    return {"valid": True, "record": normalized, "jenis_karya": jenis_karya}


@app.post("/api/collections/ocr/ingest")
def api_ingest_external_ocr(payload: Dict[str, Any]):
    stage_only = bool(payload.get("stage_only") is True or payload.get("auto_route") is False)
    raw_items = (
        payload.get("items")
        if isinstance(payload.get("items"), list)
        else payload.get("data")
        if isinstance(payload.get("data"), list)
        else payload.get("results")
        if isinstance(payload.get("results"), list)
        else [payload.get("metadata") or payload.get("data") or payload]
    )
    books_batch, journals_batch, staging_batch, removed_invalid = [], [], [], []
    counts = {"buku": 0, "jurnal": 0, "artikel": 0, "skripsi": 0, "staging": 0}

    for idx, entry in enumerate(raw_items):
        res = _classify_and_normalize_ocr_entry(entry, idx)
        if not res.get("valid"):
            removed_invalid.append({"index": idx, "reason": res.get("reason")})
            continue
        rec = res["record"]
        jk = res["jenis_karya"]
        if not stage_only and jk == "buku":
            books_batch.append(rec)
            counts["buku"] += 1
        elif not stage_only and jk in ("jurnal", "artikel", "skripsi"):
            journals_batch.append(rec)
            counts[jk] += 1
        else:
            stg_id = rec["id"] if rec["id"].startswith("stg-") else f"stg-{rec['id']}"
            staging_batch.append(
                {
                    "id": stg_id,
                    "sumber": "ocr",
                    "status": "pending",
                    "status_verifikasi": "pending",
                    "catatan_kurasi": str(entry.get("catatan_kurasi") or payload.get("catatan") or "Diterima melalui API Push OCR"),
                    "metadata": rec,
                    "raw_json": entry.get("raw_json") or entry,
                }
            )
            counts["staging"] += 1

    if books_batch:
        upsert_books_batch(books_batch)
    if journals_batch:
        upsert_journals_batch(journals_batch)
    if staging_batch:
        upsert_staging_batch(staging_batch)

    all_ids = [b["id"] for b in books_batch] + [j["id"] for j in journals_batch] + [s["id"] for s in staging_batch]
    return {
        "ok": True,
        "saved": len(all_ids),
        "counts": counts,
        "ids": all_ids,
        "removed_invalid": removed_invalid,
    }


@app.delete("/api/collections/reset")
def api_reset_collections():
    counts = reset_all_collections_db()
    return {"ok": True, "deleted": counts}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
