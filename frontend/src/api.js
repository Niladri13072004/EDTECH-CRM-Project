const base = import.meta.env.VITE_API_BASE_URL ?? '';

export async function api(path, options = {}) {
  const headers = new Headers(options.headers ?? {});
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${base}/api${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });
  if (response.status === 204) return null;
  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json') ? await response.json() : await response.blob();
  if (!response.ok) {
    const error = new Error(payload?.message ?? 'The request could not be completed.');
    error.status = response.status;
    error.details = payload?.details;
    if (response.status === 401 && !path.startsWith('/auth/login')) {
      window.dispatchEvent(new Event('inquiry-session-expired'));
    }
    throw error;
  }
  return payload;
}

export const jsonBody = (value) => JSON.stringify(value);
