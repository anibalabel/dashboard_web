import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const MAX_TORRENT_BYTES = Number(process.env.MAX_TORRENT_UPLOAD_BYTES || 25 * 1024 * 1024);
const INDEX_FILENAME = 'torrents.json';

export interface TorrentRecord {
  id: string;
  title: string;
  originalFilename: string;
  storedFilename: string;
  size: number;
  createdAt: string;
  updatedAt: string;
}

class TorrentHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function resolveTorrentsDir(staticDir: string, overrideDir?: string): string {
  if (overrideDir && overrideDir.trim()) {
    return path.resolve(overrideDir);
  }
  const envDir = process.env.TORRENTS_DIR?.trim();
  if (envDir) {
    return path.resolve(envDir);
  }
  return path.join(path.dirname(path.resolve(staticDir)), 'torrents');
}

export function stripTorrentExtension(filename: string): string {
  return filename.replace(/\.torrent$/i, '').trim();
}

export function buildStoredTorrentFilename(baseTitle: string, id: string): string {
  const ascii = baseTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .slice(0, 80);

  const prefix = ascii || 'archivo';
  return `${prefix}-${id}.torrent`;
}

/**
 * Extrae `info['name.utf-8']` o `info.name` de un archivo `.torrent` codificado en bencode.
 * Devuelve `null` si el archivo no tiene una estructura bencode válida o carece de nombre.
 */
export function extractTorrentTitleFromBuffer(buffer: Buffer): string | null {
  if (!buffer || buffer.length < 2 || buffer[0] !== 0x64 /* 'd' */) {
    return null;
  }

  let offset = 0;

  function readByteString(): Buffer | null {
    const colonIdx = buffer.indexOf(0x3a /* ':' */, offset);
    if (colonIdx === -1 || colonIdx === offset) return null;
    const lenStr = buffer.subarray(offset, colonIdx).toString('ascii');
    if (!/^\d+$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const start = colonIdx + 1;
    const end = start + len;
    if (!Number.isSafeInteger(end) || end > buffer.length) return null;
    offset = end;
    return buffer.subarray(start, end);
  }

  function skipValue(depth: number): boolean {
    if (depth > 20 || offset >= buffer.length) return false;
    const ch = buffer[offset];
    if (ch === 0x69 /* 'i' */) {
      const endIdx = buffer.indexOf(0x65 /* 'e' */, offset + 1);
      if (endIdx === -1) return false;
      offset = endIdx + 1;
      return true;
    }
    if (ch === 0x6c /* 'l' */) {
      offset += 1;
      while (offset < buffer.length && buffer[offset] !== 0x65 /* 'e' */) {
        if (!skipValue(depth + 1)) return false;
      }
      if (offset >= buffer.length || buffer[offset] !== 0x65) return false;
      offset += 1;
      return true;
    }
    if (ch === 0x64 /* 'd' */) {
      offset += 1;
      while (offset < buffer.length && buffer[offset] !== 0x65 /* 'e' */) {
        if (!readByteString()) return false;
        if (!skipValue(depth + 1)) return false;
      }
      if (offset >= buffer.length || buffer[offset] !== 0x65) return false;
      offset += 1;
      return true;
    }
    if (ch >= 0x30 && ch <= 0x39) {
      return readByteString() !== null;
    }
    return false;
  }

  try {
    offset = 1; // skip root 'd'
    while (offset < buffer.length && buffer[offset] !== 0x65 /* 'e' */) {
      const keyBuf = readByteString();
      if (!keyBuf) return null;
      const key = keyBuf.toString('utf-8');

      if (key === 'info') {
        if (offset >= buffer.length || buffer[offset] !== 0x64 /* 'd' */) {
          return null;
        }
        offset += 1;
        let utf8Name: string | null = null;
        let defaultName: string | null = null;

        while (offset < buffer.length && buffer[offset] !== 0x65 /* 'e' */) {
          const infoKeyBuf = readByteString();
          if (!infoKeyBuf) break;
          const infoKey = infoKeyBuf.toString('utf-8');

          if ((infoKey === 'name.utf-8' || infoKey === 'name') && offset < buffer.length && buffer[offset] >= 0x30 && buffer[offset] <= 0x39) {
            const valBuf = readByteString();
            if (!valBuf) break;
            const decoded = valBuf.subarray(0, 512).toString('utf-8').trim();
            if (decoded) {
              if (infoKey === 'name.utf-8') {
                utf8Name = decoded;
              } else {
                defaultName = decoded;
              }
            }
          } else {
            if (!skipValue(1)) break;
          }
        }
        return utf8Name || defaultName || null;
      }

      if (!skipValue(1)) return null;
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeTorrentQueryText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[._:/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesTorrentFilter(item: Pick<TorrentRecord, 'title' | 'originalFilename'>, query: string): boolean {
  const cleanQuery = normalizeTorrentQueryText(query);
  if (!cleanQuery) return true;

  const titleNorm = normalizeTorrentQueryText(item.title);
  const fileNorm = normalizeTorrentQueryText(stripTorrentExtension(item.originalFilename));
  const combined = `${titleNorm} ${fileNorm}`;
  const compactQuery = cleanQuery.replace(/\s+/g, '');
  const compactCombined = combined.replace(/\s+/g, '');

  if (compactQuery && compactCombined.includes(compactQuery)) {
    return true;
  }

  const tokens = cleanQuery.split(' ').filter(Boolean);
  return tokens.every((token) => combined.includes(token));
}

function getIndexPath(torrentsDir: string): string {
  return path.join(torrentsDir, INDEX_FILENAME);
}

export function loadTorrentIndex(torrentsDir: string): TorrentRecord[] {
  const indexPath = getIndexPath(torrentsDir);
  if (!fs.existsSync(indexPath)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(indexPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is TorrentRecord => {
        return (
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof entry.id === 'string' &&
          typeof entry.title === 'string' &&
          typeof entry.storedFilename === 'string'
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export function saveTorrentIndex(torrentsDir: string, records: TorrentRecord[]): void {
  fs.mkdirSync(torrentsDir, { recursive: true });
  const indexPath = getIndexPath(torrentsDir);
  const tmpPath = path.join(torrentsDir, `.tmp-${INDEX_FILENAME}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2) + '\n', 'utf-8');
  fs.renameSync(tmpPath, indexPath);
}

function extractBoundary(contentType?: string): string | null {
  if (!contentType || !/multipart\/form-data/i.test(contentType)) {
    return null;
  }
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  return (match?.[1] || match?.[2] || '').trim() || null;
}

function parsePartHeaders(headerText: string): { name?: string; filename?: string } {
  const dispLine = headerText
    .split(/\r?\n/)
    .find((line) => /^content-disposition\s*:/i.test(line));
  if (!dispLine) return {};

  const nameMatch = dispLine.match(/\bname="([^"]*)"/i);
  const filenameMatch = dispLine.match(/\bfilename="([^"]*)"/i);
  return {
    name: nameMatch?.[1],
    filename: filenameMatch?.[1],
  };
}

function splitBuffer(buf: Buffer, delimiter: Buffer): Buffer[] {
  const parts: Buffer[] = [];
  let searchFrom = 0;
  while (searchFrom <= buf.length) {
    const idx = buf.indexOf(delimiter, searchFrom);
    if (idx === -1) {
      parts.push(buf.subarray(searchFrom));
      break;
    }
    parts.push(buf.subarray(searchFrom, idx));
    searchFrom = idx + delimiter.length;
  }
  return parts;
}

async function readRequestBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const rawChunk of req) {
    const chunk = typeof rawChunk === 'string' ? Buffer.from(rawChunk) : (rawChunk as Buffer);
    total += chunk.length;
    if (total > maxBytes) {
      throw new TorrentHttpError(413, 'El archivo .torrent excede el tamaño máximo permitido');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function parseMultipartPayload(
  body: Buffer,
  contentType?: string
): { fields: Record<string, string>; file?: { filename: string; data: Buffer } } {
  const boundary = extractBoundary(contentType);
  if (!boundary) {
    throw new TorrentHttpError(400, 'Solicitud multipart inválida');
  }

  const boundaryBuf = Buffer.from(`--${boundary}`);
  const sections = splitBuffer(body, boundaryBuf);
  const fields: Record<string, string> = {};
  let uploadedFile: { filename: string; data: Buffer } | undefined;

  for (let i = 1; i < sections.length; i++) {
    let part = sections[i];
    if (part.length >= 2 && part[0] === 0x2d && part[1] === 0x2d) {
      break; // closing boundary '--'
    }
    if (part.length >= 2 && part[0] === 0x0d && part[1] === 0x0a) {
      part = part.subarray(2);
    }
    if (part.length >= 2 && part[part.length - 2] === 0x0d && part[part.length - 1] === 0x0a) {
      part = part.subarray(0, part.length - 2);
    }

    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;

    const headerText = part.subarray(0, headerEnd).toString('utf-8');
    const partBody = part.subarray(headerEnd + 4);
    const disp = parsePartHeaders(headerText);

    if (disp.filename !== undefined) {
      if (!uploadedFile) {
        uploadedFile = {
          filename: path.basename(disp.filename),
          data: partBody,
        };
      }
    } else if (disp.name) {
      fields[disp.name] = partBody.toString('utf-8').trim();
    }
  }

  return { fields, file: uploadedFile };
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const raw = await readRequestBody(req, 1024 * 1024);
  const text = raw.toString('utf-8').trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    throw new TorrentHttpError(400, 'JSON inválido');
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.end(JSON.stringify(body));
}

function buildPublicTorrentItem(req: IncomingMessage, record: TorrentRecord) {
  const downloadPath = `/torrents/${encodeURIComponent(record.storedFilename)}`;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const downloadUrl = host ? `${proto}://${host}${downloadPath}` : downloadPath;

  return {
    ...record,
    downloadPath,
    downloadUrl,
  };
}

/**
 * Sirve archivos `.torrent` guardados en `torrentsDir` bajo la ruta pública `/torrents/<archivo>.torrent`.
 */
export async function handleTorrentFileRequest(
  req: IncomingMessage,
  res: ServerResponse,
  torrentsDir: string,
  pathname: string
): Promise<boolean> {
  if (!pathname.startsWith('/torrents/')) {
    return false;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Método no permitido' });
    return true;
  }

  const rawSegment = pathname.slice('/torrents/'.length);
  let decodedName = '';
  try {
    decodedName = decodeURIComponent(rawSegment);
  } catch {
    res.statusCode = 400;
    res.end('Bad Request');
    return true;
  }

  if (
    !decodedName ||
    decodedName.includes('/') ||
    decodedName.includes('\\') ||
    decodedName.includes('..') ||
    !/\.torrent$/i.test(decodedName)
  ) {
    res.statusCode = 400;
    res.end('Nombre de archivo inválido');
    return true;
  }

  const resolvedDir = path.resolve(torrentsDir);
  const filePath = path.resolve(resolvedDir, decodedName);
  const dirPrefix = resolvedDir.endsWith(path.sep) ? resolvedDir : `${resolvedDir}${path.sep}`;

  if (!filePath.startsWith(dirPrefix) || !fs.existsSync(filePath)) {
    sendJson(res, 404, { error: 'Archivo .torrent no encontrado' });
    return true;
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    sendJson(res, 404, { error: 'Archivo .torrent no encontrado' });
    return true;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-bittorrent');
  res.setHeader('Content-Length', stat.size);
  res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
  res.setHeader('Cache-Control', 'no-cache');

  if (req.method === 'HEAD') {
    res.end();
    return true;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'No se pudo leer el archivo .torrent' });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
  return true;
}

/**
 * Maneja `/api/torrent`: listar, subir (.torrent), editar título y eliminar.
 */
export async function handleTorrentApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  torrentsDir: string,
  searchParams?: URLSearchParams
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }

  try {
    if (method === 'GET') {
      const q = searchParams?.get('q') || '';
      const allItems = loadTorrentIndex(torrentsDir).filter((item) => matchesTorrentFilter(item, q));
      sendJson(res, 200, {
        success: true,
        items: allItems.map((item) => buildPublicTorrentItem(req, item)),
      });
      return;
    }

    if (method === 'POST') {
      const body = await readRequestBody(req, MAX_TORRENT_BYTES + 256 * 1024);
      const contentType = req.headers['content-type'] ? String(req.headers['content-type']) : undefined;
      const { fields, file } = parseMultipartPayload(body, contentType);

      if (!file || !file.filename) {
        throw new TorrentHttpError(400, 'No se recibió ningún archivo .torrent');
      }
      if (path.extname(file.filename).toLowerCase() !== '.torrent') {
        throw new TorrentHttpError(400, 'El archivo debe tener extensión .torrent');
      }
      if (file.data.length === 0) {
        throw new TorrentHttpError(400, 'El archivo .torrent está vacío');
      }
      if (file.data.length > MAX_TORRENT_BYTES) {
        throw new TorrentHttpError(413, 'El archivo .torrent excede el tamaño máximo permitido');
      }

      const id = crypto.randomBytes(6).toString('hex');
      const filenameTitle = stripTorrentExtension(file.filename);
      const parsedTitle = extractTorrentTitleFromBuffer(file.data);
      const explicitTitle = fields.title?.trim();
      const title = explicitTitle || parsedTitle || filenameTitle || `torrent-${id}`;

      const storedFilename = buildStoredTorrentFilename(explicitTitle || filenameTitle || parsedTitle || 'archivo', id);

      fs.mkdirSync(torrentsDir, { recursive: true });
      const targetPath = path.join(torrentsDir, storedFilename);
      const tmpPath = path.join(torrentsDir, `.tmp-${storedFilename}`);
      fs.writeFileSync(tmpPath, file.data);
      fs.renameSync(tmpPath, targetPath);

      const now = new Date().toISOString();
      const record: TorrentRecord = {
        id,
        title,
        originalFilename: file.filename,
        storedFilename,
        size: file.data.length,
        createdAt: now,
        updatedAt: now,
      };

      const existing = loadTorrentIndex(torrentsDir);
      saveTorrentIndex(torrentsDir, [record, ...existing]);

      sendJson(res, 200, {
        success: true,
        item: buildPublicTorrentItem(req, record),
      });
      return;
    }

    if (method === 'PUT' || method === 'PATCH') {
      const payload = await readJsonBody(req);
      const id = typeof payload.id === 'string' ? payload.id.trim() : '';
      const newTitle = typeof payload.title === 'string' ? payload.title.trim() : '';

      if (!id) {
        throw new TorrentHttpError(400, 'Falta el parámetro id');
      }
      if (!newTitle) {
        throw new TorrentHttpError(400, 'El título no puede estar vacío');
      }

      const records = loadTorrentIndex(torrentsDir);
      const targetIndex = records.findIndex((item) => item.id === id);
      if (targetIndex === -1) {
        throw new TorrentHttpError(404, 'Torrent no encontrado');
      }

      const updated: TorrentRecord = {
        ...records[targetIndex],
        title: newTitle,
        updatedAt: new Date().toISOString(),
      };
      records[targetIndex] = updated;
      saveTorrentIndex(torrentsDir, records);

      sendJson(res, 200, {
        success: true,
        item: buildPublicTorrentItem(req, updated),
      });
      return;
    }

    if (method === 'DELETE') {
      let id = searchParams?.get('id')?.trim() || '';
      if (!id) {
        const payload = await readJsonBody(req);
        if (typeof payload.id === 'string') {
          id = payload.id.trim();
        }
      }
      if (!id) {
        throw new TorrentHttpError(400, 'Falta el parámetro id para eliminar');
      }

      const records = loadTorrentIndex(torrentsDir);
      const target = records.find((item) => item.id === id);
      if (!target) {
        throw new TorrentHttpError(404, 'Torrent no encontrado');
      }

      const remaining = records.filter((item) => item.id !== id);
      saveTorrentIndex(torrentsDir, remaining);

      const filePath = path.join(torrentsDir, path.basename(target.storedFilename));
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch {
        // Metadata already removed cleanly; ignore orphan file error
      }

      sendJson(res, 200, {
        success: true,
        deletedId: id,
      });
      return;
    }

    sendJson(res, 405, { success: false, error: 'Método no permitido' });
  } catch (err: unknown) {
    if (err instanceof TorrentHttpError) {
      sendJson(res, err.status, { success: false, error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : 'Error interno en el gestor de torrents';
    sendJson(res, 500, { success: false, error: message });
  }
}
