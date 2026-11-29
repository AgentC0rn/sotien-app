/**
 * Tiện ích chuẩn hóa & định dạng tiền tệ VNĐ dùng chung giữa Frontend & Backend.
 */

export function parseVndAmount(raw: string | number): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Math.round(raw);
  }

  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(vnđ|vnd|đ|d)$/i, '')
    .replace(/^[+-]/, '');

  if (!cleaned) return null;

  // Hỗ trợ dạng viết tắt tiếng Việt: 45k, 1.5tr, 2,5m, 1tr2
  const shorthandMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)(k|nghin|ngàn|tr|trieu|triệu|m)(\d+)?$/i);
  if (shorthandMatch) {
    const baseNum = parseFloat(shorthandMatch[1].replace(',', '.'));
    const unit = shorthandMatch[2].toLowerCase();
    const trailingDigits = shorthandMatch[3];
    const multiplier = unit === 'k' || unit === 'nghin' || unit === 'ngàn' ? 1_000 : 1_000_000;
    let total = baseNum * multiplier;
    if (trailingDigits && multiplier === 1_000_000) {
      // VD: "1tr2" -> 1.200.000, "1tr25" -> 1.250.000
      const frac = parseInt(trailingDigits, 10) / Math.pow(10, trailingDigits.length);
      total = (Math.floor(baseNum) + frac) * multiplier;
    }
    return Number.isFinite(total) ? Math.round(total) : null;
  }

  // Trường hợp có phần thập phân 2 chữ số kiểu ngân hàng quốc tế: 150,000.00 hoặc 150.000,00
  let normalized = cleaned;
  if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/,/g, '');
    return Math.round(parseFloat(normalized));
  }
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
    return Math.round(parseFloat(normalized));
  }

  // Loại bỏ mọi dấu chấm/phẩy ngăn cách hàng nghìn: 150.000 hoặc 150,000
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(normalized)) {
    return parseInt(normalized.replace(/[.,]/g, ''), 10);
  }

  // Số nguyên thuần
  if (/^\d+$/.test(normalized)) {
    return parseInt(normalized, 10);
  }

  return null;
}

export function formatVnd(amount: number, options?: { compact?: boolean; withSign?: 'expense' | 'income' | 'transfer' }): string {
  const abs = Math.abs(Math.round(amount));
  let formatted: string;

  if (options?.compact) {
    if (abs >= 1_000_000_000) {
      formatted = `${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}tỷ`;
    } else if (abs >= 1_000_000) {
      formatted = `${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}tr`;
    } else if (abs >= 1_000) {
      formatted = `${Math.round(abs / 1_000)}k`;
    } else {
      formatted = `${abs}đ`;
    }
  } else {
    formatted = `${abs.toLocaleString('vi-VN')}đ`;
  }

  if (options?.withSign === 'expense') return `-${formatted}`;
  if (options?.withSign === 'income') return `+${formatted}`;
  if (amount < 0 && !options?.withSign) return `-${formatted}`;
  return formatted;
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return getCurrentMonthKey(d);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `Tháng ${m}/${y}`;
}
