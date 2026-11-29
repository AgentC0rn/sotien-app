export interface CompressedReceiptImage {
  base64: string;
  dataUrl: string;
  mimeType: 'image/jpeg';
  hash: string;
  originalBytes: number;
  compressedBytes: number;
  fileName: string;
}

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback FNV-1a 64-bit mô phỏng khi chạy HTTP mạng LAN (non-secure context không có crypto.subtle)
  const bytes = new Uint8Array(buffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i] ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fb_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}_${bytes.length}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh này.'));
    img.src = src;
  });
}

/**
 * Nén ảnh chụp màn hình ngay trên máy (max 1024px, JPEG 0.82 -> ~120-200KB)
 * để upload cực nhanh trên 4G và giữ Cloudflare Workers dưới giới hạn 10ms CPU.
 */
export async function compressReceiptImage(
  file: File,
  maxDimension = 1024,
  quality = 0.82
): Promise<CompressedReceiptImage> {
  const originalBuffer = await file.arrayBuffer();
  const hash = await computeSha256Hex(originalBuffer);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    let { width, height } = img;

    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ Canvas 2D để nén ảnh.');
    }

    // Nền trắng để ảnh PNG trong suốt không bị đen khi chuyển sang JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.split(',')[1] ?? '';
    const compressedBytes = Math.round((base64.length * 3) / 4);

    return {
      base64,
      dataUrl,
      mimeType: 'image/jpeg',
      hash,
      originalBytes: file.size,
      compressedBytes,
      fileName: file.name || 'bill.jpg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
