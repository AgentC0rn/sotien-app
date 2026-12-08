import { API_BASE_URL, localApi } from './localDb';

export { API_BASE_URL };

/** Sổ Tiền v2.0: toàn bộ dữ liệu lưu trên máy (IndexedDB), chỉ quét ảnh AI cần mạng. */
export const api = localApi;
export type ApiService = typeof localApi;
