export interface SafeJsonResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  isJson: boolean;
  errorMessage?: string;
}

const DEFAULT_FALLBACK_ERROR = 'تعذر الاتصال بالخادم حالياً. حاول مرة أخرى خلال لحظات.';

export function buildFriendlyHttpError(status: number, fallback = DEFAULT_FALLBACK_ERROR): string {
  if (status === 413) {
    return 'حجم الملف أو الرسالة كبير جداً. جرّب ملفاً أو صورة أصغر حجماً.';
  }
  if (status === 404) {
    return 'الخدمة المطلوبة غير متاحة مؤقتاً. تأكد من إعادة تحميل الصفحة أو حاول لاحقاً.';
  }
  if (status === 408 || status === 504) {
    return 'الخادم تأخر في الرد (انتهت المهلة). حاول إرسال الرسالة مرة أخرى.';
  }
  if (status === 429) {
    return 'تم تجاوز حد الطلبات المؤقت. انتظر قليلاً ثم أعد المحاولة.';
  }
  if (status === 502 || status === 503) {
    return 'الخادم مزدحم أو يعيد التشغيل حالياً. حاول مرة أخرى خلال لحظات.';
  }
  if (status >= 500) {
    return 'حدث خطأ مؤقت في الخادم. حاول مرة أخرى خلال لحظات.';
  }
  return fallback;
}

/**
 * Safely parses a Fetch Response body as JSON without throwing raw SyntaxError
 * messages (e.g. `Unexpected token 'T', "The page c"... is not valid JSON`) when
 * a reverse proxy or host returns an HTML/plain-text error page.
 */
export async function readJsonResponseSafe<T = Record<string, unknown>>(
  resp: Pick<Response, 'ok' | 'status' | 'text'>,
  fallbackError = DEFAULT_FALLBACK_ERROR
): Promise<SafeJsonResult<T>> {
  let rawText = '';
  try {
    rawText = await resp.text();
  } catch {
    return {
      ok: false,
      status: resp.status,
      data: null,
      isJson: false,
      errorMessage: buildFriendlyHttpError(resp.status, fallbackError),
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: resp.ok,
      status: resp.status,
      data: null,
      isJson: false,
      errorMessage: resp.ok ? undefined : buildFriendlyHttpError(resp.status, fallbackError),
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    const apiError =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error.trim()
        : '';
    return {
      ok: resp.ok,
      status: resp.status,
      data: parsed,
      isJson: true,
      errorMessage: !resp.ok ? apiError || buildFriendlyHttpError(resp.status, fallbackError) : undefined,
    };
  } catch {
    return {
      ok: false,
      status: resp.status,
      data: null,
      isJson: false,
      errorMessage: buildFriendlyHttpError(resp.status, fallbackError),
    };
  }
}

export function normalizeClientErrorMessage(err: unknown, fallback = DEFAULT_FALLBACK_ERROR): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw.trim()) return fallback;
  if (/Unexpected token|not valid JSON|JSON\.parse/i.test(raw)) {
    return 'الخادم أرجع استجابة غير مكتملة أو تأخر في الرد. حاول مرة أخرى خلال لحظات.';
  }
  if (/Failed to fetch|NetworkError|ERR_INTERNET_DISCONNECTED/i.test(raw)) {
    return 'تعذر الاتصال بالخادم — تأكد من اتصال الإنترنت وحاول مرة أخرى.';
  }
  return raw;
}
