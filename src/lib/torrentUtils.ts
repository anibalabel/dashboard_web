export interface TorrentItem {
  id: string;
  title: string;
  originalFilename: string;
  storedFilename: string;
  size: number;
  createdAt: string;
  updatedAt: string;
  downloadPath: string;
  downloadUrl: string;
}

export function normalizeTorrentSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[._:/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Filtra un `.torrent` comparando por título o nombre original parecido
 * (sin distinguir mayúsculas, acentos ni separadores como puntos o guiones).
 */
export function matchesTorrentQuery(
  item: Pick<TorrentItem, 'title' | 'originalFilename'>,
  query: string
): boolean {
  const cleanQuery = normalizeTorrentSearchText(query);
  if (!cleanQuery) return true;

  const cleanTitle = normalizeTorrentSearchText(item.title);
  const cleanFilename = normalizeTorrentSearchText(
    item.originalFilename.replace(/\.torrent$/i, '')
  );
  const combined = `${cleanTitle} ${cleanFilename}`;
  const compactQuery = cleanQuery.replace(/\s+/g, '');
  const compactCombined = combined.replace(/\s+/g, '');

  if (compactQuery && compactCombined.includes(compactQuery)) {
    return true;
  }

  const tokens = cleanQuery.split(' ').filter(Boolean);
  return tokens.every((token) => combined.includes(token));
}

export function formatTorrentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function resolveTorrentCopyUrl(item: Pick<TorrentItem, 'downloadPath' | 'downloadUrl'>): string {
  if (typeof window !== 'undefined' && item.downloadPath) {
    return new URL(item.downloadPath, window.location.origin).toString();
  }
  return item.downloadUrl || item.downloadPath;
}
