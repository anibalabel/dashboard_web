import type { IncomingMessage, ServerResponse } from 'node:http';
import http from 'node:http';
import https from 'node:https';
import { loadEnvFiles } from './env';

export const UQLOAD_API_BASE = 'https://uqload.vc/api';

const ALLOWED_UQLOAD_ENDPOINTS = new Set([
  'account/info',
  'account/stats',
  'upload/server',
  'upload/url',
  'file/info',
  'file/edit',
  'file/list',
  'file/direct_link',
  'file/clone',
  'file/delete',
  'file/deleted',
  'file/dmca',
  'file/encodings',
  'file/url_uploads',
  'file/url_actions',
  'folder/list',
  'folder/create',
  'folder/edit',
  'folder/delete',
]);

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export function getUqloadApiKey(env?: Record<string, string | undefined>): string {
  if (!env) {
    loadEnvFiles();
  }
  const source = env || process.env;
  return String(source.API_key_uqload || source.API_KEY_UQLOAD || '').trim();
}

export function isAllowedUqloadEndpoint(endpoint: string): boolean {
  const normalized = endpoint.replace(/^\/+|\/+$/g, '');
  return ALLOWED_UQLOAD_ENDPOINTS.has(normalized);
}

export function buildUqloadTargetUrl(
  endpoint: string,
  apiKey: string,
  searchParams: URLSearchParams,
  apiBase = UQLOAD_API_BASE
): string {
  const cleanEndpoint = endpoint.replace(/^\/+|\/+$/g, '');
  const base = apiBase.replace(/\/+$/, '');
  const upstreamUrl = new URL(`${base}/${cleanEndpoint}`);

  upstreamUrl.searchParams.set('key', apiKey);
  searchParams.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === 'endpoint' || lower === 'key') return;
    upstreamUrl.searchParams.set(key, value);
  });

  return upstreamUrl.toString();
}

export function extractMultipartBoundary(contentType?: string): string | null {
  if (!contentType || !/multipart\/form-data/i.test(contentType)) {
    return null;
  }
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  return (match?.[1] || match?.[2] || '').trim() || null;
}

export function buildPrependedKeyPart(boundary: string, apiKey: string): Buffer {
  return Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="key"\r\n\r\n${apiKey}\r\n`,
    'utf-8'
  );
}

/**
 * Streams a multipart/form-data request directly from the browser to an upstream URL
 * while prepending the server-side `key` field and keeping RAM usage near zero.
 */
export async function streamMultipartWithKey(
  req: IncomingMessage,
  targetUrl: string,
  apiKey: string
): Promise<{ status: number; contentType: string; body: string }> {
  const rawContentType = req.headers['content-type'] ? String(req.headers['content-type']) : '';
  const boundary = extractMultipartBoundary(rawContentType);
  if (!boundary) {
    throw new Error('Se esperaba multipart/form-data con boundary válido');
  }

  const parsedTarget = new URL(targetUrl);
  if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
    throw new Error('URL de servidor de subida no válida');
  }

  const keyPart = buildPrependedKeyPart(boundary, apiKey);
  const rawLength = req.headers['content-length'] ? Number(req.headers['content-length']) : NaN;

  const headers: Record<string, string | number> = {
    'Content-Type': rawContentType,
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    Accept: 'application/json, text/plain, */*',
  };

  if (Number.isFinite(rawLength) && rawLength >= 0) {
    headers['Content-Length'] = rawLength + keyPart.length;
  }

  const transport = parsedTarget.protocol === 'https:' ? https : http;

  return await new Promise((resolve, reject) => {
    let settled = false;
    const finishErr = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const upstreamReq = transport.request(
      parsedTarget,
      {
        method: 'POST',
        headers,
      },
      (upstreamRes) => {
        const chunks: Buffer[] = [];
        upstreamRes.on('data', (chunk: Buffer | string) => {
          chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        });
        upstreamRes.on('end', () => {
          if (settled) return;
          settled = true;
          resolve({
            status: upstreamRes.statusCode || 200,
            contentType: String(upstreamRes.headers['content-type'] || 'application/json; charset=utf-8'),
            body: Buffer.concat(chunks).toString('utf-8'),
          });
        });
        upstreamRes.on('error', (err) => finishErr(err));
      }
    );

    upstreamReq.on('error', (err) => finishErr(err));

    const onClientAbort = () => {
      upstreamReq.destroy();
      finishErr(new Error('Subida cancelada por el cliente'));
    };
    const onClientError = (err: Error) => {
      upstreamReq.destroy();
      finishErr(err);
    };
    req.once('aborted', onClientAbort);
    req.once('error', onClientError);

    upstreamReq.write(keyPart);
    req.pipe(upstreamReq);
    req.resume();
  });
}

export async function resolveUqloadUploadServer(apiKey: string, apiBase = UQLOAD_API_BASE): Promise<string> {
  const base = apiBase.replace(/\/+$/, '');
  const res = await fetch(`${base}/upload/server?key=${encodeURIComponent(apiKey)}`, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept: 'application/json, text/plain, */*',
    },
  });

  const text = await res.text();
  let parsed: { status?: number; msg?: string; result?: string } | null = null;
  try {
    parsed = JSON.parse(text) as { status?: number; msg?: string; result?: string };
  } catch {
    throw new Error(`Respuesta inválida de upload/server (${res.status})`);
  }

  if (!parsed || typeof parsed.result !== 'string' || !/^https?:\/\//i.test(parsed.result.trim())) {
    throw new Error(parsed?.msg || `No se pudo obtener el servidor de subida (status ${parsed?.status ?? res.status})`);
  }

  return parsed.result.trim();
}

export interface HandleUqloadOptions {
  apiBase?: string;
}

/**
 * Handles internal `/api/uqload`, `/api/uqload/upload`, and `/api/uqload/sub` routes
 * by reading `API_key_uqload` strictly on the server side.
 */
export async function handleUqloadRequest(
  req: IncomingMessage,
  res: ServerResponse,
  routeKey: string,
  searchParams: URLSearchParams,
  options: HandleUqloadOptions = {}
): Promise<boolean> {
  if (routeKey !== '/uqload' && routeKey !== '/uqload/upload' && routeKey !== '/uqload/sub') {
    return false;
  }

  const apiKey = getUqloadApiKey();
  if (!apiKey) {
    sendJson(res, 500, {
      status: 500,
      msg: 'Falta configurar la variable de entorno API_key_uqload en el servidor',
      error: 'Falta configurar la variable de entorno API_key_uqload en el servidor',
    });
    return true;
  }

  const apiBase = (options.apiBase || UQLOAD_API_BASE).replace(/\/+$/, '');

  if (routeKey === '/uqload/upload' || routeKey === '/uqload/sub') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { status: 405, msg: 'Método no permitido', error: 'Método no permitido' });
      return true;
    }

    // Pause immediately before any async call so incoming multipart stream chunks are preserved
    req.pause();

    try {
      const targetUrl =
        routeKey === '/uqload/sub'
          ? `${apiBase}/upload/sub`
          : await resolveUqloadUploadServer(apiKey, apiBase);

      const upstream = await streamMultipartWithKey(req, targetUrl, apiKey);
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', upstream.contentType);
      res.end(upstream.body);
    } catch (err: unknown) {
      req.resume();
      const message = err instanceof Error ? err.message : 'Error al subir archivo a Uqload';
      sendJson(res, 502, { status: 502, msg: message, error: message });
    }
    return true;
  }

  // Standard Uqload JSON GET API proxy (`/api/uqload?endpoint=...`)
  const endpoint = searchParams.get('endpoint') || '';
  if (!isAllowedUqloadEndpoint(endpoint)) {
    sendJson(res, 400, {
      status: 400,
      msg: 'Endpoint de Uqload no permitido o faltante',
      error: 'Endpoint de Uqload no permitido o faltante',
    });
    return true;
  }

  try {
    const targetUrl = buildUqloadTargetUrl(endpoint, apiKey, searchParams, apiBase);
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
      },
    });

    const text = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
    res.end(text);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al conectar con la API de Uqload';
    sendJson(res, 502, { status: 502, msg: message, error: message });
  }

  return true;
}
