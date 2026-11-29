import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export interface SharedFilesEventDetail {
  files: File[];
  caption?: string;
}

interface NativeSharedPayload {
  items?: Array<{
    name?: string;
    mimeType?: string;
    base64?: string;
  }>;
  caption?: string;
}

declare global {
  interface Window {
    __SOTIEN_PENDING_SHARED__?: NativeSharedPayload;
    __sotienReceiveSharedImages?: (payload: NativeSharedPayload) => void;
  }
}

const SHARED_EVENT_NAME = 'sotien:shared-files';

function base64ToFile(base64: string, name: string, mimeType: string): File {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], name, { type: mimeType });
}

function convertNativePayload(payload: NativeSharedPayload | undefined): SharedFilesEventDetail | null {
  if (!payload?.items?.length) return null;
  const files: File[] = [];
  for (let i = 0; i < payload.items.length; i++) {
    const item = payload.items[i];
    if (!item.base64) continue;
    files.push(base64ToFile(item.base64, item.name || `shared_bill_${i + 1}.jpg`, item.mimeType || 'image/jpeg'));
  }
  if (!files.length) return null;
  return { files, caption: payload.caption };
}

/**
 * Phát sự kiện chia sẻ ảnh nội bộ (dùng bởi Android Share Intent bridge hoặc Web Share Target).
 */
export function dispatchSharedReceiptFiles(files: File[], caption?: string): void {
  if (!files.length) return;
  window.dispatchEvent(
    new CustomEvent<SharedFilesEventDetail>(SHARED_EVENT_NAME, {
      detail: { files, caption },
    })
  );
}

/**
 * Đăng ký lắng nghe Deep Link (/invite/:code) và ảnh được chia sẻ từ menu Share Android.
 */
export function subscribeNativeIntents(handlers: {
  onInviteCode: (code: string) => void;
  onSharedFiles: (detail: SharedFilesEventDetail) => void;
}): () => void {
  const onWindowShare = (evt: Event) => {
    const custom = evt as CustomEvent<SharedFilesEventDetail>;
    if (custom.detail?.files?.length) {
      handlers.onSharedFiles(custom.detail);
    }
  };

  window.addEventListener(SHARED_EVENT_NAME, onWindowShare);

  window.__sotienReceiveSharedImages = (payload: NativeSharedPayload) => {
    const detail = convertNativePayload(payload);
    if (detail) handlers.onSharedFiles(detail);
  };

  if (window.__SOTIEN_PENDING_SHARED__) {
    const pending = convertNativePayload(window.__SOTIEN_PENDING_SHARED__);
    window.__SOTIEN_PENDING_SHARED__ = undefined;
    if (pending) {
      setTimeout(() => handlers.onSharedFiles(pending), 150);
    }
  }

  let removeCapListener: (() => void) | null = null;

  if (Capacitor.isNativePlatform()) {
    CapApp.addListener('appUrlOpen', ({ url }) => {
      try {
        const parsed = new URL(url);
        const match = parsed.pathname.match(/\/invite\/([A-Za-z0-9_-]+)/);
        if (match?.[1]) {
          handlers.onInviteCode(match[1]);
        }
        const queryInvite = parsed.searchParams.get('invite');
        if (queryInvite) {
          handlers.onInviteCode(queryInvite);
        }
      } catch {
        // Bỏ qua URL không hợp lệ
      }
    }).then((handle) => {
      removeCapListener = () => {
        handle.remove().catch(() => {});
      };
    });
  }

  return () => {
    window.removeEventListener(SHARED_EVENT_NAME, onWindowShare);
    window.__sotienReceiveSharedImages = undefined;
    if (removeCapListener) removeCapListener();
  };
}
