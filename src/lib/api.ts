let inMemoryBearerToken: string | null = null;
let firebaseTokenResolver: (() => Promise<string | null>) | null = null;

export function setInMemoryToken(token: string | null) {
  inMemoryBearerToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryBearerToken;
}

export function setFirebaseTokenResolver(resolver: (() => Promise<string | null>) | null) {
  firebaseTokenResolver = resolver;
}

async function resolveAuthHeader(): Promise<Record<string, string>> {
  if (inMemoryBearerToken) {
    return { Authorization: `Bearer ${inMemoryBearerToken}` };
  }
  if (firebaseTokenResolver) {
    const fbToken = await firebaseTokenResolver();
    if (fbToken) {
      return { Authorization: `Bearer ${fbToken}` };
    }
  }
  return {};
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const authHeaders = await resolveAuthHeader();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...authHeaders,
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : { error: await res.text() };

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }

  return data as T;
}
