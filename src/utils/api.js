export async function request(path, { method = 'GET', body, signal } = {}) {
  const onDemo = /^\/demo(?:\/|$)/.test(window.location.pathname);
  const endpoint = onDemo && path !== '/api/session' && path.startsWith('/api/') && !/^\/api\/demo(?:\/|$)/.test(path)
    ? '/api/demo' + path.slice(4)
    : path;
  const response = await fetch(endpoint, {
    method, signal,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const isJson = response.headers.get('content-type')?.includes('application/json');
  if (!response.ok) {
    const payload = isJson ? await response.json() : null;
    throw Object.assign(new Error(payload?.error || 'Request failed'), { status: response.status });
  }
  return isJson ? response.json() : response.blob();
}

export function asDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function preparePhoto(file, maxEdge, quality = 0.88) {
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', quality);
  } finally {
    bitmap.close();
  }
}
