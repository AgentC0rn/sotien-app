import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

declare const __APP_VERSION__: string;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const GITHUB_REPO = 'AgentC0rn/sotien-app';
const LATEST_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string | null;
  releaseNotes: string;
  apkUrl: string | null;
  apkName: string | null;
  apkSize: number | null;
  releaseUrl: string | null;
  error?: string;
}

/** So sánh semver: >0 nếu a mới hơn b, <0 nếu cũ hơn, 0 nếu bằng nhau. */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

interface GithubRelease {
  tag_name?: string;
  body?: string;
  html_url?: string;
  assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
}

export async function checkForAppUpdate(options: { timeoutMs?: number } = {}): Promise<UpdateCheckResult> {
  const none: UpdateCheckResult = {
    hasUpdate: false,
    currentVersion: APP_VERSION,
    latestVersion: null,
    releaseNotes: '',
    apkUrl: null,
    apkName: null,
    apkSize: null,
    releaseUrl: null,
  };
  try {
    const res = await fetch(LATEST_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(options.timeoutMs ?? 4500),
    });
    if (!res.ok) return { ...none, error: `GitHub trả về ${res.status}` };
    const rel = (await res.json()) as GithubRelease;
    const tag = rel.tag_name ?? '';
    const apk = rel.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk') && a.browser_download_url);
    if (!tag || !apk) return { ...none, error: 'Bản phát hành không có file APK.' };
    const latest = tag.replace(/^v/i, '');
    return {
      hasUpdate: compareSemver(latest, APP_VERSION) > 0,
      currentVersion: APP_VERSION,
      latestVersion: latest,
      releaseNotes: (rel.body ?? '').slice(0, 1200),
      apkUrl: apk.browser_download_url ?? null,
      apkName: apk.name ?? null,
      apkSize: apk.size ?? null,
      releaseUrl: rel.html_url ?? null,
    };
  } catch {
    return { ...none, error: 'Không kiểm tra được cập nhật (có thể đang offline).' };
  }
}

export interface DownloadProgress {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

interface AppUpdaterPlugin {
  downloadAndInstall(options: { url: string; fileName: string }): Promise<{ status: 'installing' | 'permission_required' }>;
  addListener(
    event: 'downloadProgress',
    cb: (p: DownloadProgress) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterPlugin>('AppUpdater');

export async function downloadAndInstallUpdate(
  info: UpdateCheckResult,
  onProgress: (p: DownloadProgress) => void
): Promise<'installing' | 'permission_required' | 'opened_browser'> {
  if (!info.apkUrl) throw new Error('Không có đường dẫn APK.');
  if (!Capacitor.isNativePlatform()) {
    window.open(info.releaseUrl ?? info.apkUrl, '_blank');
    return 'opened_browser';
  }
  const handle = await AppUpdater.addListener('downloadProgress', onProgress);
  try {
    const res = await AppUpdater.downloadAndInstall({
      url: info.apkUrl,
      fileName: info.apkName ?? `SoTien-${info.latestVersion}.apk`,
    });
    return res.status;
  } finally {
    await handle.remove();
  }
}
