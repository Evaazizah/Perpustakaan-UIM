import React, { useState, useEffect } from 'react';
import {
  getStoredNews,
  subscribeNews,
  addNewsItem,
  deleteNewsItem
} from '../lib/newsService';
import {
  ArrowLeft,
  Search,
  Calendar,
  User,
  Tag,
  Share2,
  Clock,
  BookOpen,
  Plus,
  Trash2,
  Check,
  ChevronRight,
  Newspaper,
  ExternalLink,
  ShieldCheck,
  Image as ImageIcon,
  Sparkles
} from 'lucide-react';

const NEWS_CATEGORIES = [
  'Semua',
  'Literasi Digital',
  'Workshop Akademik',
  'Kerjasama Perpustakaan',
  'Layanan Pemustaka',
  'Pengumuman Kampus'
];

export default function NewsPage({
  currentUser,
  onBackToHome,
  onOpenAuth
}) {
  const [newsList, setNewsList] = useState([]);
  const [selectedNews, setSelectedNews] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [isWritingNews, setIsWritingNews] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Form states untuk Admin Tambah Berita
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Literasi Digital');
  const [author, setAuthor] = useState(currentUser?.nama || 'Humas UPT Perpustakaan UIM');
  const [image, setImage] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    setNewsList(getStoredNews());
    const unsub = subscribeNews((data) => {
      setNewsList(data);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (currentUser?.nama) {
      setAuthor(currentUser.nama);
    }
  }, [currentUser]);

  const filteredNews = newsList.filter((item) => {
    const matchCategory = selectedCategory === 'Semua' || item.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      item.title?.toLowerCase().includes(q) ||
      item.summary?.toLowerCase().includes(q) ||
      item.content?.toLowerCase().includes(q);
    return matchCategory && matchSearch;
  });

  const handleAddNewsSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) {
      alert('Hanya staf pustakawan/admin yang dapat mempublikasikan berita.');
      return;
    }

    setLoading(true);
    setSuccessMsg('');
    try {
      await addNewsItem({
        title,
        category,
        author: author || 'Humas UPT Perpustakaan UIM',
        image:
          image ||
          'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=800&auto=format&fit=crop&q=80',
        summary,
        content
      });

      setSuccessMsg('Berita berhasil dipublikasikan!');
      setTitle('');
      setSummary('');
      setContent('');
      setImage('');
      setTimeout(() => {
        setIsWritingNews(false);
        setSuccessMsg('');
      }, 1500);
    } catch (err) {
      alert('Gagal menerbitkan berita: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNews = async (id, e) => {
    if (e) e.stopPropagation();
    if (!isAdmin) return;
    if (window.confirm('Hapus berita ini secara permanen?')) {
      await deleteNewsItem(id);
      if (selectedNews?.id === id) {
        setSelectedNews(null);
      }
    }
  };

  const handleShare = () => {
    if (navigator.share && selectedNews) {
      navigator.share({
        title: selectedNews.title,
        text: selectedNews.summary,
        url: window.location.href
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16 animate-fadeIn">
      {/* ================= 1. HERO HEADER HALAMAN BERITA ================= */}
      <section className="bg-gradient-to-r from-[#022c22] via-[#064e3b] to-[#047857] text-white py-10 sm:py-14 shadow-md border-b border-emerald-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          {/* Breadcrumb Navigasi */}
          <div className="flex items-center gap-2 text-xs text-emerald-200 mb-3">
            <button
              type="button"
              onClick={onBackToHome}
              className="hover:text-white flex items-center gap-1 transition-colors font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Beranda Perpustakaan</span>
            </button>
            <ChevronRight className="w-3 h-3 text-emerald-400" />
            <span className="text-white font-semibold">Warta & Berita Resmi UIM</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold mb-2">
                <Newspaper className="w-3.5 h-3.5" />
                <span>Pusat Informasi & Rilis Resmi</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight font-serif text-white">
                Warta & Berita Perpustakaan UIM
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 mt-1.5 max-w-2xl leading-relaxed">
                Kanal publikasi resmi kegiatan literasi, agenda workshop, pembaruan fasilitas, dan kemitraan akademik Universitas Islam Madura.
              </p>
            </div>

            {/* Tombol Tambah Berita (Khusus Admin) */}
            {isAdmin && (
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsWritingNews(!isWritingNews);
                    setSelectedNews(null);
                  }}
                  className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-2 transition-all shadow-md active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isWritingNews ? 'Tutup Formulir' : '+ Terbitkan Berita Baru'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ================= 2. KONTEN UTAMA ================= */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 mt-6 sm:mt-8">

        {/* ================= DETAIL BACA ARTIKEL ================= */}
        {selectedNews ? (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden max-w-4xl mx-auto p-6 sm:p-10 animate-fadeIn">
            <button
              type="button"
              onClick={() => setSelectedNews(null)}
              className="mb-6 px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Daftar Berita</span>
            </button>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-50 text-[#047857] text-xs font-bold mb-3 border border-emerald-200">
              <Tag className="w-3 h-3" />
              <span>{selectedNews.category || 'Berita Perpustakaan'}</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight font-serif mb-4">
              {selectedNews.title}
            </h2>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pb-5 border-b border-slate-100 mb-6">
              <span className="flex items-center gap-1.5 font-medium">
                <User className="w-3.5 h-3.5 text-emerald-600" />
                {selectedNews.author || 'Humas UPT Perpustakaan UIM'}
              </span>
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                {selectedNews.date || 'Terkini'}
              </span>
              <button
                type="button"
                onClick={handleShare}
                className="ml-auto px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-md text-slate-700 font-semibold flex items-center gap-1.5 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5 text-slate-600" />}
                <span>{copied ? 'Tersalin!' : 'Bagikan'}</span>
              </button>
            </div>

            {/* Gambar Cover Utama */}
            {selectedNews.image && (
              <div className="rounded-xl overflow-hidden mb-6 bg-slate-100 max-h-[460px]">
                <img
                  src={selectedNews.image}
                  alt={selectedNews.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Ringkasan Kutipan */}
            {selectedNews.summary && (
              <div className="p-4 bg-emerald-50/70 border-l-4 border-[#047857] rounded-r-lg mb-6 text-sm italic text-slate-700 leading-relaxed font-serif">
                "{selectedNews.summary}"
              </div>
            )}

            {/* Isi Konten Lengkap */}
            <div className="prose prose-slate max-w-none text-slate-700 text-sm sm:text-base leading-relaxed space-y-4">
              {(selectedNews.content || selectedNews.summary || '').split('\n').map((paragraph, idx) => (
                paragraph.trim() ? <p key={idx}>{paragraph}</p> : null
              ))}
            </div>

            {/* Footer Aksi Artikel */}
            <div className="mt-8 pt-6 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="px-4 py-2 bg-[#047857] hover:bg-[#064e3b] text-white font-bold rounded-lg text-xs transition-colors"
              >
                &larr; Lihat Berita Lainnya
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={(e) => handleDeleteNews(selectedNews.id, e)}
                  className="px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-colors border border-red-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Berita Ini</span>
                </button>
              )}
            </div>
          </div>
        ) : isWritingNews && isAdmin ? (
          /* ================= FORMULIR TAMBAH BERITA ADMIN ================= */
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 sm:p-8 max-w-3xl mx-auto animate-fadeIn">
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-[#047857]">
                <Plus className="w-5 h-5" />
                <h2 className="text-lg font-bold text-slate-900">Publikasi Berita Baru</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsWritingNews(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Batal
              </button>
            </div>

            {successMsg && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-[#047857] rounded-lg text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleAddNewsSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Judul Berita *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Perpustakaan UIM Selenggarakan Sosialisasi Mendeley"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Kategori *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    {NEWS_CATEGORIES.filter((c) => c !== 'Semua').map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Penulis / Humas</label>
                  <input
                    type="text"
                    placeholder="Nama Penulis / Divisi"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">URL Gambar Sampul (Opsional)</label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">Ringkasan Singkat (Lead Paragraph) *</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Ringkasan 1-2 kalimat pengantar berita..."
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">Isi Berita Lengkap *</label>
                <textarea
                  required
                  rows={6}
                  placeholder="Tuliskan naskah berita lengkap di sini..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsWritingNews(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-[#047857] hover:bg-[#064e3b] text-white font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{loading ? 'Menerbitkan...' : 'Terbitkan Berita'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* ================= DAFTAR BERITA (GRID VIEW) ================= */
          <div className="space-y-6">
            {/* Filter Kategori & Pencarian */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs">
              {/* Kategori Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none text-xs">
                {NEWS_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors ${
                      selectedCategory === cat
                        ? 'bg-[#047857] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Input Pencarian Berita */}
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari berita atau kegiatan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Grid Berita */}
            {filteredNews.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredNews.map((item) => (
                  <article
                    key={item.id}
                    onClick={() => setSelectedNews(item)}
                    className="bg-white rounded-xl border border-slate-200 hover:border-emerald-300 shadow-xs hover:shadow-md transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer group hover:-translate-y-1"
                  >
                    <div>
                      {/* Cover Image */}
                      <div className="h-44 bg-slate-100 overflow-hidden relative">
                        <img
                          src={item.image || 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=800&auto=format&fit=crop&q=80'}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-3 left-3 bg-[#064e3b]/90 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-md backdrop-blur-xs">
                          {item.category || 'Berita'}
                        </div>
                      </div>

                      {/* Konten Kartu */}
                      <div className="p-4 sm:p-5">
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 mb-2">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-emerald-600" />
                            {item.date || 'Terkini'}
                          </span>
                          <span>•</span>
                          <span className="truncate">{item.author || 'Humas UIM'}</span>
                        </div>

                        <h3 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2 group-hover:text-[#047857] transition-colors">
                          {item.title}
                        </h3>

                        <p className="mt-2 text-xs text-slate-600 line-clamp-3 leading-relaxed">
                          {item.summary || item.content}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-[#047857] font-bold flex items-center gap-1 group-hover:underline">
                        <span>Baca Lengkap</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteNews(item.id, e)}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                          title="Hapus berita"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              /* Status Kosong */
              <div className="bg-white rounded-xl border border-slate-200 p-12 text-center max-w-lg mx-auto shadow-2xs">
                <div className="w-12 h-12 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center mx-auto mb-3">
                  <Newspaper className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">Tidak Ditemukan Berita</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {searchQuery || selectedCategory !== 'Semua'
                    ? 'Tidak ada artikel yang cocok dengan kata kunci atau kategori yang dipilih.'
                    : 'Belum ada rilis berita kegiatan perpustakaan yang dipublikasikan.'}
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsWritingNews(true)}
                    className="mt-4 px-4 py-2 bg-[#047857] text-white font-bold rounded-lg text-xs"
                  >
                    + Terbitkan Berita Pertama
                  </button>
                )}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
