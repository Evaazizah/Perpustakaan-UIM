"""
Backend Microservice API: Item-Based Collaborative Filtering & Collection Persistence
Dibuat menggunakan FastAPI, SQLite, & Pandas / NumPy / Scikit-Learn
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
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


@app.delete("/api/collections/reset")
def api_reset_collections():
    counts = reset_all_collections_db()
    return {"ok": True, "deleted": counts}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
