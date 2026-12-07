import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildPrependedKeyPart,
  buildUqloadTargetUrl,
  extractMultipartBoundary,
  getUqloadApiKey,
  handleUqloadRequest,
  isAllowedUqloadEndpoint,
} from '../../server/uqloadHandler';
import { formatUqloadBytes, formatUqloadDuration, getUqloadEmbedUrl } from '../services/uqload';

async function listenEphemeral(server: http.Server): Promise<number> {
  return await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        resolve(addr.port);
      } else {
        reject(new Error('No se pudo abrir puerto'));
      }
    });
  });
}

describe('Uqload Helpers & Formatters', () => {
  it('formatea URL embed canónica, duración y tamaño', () => {
    expect(getUqloadEmbedUrl('fb5asfuj2snh')).toBe('https://uqload.vc/embed-fb5asfuj2snh.html');
    expect(getUqloadEmbedUrl('https://uqload.is/embed-xbsidtff7mme.html')).toBe(
      'https://uqload.vc/embed-xbsidtff7mme.html'
    );
    expect(formatUqloadDuration(95)).toBe('1:35');
    expect(formatUqloadDuration(3665)).toBe('1:01:05');
    expect(formatUqloadBytes(1536)).toBe('1.50 KB');
  });

  it('valida allowlist de endpoints oficiales y construye URL con API_key_uqload', () => {
    expect(isAllowedUqloadEndpoint('account/info')).toBe(true);
    expect(isAllowedUqloadEndpoint('folder/create')).toBe(true);
    expect(isAllowedUqloadEndpoint('file/edit')).toBe(true);
    expect(isAllowedUqloadEndpoint('file/clone')).toBe(true);
    expect(isAllowedUqloadEndpoint('../etc/passwd')).toBe(false);
    expect(isAllowedUqloadEndpoint('custom/arbitrary')).toBe(false);

    const sp = new URLSearchParams('endpoint=folder/list&key=spoofed&fld_id=25&files=1');
    const url = buildUqloadTargetUrl('folder/list', 'REAL_KEY_123', sp);
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://uqload.vc/api/folder/list');
    expect(parsed.searchParams.get('key')).toBe('REAL_KEY_123');
    expect(parsed.searchParams.get('fld_id')).toBe('25');
    expect(parsed.searchParams.get('files')).toBe('1');
    expect(parsed.searchParams.get('endpoint')).toBeNull();
  });

  it('extrae API_key_uqload sin espacios accidentales', () => {
    expect(getUqloadApiKey({ API_key_uqload: '  secret123  ' })).toBe('secret123');
    expect(getUqloadApiKey({ API_KEY_UQLOAD: 'fallbackKey' })).toBe('fallbackKey');
    expect(getUqloadApiKey({})).toBe('');
  });

  it('extrae boundary multipart y construye bloque key válido', () => {
    const boundary = extractMultipartBoundary('multipart/form-data; boundary=----FormBoundaryABC');
    expect(boundary).toBe('----FormBoundaryABC');
    const part = buildPrependedKeyPart(boundary!, 'my_api_key').toString('utf-8');
    expect(part).toBe('------FormBoundaryABC\r\nContent-Disposition: form-data; name="key"\r\n\r\nmy_api_key\r\n');
  });
});

describe('Uqload Backend Proxy & Streaming Multipart Upload', () => {
  const servers: http.Server[] = [];
  const prevKey = process.env.API_key_uqload;

  afterEach(async () => {
    if (prevKey === undefined) delete process.env.API_key_uqload;
    else process.env.API_key_uqload = prevKey;

    for (const s of servers.splice(0)) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
  });

  it('devuelve error 500 claro si falta API_key_uqload y 400 para endpoints inválidos', async () => {
    delete process.env.API_key_uqload;
    delete process.env.API_KEY_UQLOAD;

    const appServer = http.createServer(async (req, res) => {
      const parsed = new URL(req.url || '/', 'http://localhost');
      const handled = await handleUqloadRequest(req, res, parsed.pathname.replace(/^\/api/, ''), parsed.searchParams);
      if (!handled) {
        res.statusCode = 404;
        res.end();
      }
    });
    servers.push(appServer);
    const port = await listenEphemeral(appServer);

    const noKeyRes = await fetch(`http://127.0.0.1:${port}/api/uqload?endpoint=account/info`);
    expect(noKeyRes.status).toBe(500);
    const noKeyJson = (await noKeyRes.json()) as { error: string };
    expect(noKeyJson.error).toContain('API_key_uqload');

    process.env.API_key_uqload = 'TEST_UQLOAD_KEY';
    const badEpRes = await fetch(`http://127.0.0.1:${port}/api/uqload?endpoint=evil/hack`);
    expect(badEpRes.status).toBe(400);
  });

  it('reenvía llamadas GET con API_key_uqload y hace streaming de video y subtítulo sin corromper bytes', async () => {
    process.env.API_key_uqload = 'TEST_UQLOAD_SECRET';
    let capturedUploadBody = '';
    let capturedContentLengthHeader = '';
    let capturedSubBody = '';

    const mockUpstream = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (url.pathname === '/api/folder/create') {
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            msg: 'OK',
            status: 200,
            keySeen: url.searchParams.get('key'),
            nameSeen: url.searchParams.get('name'),
            result: { fld_id: '29' },
          })
        );
        return;
      }

      if (url.pathname === '/api/upload/server') {
        const addr = mockUpstream.address();
        const upPort = addr && typeof addr === 'object' ? addr.port : 0;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            msg: 'OK',
            status: 200,
            result: `http://127.0.0.1:${upPort}/upload/01`,
          })
        );
        return;
      }

      if (url.pathname === '/upload/01' && req.method === 'POST') {
        capturedContentLengthHeader = String(req.headers['content-length'] || '');
        const chunks: Buffer[] = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const buf = Buffer.concat(chunks);
          capturedUploadBody = buf.toString('utf-8');
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              msg: 'OK',
              status: 200,
              receivedBytes: buf.length,
              files: [{ filecode: 'u9150wqzvhxj', filename: 'clip.mp4', status: 'OK' }],
            })
          );
        });
        return;
      }

      if (url.pathname === '/api/upload/sub' && req.method === 'POST') {
        const chunks: Buffer[] = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          capturedSubBody = Buffer.concat(chunks).toString('utf-8');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ msg: 'OK', status: 200 }));
        });
        return;
      }

      res.statusCode = 404;
      res.end('not found');
    });
    servers.push(mockUpstream);
    const upPort = await listenEphemeral(mockUpstream);

    const appServer = http.createServer(async (req, res) => {
      const parsed = new URL(req.url || '/', 'http://127.0.0.1');
      const handled = await handleUqloadRequest(
        req,
        res,
        parsed.pathname.replace(/^\/api/, ''),
        parsed.searchParams,
        { apiBase: `http://127.0.0.1:${upPort}/api` }
      );
      if (!handled) {
        res.statusCode = 404;
        res.end();
      }
    });
    servers.push(appServer);
    const appPort = await listenEphemeral(appServer);

    // 1. Folder Create proxy
    const createRes = await fetch(
      `http://127.0.0.1:${appPort}/api/uqload?endpoint=folder/create&name=Peliculas%20HD&parent_id=0`
    );
    expect(createRes.status).toBe(200);
    expect(await createRes.json()).toEqual({
      msg: 'OK',
      status: 200,
      keySeen: 'TEST_UQLOAD_SECRET',
      nameSeen: 'Peliculas HD',
      result: { fld_id: '29' },
    });

    // 2. Streaming Video Upload
    const boundary = '----TestUploadBoundary999';
    const multipartPayload = Buffer.from(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file_title"\r\n\r\nMi Pelicula\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="fld_id"\r\n\r\n29\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="clip.mp4"\r\n` +
        `Content-Type: video/mp4\r\n\r\nFAKE_MP4_STREAM_DATA\r\n` +
        `--${boundary}--\r\n`,
      'utf-8'
    );

    const uploadRes = await fetch(`http://127.0.0.1:${appPort}/api/uqload/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(multipartPayload.length),
      },
      body: multipartPayload,
    });
    expect(uploadRes.status).toBe(200);
    const uploadJson = (await uploadRes.json()) as {
      status: number;
      receivedBytes: number;
      files: Array<{ filecode: string }>;
    };
    expect(uploadJson.status).toBe(200);
    expect(uploadJson.files[0].filecode).toBe('u9150wqzvhxj');
    expect(Number(capturedContentLengthHeader)).toBe(uploadJson.receivedBytes);
    expect(capturedUploadBody).toContain('name="key"\r\n\r\nTEST_UQLOAD_SECRET\r\n');
    expect(capturedUploadBody).toContain('name="file_title"\r\n\r\nMi Pelicula\r\n');
    expect(capturedUploadBody).toContain('FAKE_MP4_STREAM_DATA');

    // 3. Subtitle Upload
    const subPayload = Buffer.from(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file_code"\r\n\r\nu9150wqzvhxj\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="sub_lang"\r\n\r\nspa\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="sub_file"; filename="es.srt"\r\n` +
        `Content-Type: text/plain\r\n\r\n1\n00:00:01,000 --> 00:00:03,000\nHola\r\n` +
        `--${boundary}--\r\n`,
      'utf-8'
    );

    const subRes = await fetch(`http://127.0.0.1:${appPort}/api/uqload/sub`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(subPayload.length),
      },
      body: subPayload,
    });
    expect(subRes.status).toBe(200);
    expect(capturedSubBody).toContain('name="key"\r\n\r\nTEST_UQLOAD_SECRET\r\n');
    expect(capturedSubBody).toContain('u9150wqzvhxj');
  });
});
