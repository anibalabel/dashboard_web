/**
 * Normaliza una URL para detectar enlaces duplicados antes de hacer INSERT en BD.
 * Unifica http -> https, host en minúsculas sin "www." y elimina barras/espacios sobrantes,
 * preservando mayúsculas/minúsculas en pathname/query/hash (IDs de video).
 */
export function normalizeComparableUrl(rawUrl: unknown): string {
  const trimmed = rawUrl === null || rawUrl === undefined ? '' : String(rawUrl).trim();
  if (!trimmed) return '';

  const withProtocol = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    const parsed = new URL(withProtocol);
    const protocol = parsed.protocol === 'http:' ? 'https:' : parsed.protocol.toLowerCase();
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const port = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${protocol}//${hostname}${port}${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return withProtocol.replace(/^http:\/\//i, 'https://').replace(/\/+$/, '');
  }
}

export function trimNullableUrl(rawUrl: unknown): string | null {
  if (rawUrl === null || rawUrl === undefined) return null;
  const trimmed = String(rawUrl).trim();
  return trimmed === '' ? null : trimmed;
}

export function findDuplicateUrlRow<T extends Record<string, unknown>>(
  rows: T[],
  urlColumn: keyof T,
  incomingUrl: unknown
): T | null {
  const target = normalizeComparableUrl(incomingUrl);
  if (!target) return null;

  for (const row of rows) {
    if (normalizeComparableUrl(row[urlColumn]) === target) {
      return row;
    }
  }
  return null;
}

export function computeNextMissingOrder(orders: number[]): number {
  let nextOrder = 1;
  for (const current of orders) {
    if (current < nextOrder) continue;
    if (current === nextOrder) {
      nextOrder++;
      continue;
    }
    if (current > nextOrder) break;
  }
  return nextOrder;
}

export interface DooplexVideoIdentity {
  link?: unknown;
  lang?: unknown;
  embed?: unknown;
  youtubelink?: unknown;
  hls?: unknown;
  supported_hosts?: unknown;
}

export function normalizeDooplexFlag(value: unknown): string {
  if (value === true || value === 1) return '1';
  if (value === false || value === 0 || value === null || value === undefined) return '0';
  if (Array.isArray(value)) {
    return value.length > 0 ? JSON.stringify(value) : '0';
  }
  const trimmed = String(value).trim();
  const lower = trimmed.toLowerCase();
  if (lower === '' || lower === '0' || lower === 'false' || lower === 'null' || lower === 'undefined') {
    return '0';
  }
  if (lower === '1' || lower === 'true') {
    return '1';
  }
  return trimmed;
}

export function normalizeDooplexLang(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim().toUpperCase()
    : '';
}

export function buildDooplexDuplicateKey(identity: DooplexVideoIdentity): string {
  const normalizedUrl = normalizeComparableUrl(identity.link);
  if (!normalizedUrl) return '';
  return [
    normalizedUrl,
    normalizeDooplexLang(identity.lang),
    normalizeDooplexFlag(identity.embed),
    normalizeDooplexFlag(identity.youtubelink),
    normalizeDooplexFlag(identity.hls),
    normalizeDooplexFlag(identity.supported_hosts),
  ].join('|');
}

export function findDuplicateDooplexRow<T extends Record<string, unknown>>(
  rows: T[],
  incoming: DooplexVideoIdentity
): T | null {
  const targetKey = buildDooplexDuplicateKey(incoming);
  if (!targetKey) return null;

  for (const row of rows) {
    if (buildDooplexDuplicateKey(row) === targetKey) {
      return row;
    }
  }
  return null;
}

export function findDuplicateCompositeRow<T extends Record<string, unknown>>(
  rows: T[],
  urlColumn: keyof T,
  incomingUrl: unknown,
  extraColumns: Array<{ column: keyof T; value: unknown }>
): T | null {
  const normalizedTargetUrl = normalizeComparableUrl(incomingUrl);
  if (!normalizedTargetUrl) return null;

  const targetExtras = extraColumns.map(({ value }) => normalizeDooplexLang(value));

  for (const row of rows) {
    if (normalizeComparableUrl(row[urlColumn]) !== normalizedTargetUrl) {
      continue;
    }
    const extrasMatch = extraColumns.every(({ column }, index) => {
      return normalizeDooplexLang(row[column]) === targetExtras[index];
    });
    if (extrasMatch) {
      return row;
    }
  }
  return null;
}

export async function findDooplexDuplicateResponse(
  queryRows: () => Promise<Record<string, unknown>[]>,
  input: unknown,
  video: {
    link: unknown;
    lang: unknown;
    embed: unknown;
    youtubelink: unknown;
    hls: unknown;
    supportedHosts: unknown;
  }
): Promise<ReturnType<typeof buildDuplicateResponse> | null> {
  if (!shouldCheckDbDuplicate(input) || !video.link) return null;
  const existingRows = await queryRows();
  const duplicateRow = findDuplicateDooplexRow(existingRows, {
    link: video.link,
    lang: video.lang,
    embed: video.embed,
    youtubelink: video.youtubelink,
    hls: video.hls,
    supported_hosts: video.supportedHosts,
  });
  return duplicateRow ? buildDuplicateResponse({ id: String(duplicateRow.id) }) : null;
}

export function findCompositeDuplicateResponse<T extends Record<string, unknown>>(
  rows: T[],
  input: unknown,
  urlColumn: keyof T,
  incomingUrl: unknown,
  extraColumns: Array<{ column: keyof T; value: unknown }>,
  idColumn: keyof T = 'id' as keyof T
): ReturnType<typeof buildDuplicateResponse> | null {
  if (!shouldCheckDbDuplicate(input) || !incomingUrl) return null;
  const duplicateRow = findDuplicateCompositeRow(rows, urlColumn, incomingUrl, extraColumns);
  if (!duplicateRow) return null;
  return buildDuplicateResponse({ [String(idColumn)]: String(duplicateRow[idColumn]) });
}

export function shouldCheckDbDuplicate(input: unknown, defaultEnabled = true): boolean {
  if (!input || typeof input !== 'object') return defaultEnabled;
  const flag = (input as Record<string, unknown>).check_duplicate;
  if (flag === false || flag === 0) return false;
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string') {
    const normalized = flag.trim().toLowerCase();
    if (normalized === '0' || normalized === 'false') return false;
    if (normalized === '1' || normalized === 'true') return true;
  }
  return defaultEnabled;
}

export function buildDuplicateResponse(extraData: Record<string, unknown> = {}) {
  return {
    success: true,
    duplicate: true,
    skipped: true,
    message: 'El enlace ya existe en la BD (omitido)',
    data: {
      ...extraData,
      duplicate: true,
    },
  };
}
