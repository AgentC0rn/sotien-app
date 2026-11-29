import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const TOKEN_KEY = 'sotien_jwt_token';

export async function getAuthToken(): Promise<string | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: TOKEN_KEY });
      return value;
    }
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setAuthToken(token: string | null): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (token) {
        await Preferences.set({ key: TOKEN_KEY, value: token });
      } else {
        await Preferences.remove({ key: TOKEN_KEY });
      }
      return;
    }
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Bỏ qua lỗi storage trong môi trường bị hạn chế
  }
}

export async function triggerHaptic(kind: 'light' | 'medium' | 'success' | 'warning' = 'light'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (kind === 'success') {
      await Haptics.notification({ type: NotificationType.Success });
    } else if (kind === 'warning') {
      await Haptics.notification({ type: NotificationType.Warning });
    } else if (kind === 'medium') {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } else {
      await Haptics.impact({ style: ImpactStyle.Light });
    }
  } catch {
    // Bỏ qua nếu thiết bị không hỗ trợ haptics
  }
}
