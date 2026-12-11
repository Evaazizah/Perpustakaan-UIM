# Portal Perpustakaan Digital UIM (Digilib UIM)

Aplikasi Portal Perpustakaan Digital Universitas Islam Madura berbasis **React.js (Vite)**, **Tailwind CSS**, **vite-plugin-pwa** (Offline-First PWA + IndexedDB), **Firebase Cloud Firestore (`uim-digilib`)**, serta **Item-Based Collaborative Filtering (IBCF)** untuk rekomendasi literatur cerdas.

---

## 📁 Struktur Proyek

```text
Web-Perpus/
├── backend/                     # Microservice opsional FastAPI + Scikit-Learn (IBCF)
├── docs/                        # Dokumentasi proyek, laporan performa, dan arsip SQL
├── firebase/                    # Firestore Security Rules & skema database Firestore
├── frontend/                    # Aplikasi utama React + Vite + Tailwind + PWA
├── BLUEPRINT PENGEMBANGAN SISTEM.docx
├── README.md
└── run-dev.ps1                  # Skrip cepat menjalankan server pengembangan
```

---

## 🚀 Fitur Utama

1. **Progressive Web App & Resiliensi Offline:**
   - Service Worker Workbox (`vite-plugin-pwa`), Web App Manifest, cache runtime, dan antrean tulis offline **IndexedDB** (`offlineQueueService.js`).
2. **Backend-as-a-Service (Firebase Cloud Firestore `uim-digilib`):**
   - Sinkronisasi real-time (`onSnapshot`) untuk katalog bibliografi (`books`), portal karya ilmiah (`academic_journals`), staging kurasi (`data_staging`), keanggotaan (`users`), sirkulasi (`loans`), rating (`ratings`), berita (`news`), notifikasi (`notifications`), saran (`feedbacks`), staf (`library_staff`), dan statistik pengunjung (`visitor_logs` & `visitor_stats`).
   - Aturan keamanan terdokumentasi di `firebase/firestore.rules`.
3. **Sistem Rekomendasi (Item-Based Collaborative Filtering):**
   - Cosine Similarity + Weighted Average Prediction & fallback *cold-start* langsung di frontend (`frontend/src/lib/recommendationEngine.js`) beserta benchmark evaluasi (`MAE`, `RMSE`, `Precision@K`, `Recall@K`, `F1-Score@K`).
   - Tersedia juga API microservice opsional Python **FastAPI** di `backend/`.

---

## 🛠️ Cara Menjalankan Aplikasi

### Cara Cepat (dari Root Proyek)
```powershell
.\run-dev.ps1
```
Atau sertakan backend rekomendasi FastAPI secara bersamaan:
```powershell
.\run-dev.ps1 -WithBackend
```

### Menjalankan Frontend Secara Manual
```bash
cd frontend
npm install
npm run dev
```

### Konfigurasi Firebase (`frontend/.env`)
Salin `frontend/.env.example` menjadi `frontend/.env` dan pastikan variabel `VITE_FIREBASE_*` mengarah ke proyek **`uim-digilib`**.

### Backend Rekomendasi FastAPI (Opsional)
```bash
cd backend
pip install -r requirements.txt
python main.py
```
Dokumentasi Swagger UI tersedia di `http://localhost:8000/docs`.
