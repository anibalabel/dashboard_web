import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createNodeAppServer } from '../../server/nodeApp';
import {
  buildStoredTorrentFilename,
  extractTorrentTitleFromBuffer,
  matchesTorrentFilter,
} from '../../server/torrentHandler';
import { formatTorrentSize, matchesTorrentQuery } from '../lib/torrentUtils';

function bencodeString(value: string): Buffer {
  const buf = Buffer.from(value, 'utf-8');
  return Buffer.concat([Buffer.from(`${buf.length}:`, 'ascii'), buf]);
}

function createSampleTorrentBuffer(name: string, utf8Name?: string): Buffer {
  const infoParts: Buffer[] = [
    bencodeString('length'),
    Buffer.from('i1024e', 'ascii'),
    bencodeString('name'),
    bencodeString(name),
  ];
  if (utf8Name) {
    infoParts.push(bencodeString('name.utf-8'), bencodeString(utf8Name));
  }
  infoParts.push(bencodeString('piece length'), Buffer.from('i16384e', 'ascii'));
  infoParts.push(bencodeString('pieces'), Buffer.from('20:01234567890123456789', 'ascii'));

  return Buffer.concat([
    Buffer.from('d', 'ascii'),
    bencodeString('announce'),
    bencodeString('https://tracker.example.com/announce'),
    bencodeString('info'),
    Buffer.from('d', 'ascii'),
    ...infoParts,
    Buffer.from('ee', 'ascii'),
  ]);
}

function buildTorrentMultipart(filename: string, data: Buffer, title?: string): { boundary: string; body: Buffer } {
  const boundary = '----TorrentBoundary7890';
  const chunks: Buffer[] = [];
  if (title !== undefined) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\n${title}\r\n`));
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/x-bittorrent\r\n\r\n`
    ),
    data,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  );
  return { boundary, body: Buffer.concat(chunks) };
}

async function listenEphemeral(server: http.Server): Promise<number> {
  return await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') resolve(addr.port);
      else reject(new Error('No se pudo obtener el puerto'));
    });
  });
}

describe('Torrent Helpers & End-to-End API', () => {
  const tempDirs: string[] = [];
  const servers: http.Server[] = [];

  afterEach(async () => {
    for (const s of servers.splice(0)) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
    for (const d of tempDirs.splice(0)) {
      fs.rmSync(d, { recursive: true, force: true });
    }
  });

  it('extractTorrentTitleFromBuffer lee info.name e info["name.utf-8"] sin fallar en buffers inválidos', () => {
    const simple = createSampleTorrentBuffer('Dune.Parte.Dos.2024.1080p');
    expect(extractTorrentTitleFromBuffer(simple)).toBe('Dune.Parte.Dos.2024.1080p');

    const withUtf8 = createSampleTorrentBuffer('Pelicula_ASCII', 'Película Especial (2026) [LAT]');
    expect(extractTorrentTitleFromBuffer(withUtf8)).toBe('Película Especial (2026) [LAT]');

    expect(extractTorrentTitleFromBuffer(Buffer.from('no-es-bencode'))).toBeNull();
    expect(buildStoredTorrentFilename('Película: Acción #1', 'abc123')).toBe('Pelicula-Accion-1-abc123.torrent');
  });

  it('matchesTorrentQuery y matchesTorrentFilter buscan por nombre o título parecido', () => {
    const item = {
      title: 'Spider-Man: Sin Camino a Casa (2021) 1080p',
      originalFilename: 'spider_man_latino_hd.torrent',
    };

    expect(matchesTorrentQuery(item, '')).toBe(true);
    expect(matchesTorrentQuery(item, 'spiderman')).toBe(true);
    expect(matchesTorrentQuery(item, 'camino 1080p')).toBe(true);
    expect(matchesTorrentQuery(item, 'latino hd')).toBe(true);
    expect(matchesTorrentQuery(item, 'batman')).toBe(false);

    expect(matchesTorrentFilter(item, 'sin camino')).toBe(true);
    expect(matchesTorrentFilter(item, 'inexistente')).toBe(false);
    expect(formatTorrentSize(1536)).toBe('1.5 KB');
  });

  it('sube .torrent, lista, busca, descarga, edita título y elimina archivos en servidor', async () => {
    const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-torrent-'));
    tempDirs.push(rootTmp);
    const distDir = path.join(rootTmp, 'dist');
    const torrentsDir = path.join(rootTmp, 'torrents');
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<html></html>', 'utf-8');

    const server = createNodeAppServer({ distDir, torrentsDir });
    servers.push(server);
    const port = await listenEphemeral(server);
    const base = `http://127.0.0.1:${port}`;

    // 1. Rechaza extensión distinta de .torrent
    const badFile = buildTorrentMultipart('virus.exe', Buffer.from('MZ123'));
    const badRes = await fetch(`${base}/api/torrent`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${badFile.boundary}` },
      body: badFile.body,
    });
    expect(badRes.status).toBe(400);

    // 2. Sube .torrent leyendo título desde bencode
    const torrent1Bytes = createSampleTorrentBuffer('Avatar.El.Sentido.Del.Agua.2022');
    const upload1 = buildTorrentMultipart('avatar2.torrent', torrent1Bytes);
    const res1 = await fetch(`${base}/api/torrent`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${upload1.boundary}` },
      body: upload1.body,
    });
    expect(res1.status).toBe(200);
    const json1 = (await res1.json()) as {
      success: boolean;
      item: { id: string; title: string; storedFilename: string; downloadPath: string; downloadUrl: string };
    };
    expect(json1.success).toBe(true);
    expect(json1.item.title).toBe('Avatar.El.Sentido.Del.Agua.2022');
    expect(json1.item.downloadPath).toMatch(/^\/torrents\/.*\.torrent$/);
    expect(json1.item.downloadUrl).toContain(json1.item.downloadPath);

    // 3. Sube segundo .torrent con título personalizado
    const torrent2Bytes = createSampleTorrentBuffer('internal_raw_name');
    const upload2 = buildTorrentMultipart('matrix_4k.torrent', torrent2Bytes, 'The Matrix (1999) 4K Latino');
    const res2 = await fetch(`${base}/api/torrent`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${upload2.boundary}` },
      body: upload2.body,
    });
    expect(res2.status).toBe(200);
    const json2 = (await res2.json()) as {
      success: boolean;
      item: { id: string; title: string; downloadPath: string };
    };
    expect(json2.item.title).toBe('The Matrix (1999) 4K Latino');

    // 4. Listar y filtrar con ?q=
    const listRes = await fetch(`${base}/api/torrent`);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { success: boolean; items: Array<{ id: string; title: string }> };
    expect(listJson.items).toHaveLength(2);

    const searchRes = await fetch(`${base}/api/torrent?q=${encodeURIComponent('matrix latino')}`);
    const searchJson = (await searchRes.json()) as { items: Array<{ id: string; title: string }> };
    expect(searchJson.items).toHaveLength(1);
    expect(searchJson.items[0].id).toBe(json2.item.id);

    // 5. Descarga directa del .torrent + bloqueo de traversal
    const downloadRes = await fetch(`${base}${json1.item.downloadPath}`);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get('content-type')).toBe('application/x-bittorrent');
    expect(Buffer.from(await downloadRes.arrayBuffer())).toEqual(torrent1Bytes);

    const traversalRes = await fetch(`${base}/torrents/..%2Ftorrents.json`);
    expect(traversalRes.status).toBe(400);

    // 6. Editar título manteniendo enlace de descarga estable
    const editRes = await fetch(`${base}/api/torrent`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: json1.item.id, title: 'Avatar 2 (LAT 1080p)' }),
    });
    expect(editRes.status).toBe(200);
    const editJson = (await editRes.json()) as {
      success: boolean;
      item: { title: string; downloadPath: string };
    };
    expect(editJson.item.title).toBe('Avatar 2 (LAT 1080p)');
    expect(editJson.item.downloadPath).toBe(json1.item.downloadPath);

    // 7. Eliminar torrent y verificar que se borra archivo físico y registro
    const delRes = await fetch(`${base}/api/torrent?id=${encodeURIComponent(json1.item.id)}`, {
      method: 'DELETE',
    });
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(path.join(torrentsDir, json1.item.storedFilename))).toBe(false);

    const afterDelDownload = await fetch(`${base}${json1.item.downloadPath}`);
    expect(afterDelDownload.status).toBe(404);

    const finalListRes = await fetch(`${base}/api/torrent`);
    const finalListJson = (await finalListRes.json()) as { items: Array<{ id: string }> };
    expect(finalListJson.items.map((x) => x.id)).toEqual([json2.item.id]);
  });
});
