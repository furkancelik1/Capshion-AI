import { Platform } from 'react-native';
import i18next from 'i18next';

const DEFAULT_HOST = Platform.select({
  android: '10.0.2.2',
  ios: 'localhost',
  default: 'localhost',
});
// Yerel fallback yalnızca geliştirmede; production build'de EXPO_PUBLIC_API_URL zorunlu
const API_URL = process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? `http://${DEFAULT_HOST}:3000/api` : '');

if (!API_URL) {
  console.error('[API] EXPO_PUBLIC_API_URL tanımlı değil. Production build için EAS ortam değişkenlerini kontrol edin.');
}

let _token: string | null = null;

const _imageCache = new Map<string, string[]>();
const IMAGE_CACHE_MAX = 10;

export function setCachedImageUris(postId: string, uris: string[]) {
  if (_imageCache.size >= IMAGE_CACHE_MAX) {
    const firstKey = _imageCache.keys().next().value;
    if (firstKey) _imageCache.delete(firstKey);
  }
  _imageCache.set(postId, uris);
}

export function getCachedImageUris(postId: string): string[] | undefined {
  return _imageCache.get(postId);
}

export function setToken(token: string | null) {
  _token = token;
}

export function getToken() {
  return _token;
}

export let lastNavigationTimestamp = 0;
export const setLastNavigationTimestamp = (val: number) => { lastNavigationTimestamp = val; };

export type CaptionRow = { id: string; caption_text: string; hashtags: string[]; created_at: string; post_id: string; image_url?: string; is_favorite?: boolean };
export type RefineAction = 'shorter' | 'funnier' | 'rewrite';
export type RefineResponse = {
  caption: { id: string; caption_text: string; hashtags: string[]; post_id: string };
  charged: boolean;
  credits_remaining: number;
  free_refines_left: number | null;
};

export interface ReferralInfo {
  code: string | null;
  is_guest: boolean;
  invited: number;
  rewarded: number;
  reward: number;
  cap?: number;
  redeemed: boolean;
  can_redeem: boolean;
}

class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface GenerateCaptionRequest {
  images: string[];
  tone: string;
  gender: string;
  ageRange: string;
  language: string;
  length: string;
  useEmojis: boolean;
  useHashtags: boolean;
  mode?: "alternatives" | "per_image";
  customPrompt?: string;
  carouselMode?: boolean;
}

interface CaptionItem {
  text: string;
  hashtags: string[];
  image_index?: number;
}

interface GenerateCaptionJsonResponse {
  success: boolean;
  captions: CaptionItem[];
  post_id: string;
  remainingCredits: number;
}

// ─── Hook Lab ───
export type HookLabPlatform = 'instagram' | 'tiktok' | 'linkedin' | 'x' | 'threads';
export type HookStyle = 'question' | 'bold_claim' | 'confession' | 'humor' | 'curiosity';

export type HookLabVariant =
  | { index: number; style: HookStyle; locked: false; hook: string; caption_text: string; hashtags: string[] }
  | { index: number; style: HookStyle; locked: true; hook_preview: string };

export interface HookLabSession {
  success: boolean;
  session_id: string;
  platform: HookLabPlatform;
  unlocked_count: number;
  variants: HookLabVariant[];
  is_premium: boolean;
  remainingCredits?: number;
}

export type HookLabFeedbackAction = 'like' | 'skip' | 'copy' | 'edit_copy';

// ─── Günlük ritim ───
export type DailyNiche = 'genel' | 'moda' | 'yemek' | 'seyahat' | 'fitness' | 'guzellik' | 'is' | 'sanat' | 'ev' | 'evcil';
export interface DailyIdea { title: string; idea: string; tip: string; hook: string }
export interface DailyPreferences { optedIn: boolean; niche: DailyNiche; notifyHour: number; enabled: boolean }
export interface DailyToday {
  date: string;
  idea: DailyIdea | null;
  niche: DailyNiche;
  streak: { current: number; longest: number; activeToday: boolean };
  preferences: DailyPreferences;
  niches: DailyNiche[];
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
  timeoutMs: number = 15000
): Promise<T> {
  const url = `${API_URL}${endpoint}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept-Language': i18next.language || 'en',
  };

  if (_token) {
    headers['Authorization'] = `Bearer ${_token}`;
  }

  const userHeaders = options.headers as Record<string, string> | undefined;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      headers: { ...headers, ...userHeaders },
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (endpoint === '/auth/login') {
      console.log(`[API] ADIM 2a: ${endpoint} → HTTP ${res.status} (res.ok=${res.ok})`);
    }

    if (res.status === 204 || res.status === 304) {
      return {} as T;
    }

    const text = await res.text();
    let body: any;
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      throw new ApiError(`${i18next.t('errors.unexpected')}: ${text.slice(0, 100)}`, res.status);
    }

    if (endpoint === '/auth/login') {
      console.log(`[API] ADIM 2b: ${endpoint} body:`, JSON.stringify(body));
    }

    if (!res.ok) {
      throw new ApiError(body?.error || body?.message || i18next.t('errors.generic'), res.status);
    }

    return body as T;
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof ApiError) throw err;
    if ((err as Error)?.name === 'AbortError') {
      throw new ApiError(i18next.t('errors.timeout'), 408);
    }
    throw new ApiError(i18next.t('errors.serverUnreachable'), 0);
  }
}

async function requestMultipart<T>(endpoint: string, formData: FormData): Promise<T> {
  const url = `${API_URL}${endpoint}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': i18next.language || 'en',
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(url, {
      method: 'POST',
      body: formData,
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const text = await res.text();
    let body: any;
    try {
      body = JSON.parse(text);
    } catch {
      throw new ApiError(`${i18next.t('errors.unexpected')}: ${text.slice(0, 100)}`, res.status);
    }

    if (!res.ok) {
      throw new ApiError(body?.error || body?.message || i18next.t('errors.generic'), res.status);
    }

    return body as T;
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof ApiError) throw err;
    if ((err as Error)?.name === 'AbortError') {
      throw new ApiError(i18next.t('errors.timeout'), 408);
    }
    throw new ApiError(i18next.t('errors.serverUnreachable'), 0);
  }
}

type ProfileResponse = { id: string; email: string | null; age_range: string | null; credits_remaining: number; is_premium: boolean; is_guest?: boolean };

let _pendingProfilePromise: Promise<ProfileResponse> | null = null;

export const api = {
  register: (email: string, password: string, ageRange?: string | null) =>
    request<{ user: { id: string; email: string }; token: string; message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, ageRange }),
    }),

  login: (email: string, password: string) =>
    request<{ user: { id: string; email: string }; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  socialLogin: (provider: 'google' | 'apple', idToken?: string, email?: string) =>
    request<{ user: { id: string; email: string }; token: string; message: string }>('/auth/social-login', {
      method: 'POST',
      body: JSON.stringify({ provider, idToken, email }),
    }),

  // "Önce dene": hesap açmadan ücretsiz denemek için misafir oturumu
  startGuest: () =>
    request<{ user: { id: string; email: null; is_guest: true }; token: string }>('/auth/guest', {
      method: 'POST',
    }),

  getProfile: () => {
    if (_pendingProfilePromise) return _pendingProfilePromise;
    _pendingProfilePromise = request<ProfileResponse>(
      '/auth/profile',
    ).finally(() => {
      setTimeout(() => {
        _pendingProfilePromise = null;
      }, 500);
    });
    return _pendingProfilePromise;
  },

  syncPurchase: (data: { productId?: string; isSubscription?: boolean; transactionId?: string }) => {
    _pendingProfilePromise = null;
    return request<{
      success: boolean;
      profile: { id: string; email: string; age_range: string | null; credits_remaining: number; is_premium: boolean };
      alreadyProcessed?: boolean;
    }>('/purchases/sync', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateAgeRange: (ageRange: string) =>
    request<{ message: string }>('/auth/profile/age', {
      method: 'PUT',
      body: JSON.stringify({ ageRange }),
    }),

  getCaptions: () =>
    request<CaptionRow[]>('/captions'),

  getCaptionByPostId: (postId: string) =>
    request<CaptionRow[]>(`/captions/post/${postId}`),

  createPayment: (price: string, credits: number, currency: string) =>
    request<{ paymentUrl: string }>('/payment/create', {
      method: 'POST',
      body: JSON.stringify({ price, credits, currency }),
    }),

  generateCaption: (formData: FormData) =>
    requestMultipart<{
      success: boolean;
      captions: string[];
      hashtags: string[];
      post_id: string;
      image_url: string;
      image_urls?: string[];
      remainingCredits: number;
    }>('/captions/generate', formData),

  generateCaptionJson: (data: GenerateCaptionRequest) =>
    request<GenerateCaptionJsonResponse>('/captions/generate-json', {
      method: 'POST',
      body: JSON.stringify(data),
    }, 120000),

  generatePerImage: (data: GenerateCaptionRequest) =>
    request<GenerateCaptionJsonResponse>('/captions/generate-json', {
      method: 'POST',
      body: JSON.stringify({ ...data, mode: 'per_image' }),
    }, 120000),

  hookLabGenerate: (data: {
    images: string[];
    platform: HookLabPlatform;
    tone: string;
    gender: string;
    ageRange: string;
    language: string;
    useEmojis?: boolean;
    useHashtags?: boolean;
  }) =>
    request<HookLabSession>('/hook-lab/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    }, 120000),

  hookLabGetSession: (sessionId: string) =>
    request<HookLabSession>(`/hook-lab/${sessionId}`),

  hookLabFeedback: (sessionId: string, index: number, action: HookLabFeedbackAction, editedText?: string) =>
    request<{ success: boolean }>(`/hook-lab/${sessionId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ index, action, editedText }),
    }),

  adsStatus: () =>
    request<{ enabled: boolean; dailyLimit: number; usedToday: number; remainingToday: number; rewardCredits: number; devReward?: boolean }>('/ads/status'),

  adsDevReward: () =>
    request<{ success: boolean; status: string; credits: number | null }>('/ads/dev-reward', { method: 'POST' }),

  dailyToday: (lang?: string) =>
    request<DailyToday>(`/daily/today${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`, {}, 30000),

  dailyPreferences: (prefs: { niche: DailyNiche; notifyHour: number; enabled: boolean; language?: string }) =>
    request<{ success: boolean; preferences: DailyPreferences }>('/daily/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    }),

  // Tek dokunuşla iyileştirme: her üretimde 2 ücretsiz, sonra 1 kredi (Premium sınırsız)
  refineCaption: (captionId: string, action: RefineAction) =>
    request<RefineResponse>(`/captions/${captionId}/refine`, {
      method: 'POST',
      body: JSON.stringify({ action, language: i18next.language?.slice(0, 2) }),
    }, 45000),

  setCaptionFavorite: (captionId: string, favorite: boolean) =>
    request<{ id: string; is_favorite: boolean }>(`/captions/${captionId}/favorite`, {
      method: 'PATCH',
      body: JSON.stringify({ favorite }),
    }),

  getReferral: () => request<ReferralInfo>('/referral'),

  redeemReferral: (code: string) =>
    request<{ credits: number; reward: number }>('/referral/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  deleteCaption: (captionId: string) =>
    request<{ message: string }>(`/captions/${captionId}`, {
      method: 'DELETE',
    }),

  createPaymentIntent: (amount: number, currency?: string, userId?: string) =>
    request<{ clientSecret: string }>('/payments/create-payment-intent', {
      method: 'POST',
      body: JSON.stringify({ amount, currency: currency || 'usd', userId }),
    }),

  deleteAccount: (appleAuthorizationCode?: string) =>
    request<{ success: boolean }>('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify(appleAuthorizationCode ? { appleAuthorizationCode } : {}),
    }, 30000),

  savePushToken: (pushToken: string) =>
    request<{ message: string }>('/auth/push-token', {
      method: 'POST',
      body: JSON.stringify({ pushToken }),
    }),
};

export { ApiError };
