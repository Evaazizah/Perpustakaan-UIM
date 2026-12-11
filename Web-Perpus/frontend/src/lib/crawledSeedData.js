/**
 * BERKAS SEED HASIL CRAWLING METADATA
 * Seluruh data crawling bawaan telah dikosongkan sesuai permintaan pembersihan sistem.
 * Koleksi baru hasil impor resmi akan disimpan dan disinkronkan melalui Cloud Firestore.
 */

const RAW_CRAWLED_UTM_ALL = [];

export const CRAWLED_UTM_ALL = RAW_CRAWLED_UTM_ALL;

export const CRAWLED_UTM_BOOKS = [];

export const CRAWLED_UTM_JOURNALS = [];

export const CRAWLED_UTM_STATS = {
  total: 0,
  jurnal: 0,
  prosiding: 0,
  buku: 0,
  skripsi: 0,
  perlu_verifikasi: 0,
  yearRange: '-',
  filename: ''
};
