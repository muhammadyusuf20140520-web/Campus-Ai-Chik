export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function buildFallbackMessage(status: number, path: string, isJson: boolean): string {
  if (status === 404 || status === 405) {
    if (!isJson) {
      return `Server API manzili topilmadi (${path}, HTTP ${status}). Ishlab chiqarish (production) serverida backend API sozlanmagan bo'lishi mumkin.`;
    }
    return `So'ralgan ma'lumot yoki API manzili topilmadi (HTTP ${status}).`;
  }
  if (status === 401) {
    return "Sessiya muddati tugagan yoki tizimga kirilmagan. Qaytadan kiring.";
  }
  if (status === 403) {
    return "Ushbu amalni bajarish uchun sizda ruxsat yo'q.";
  }
  if (status === 503) {
    return "Ma'lumotlar bazasi yoki server vaqtincha mavjud emas (HTTP 503). Keyinroq qayta urinib ko'ring.";
  }
  if (status >= 500) {
    return !isJson
      ? `Server xatoligi yuz berdi (HTTP ${status}). Backend loglarini va muhit o'zgaruvchilarini tekshiring.`
      : `Ichki server xatoligi yuz berdi (HTTP ${status}). Qayta urinib ko'ring.`;
  }
  return `So'rovni bajarishda xatolik yuz berdi (HTTP ${status}).`;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Serverga ulanib bo'lmadi. Internet aloqasini yoki server ishlayotganini tekshiring.",
      0,
      'NETWORK_ERROR',
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  let data: Record<string, unknown> | null = null;
  if (isJson) {
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const serverError =
      data && typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';
    const serverCode =
      data && typeof data.code === 'string' && data.code.trim() ? data.code.trim() : undefined;
    const message = serverError || buildFallbackMessage(response.status, path, isJson);
    throw new ApiError(message, response.status, serverCode);
  }

  if (!isJson || data === null) {
    throw new ApiError(
      `Server kutilmagan javob qaytardi (${path}, JSON kutilgan edi). Backend API sozlamalarini tekshiring.`,
      response.status || 502,
      'INVALID_JSON_RESPONSE',
    );
  }

  return data as T;
}
