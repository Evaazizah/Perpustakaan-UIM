/**
 * ==============================================================================
 * HELPER UNGGAH & KOMPRESI COVER KOLEKSI LOKAL
 * ==============================================================================
 * Mengubah berkas gambar yang diunggah admin/penulis menjadi Data URL terkompresi
 * agar aman disimpan di Cache LocalStorage & dokumen Cloud Firestore (< 1 MB).
 */

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const MAX_RAW_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export function readAndCompressCoverFile(
  file,
  { maxWidth = 480, maxHeight = 680, quality = 0.82 } = {}
) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Tidak ada berkas gambar yang dipilih.'));
      return;
    }

    if (file.type && !ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      reject(new Error('Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.'));
      return;
    }

    if (file.size > MAX_RAW_FILE_BYTES) {
      reject(new Error('Ukuran file gambar maksimal 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Hasil pembacaan gambar tidak valid.'));
        return;
      }

      if (typeof document === 'undefined' || typeof Image === 'undefined') {
        resolve(dataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          let { width, height } = img;
          const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
          const targetW = Math.max(1, Math.round(width * ratio));
          const targetH = Math.max(1, Math.round(height * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch (err) {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
