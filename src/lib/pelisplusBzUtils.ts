import { formatDoodstreamUrl } from './doodstreamUtils';
import {
  ExtractedLanguageUrls,
  parseAndDecryptEmbed69,
  resolveEmbed69Urls,
} from './embed69Utils';
import { getProxyUrl } from './proxy';

export interface PelisplusEpisodeLink {
  season: number;
  episode: number;
  url: string;
}

export interface PelisplusEpisodeServerItem {
  name?: string;
  url?: string;
}

type LogFn = (msg: string, isError?: boolean) => void;
type FetchHtmlFn = (targetUrl: string, refererUrl?: string) => Promise<string>;

/**
 * Fetches an external PelisplusHD.bz or Embed69 document via the backend proxy.
 */
export async function fetchPelisplusBzHtml(targetUrl: string, refererUrl?: string): Promise<string> {
  const proxy = getProxyUrl(targetUrl, refererUrl ? { referer: refererUrl } : undefined);
  const res = await fetch(proxy);
  const text = await res.text();

  if (!res.ok) {
    let errDetail = `Error ${res.status} al conectar con proxy local`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed?.error) errDetail = `${errDetail}: ${parsed.error}`;
    } catch {
      // Keep status message
    }
    throw new Error(errDetail);
  }

  return text;
}

/**
 * Resolves HTTP redirects for mirror links such as Streamwish via the backend proxy.
 */
export async function resolvePelisplusProxyRedirect(targetUrl: string): Promise<string> {
  try {
    const res = await fetch(getProxyUrl(targetUrl, { resolveRedirect: true }));
    if (!res.ok) return targetUrl;
    const data = (await res.json()) as { finalUrl?: string };
    return data.finalUrl || targetUrl;
  } catch {
    return targetUrl;
  }
}

/**
 * Parses a Pelisplus episode response that may be either JSON `{ data: { html, servers } }` or raw HTML.
 */
export function parsePelisplusEpisodeResponse(rawResponse: string): {
  html: string;
  serverUrls: string[];
} {
  let html = rawResponse;
  const serverUrls: string[] = [];

  try {
    const parsed = JSON.parse(rawResponse) as {
      data?: { html?: string; servers?: PelisplusEpisodeServerItem[] };
    };
    if (parsed?.data?.html) {
      html = parsed.data.html;
    }
    if (Array.isArray(parsed?.data?.servers)) {
      for (const srv of parsed.data.servers) {
        if (srv?.url && typeof srv.url === 'string') {
          serverUrls.push(srv.url.trim());
        }
      }
    }
  } catch {
    // Plain HTML response
  }

  return { html, serverUrls };
}

/**
 * Extracts `data-src` attributes from Pelisplus player markup and merges optional JSON server URLs.
 */
export function collectPelisplusDataSrcList(html: string, extraUrls: string[] = []): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];

  const pushUnique = (raw?: string | null) => {
    const clean = raw?.replace(/`/g, '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    urls.push(clean);
  };

  for (const match of html.matchAll(/data-src=['"]([^'"]+)['"]/gi)) {
    pushUnique(match[1]);
  }
  for (const extra of extraUrls) {
    pushUnique(extra);
  }

  return urls;
}

function normalizeEmbedCandidateUrl(raw: string): string {
  let clean = raw.replace(/`/g, '').trim();
  if (!clean) return '';
  if (clean.startsWith('/f/') || clean.startsWith('/v/')) {
    clean = `https://embed69.org${clean}`;
  } else if (clean.startsWith('//')) {
    clean = `https:${clean}`;
  }
  return clean;
}

/**
 * Extracts candidate Embed69 player URLs in priority order, deduplicated.
 */
export function extractEmbed69CandidateUrls(
  html: string,
  normalizedHtml: string,
  dataSrcList: string[] = []
): string[] {
  const seen = new Set<string>();
  const candidates: string[] = [];

  const addCandidate = (raw?: string | null) => {
    if (!raw) return;
    const normalized = normalizeEmbedCandidateUrl(raw);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    candidates.push(normalized);
  };

  // 1. Modern SPA episode data-src tabs targeting embed69
  for (const src of dataSrcList) {
    if (/embed69/i.test(src) || /^\/(?:f|v)\//i.test(src)) {
      addCandidate(src);
    }
  }

  // 2. Classic `video[N] = '...'` declarations (video[1] first)
  const video1Direct = normalizedHtml.match(/video\[1\]\s*=\s*['"]([^'"]+)['"]/i);
  if (video1Direct?.[1]) addCandidate(video1Direct[1]);

  const video1Concat = normalizedHtml.match(
    /video\[1\]\s*=\s*(?:['"`]([^'"`]+)['"`]|inicio\s*\+\s*['"`]([^'"`]+)['"`]|['"`][^'"`]+['"`]\s*\+\s*['"`]([^'"`]+)['"`])/i
  );
  if (video1Concat) {
    addCandidate(video1Concat[1] || video1Concat[2] || video1Concat[3]);
  }

  const video1Loose =
    normalizedHtml.match(/video\[1\]\s*=\s*[^;]*?(https?:\/\/embed69[^\s'"`;]+)/i) ||
    normalizedHtml.match(/video\[1\]\s*=\s*[^;]*?(\/f\/[^\s'"`;]+)/i) ||
    normalizedHtml.match(/video\[1\]\s*=\s*[^;]*?(\/v\/[^\s'"`;]+)/i) ||
    normalizedHtml.match(/video\[1\]\s*=\s*['"`]\s*([^'"`]+)\s*['"`]/i);
  if (video1Loose?.[1]) addCandidate(video1Loose[1]);

  for (const match of normalizedHtml.matchAll(/video\[(\d+)\]\s*=\s*['"]([^'"]+)['"]/gi)) {
    const val = match[2]?.trim();
    if (val && (/embed69/i.test(val) || /^\/(?:f|v)\//i.test(val))) {
      addCandidate(val);
    }
  }

  // 3. Direct <iframe> attributes
  for (const match of normalizedHtml.matchAll(
    /<iframe[^>]+src=['"]([^'"]*(?:embed69|\/f\/|\/v\/)[^'"]*)['"]/gi
  )) {
    addCandidate(match[1]);
  }

  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const iframes = doc.querySelectorAll('.video-html iframe, #video-content iframe, iframe[src*="embed69"]');
      iframes.forEach((iframe) => addCandidate(iframe.getAttribute('src')));
    } catch {
      // Ignore DOMParser issues on malformed snippets
    }
  }

  // 4. Fallback remaining dataSrcList entries or raw regex URLs
  for (const src of dataSrcList) {
    if (/^(?:https?:)?\/\//i.test(src) || /^\/(?:f|v)\//i.test(src)) {
      addCandidate(src);
    }
  }

  for (const match of normalizedHtml.matchAll(/(https?:\/\/embed69[^'"`\s<>]+)/gi)) {
    addCandidate(match[1]);
  }
  for (const match of normalizedHtml.matchAll(/['"`](\/f\/[^'"`\s<>]+)['"`]/gi)) {
    addCandidate(match[1]);
  }

  return candidates;
}

/**
 * Resolves a direct Uqload or `uqlink.php` URL from Pelisplus movie or episode HTML.
 */
export async function extractUqloadFromPelisplus(
  normalizedHtml: string,
  pageUrl: string,
  fetchHtmlFn: FetchHtmlFn,
  dataSrcList: string[] = [],
  onLog?: LogFn
): Promise<string | null> {
  let uqlinkUrl = '';
  let directUqloadUrl = dataSrcList.find((s) => /uqload\.[a-z0-9]+/i.test(s)) || '';

  if (!directUqloadUrl) {
    const videoMatches = Array.from(normalizedHtml.matchAll(/video\[(\d+)\]\s*=\s*['"]([^'"]+)['"]/gi));
    for (const match of videoMatches) {
      const vUrl = match[2].trim();
      if (/uqlink\.php\?id=/i.test(vUrl)) {
        uqlinkUrl = vUrl;
        break;
      }
      if (/uqload\.[a-z0-9]+/i.test(vUrl)) {
        directUqloadUrl = vUrl;
        break;
      }
    }
  }

  if (!uqlinkUrl && !directUqloadUrl) {
    const uqTabMatch = normalizedHtml.match(
      /<li[^>]*data-id=['"]?(\d+)['"]?[^>]*>\s*<a[^>]*>(?:Uqload|Uq)[^<]*<\/a>/i
    );
    if (uqTabMatch) {
      const tabId = uqTabMatch[1];
      const videoTabMatch = normalizedHtml.match(new RegExp(`video\\[${tabId}\\]\\s*=\\s*['"]([^'"]+)['"]`, 'i'));
      if (videoTabMatch) {
        const vUrl = videoTabMatch[1].trim();
        if (/uqlink\.php\?id=/i.test(vUrl)) {
          uqlinkUrl = vUrl;
        } else if (/uqload\.[a-z0-9]+/i.test(vUrl)) {
          directUqloadUrl = vUrl;
        }
      }
    }
  }

  if (!uqlinkUrl && !directUqloadUrl) {
    const uqlinkMatch =
      normalizedHtml.match(/(https?:\/\/[^\s'"`<>]+\/uqlink\.php\?id=[a-zA-Z0-9_-]+)/i) ||
      normalizedHtml.match(/(\/\/[^\s'"`<>]+\/uqlink\.php\?id=[a-zA-Z0-9_-]+)/i) ||
      normalizedHtml.match(/(\/uqlink\.php\?id=[a-zA-Z0-9_-]+)/i);
    if (uqlinkMatch) {
      uqlinkUrl = uqlinkMatch[1];
    }
  }

  if (!uqlinkUrl && !directUqloadUrl) {
    const directMatch =
      normalizedHtml.match(/(https?:\/\/uqload\.[a-z0-9]+\/(?:embed-|e\/)?[a-zA-Z0-9._-]+\.html)/i) ||
      normalizedHtml.match(/<iframe[^>]+src=['"]([^'"]*uqload[^'"]*)['"]/i);
    if (directMatch) {
      directUqloadUrl = directMatch[1];
    }
  }

  let uqloadEmbedUrl = directUqloadUrl;

  if (uqlinkUrl) {
    if (uqlinkUrl.startsWith('//')) {
      uqlinkUrl = `https:${uqlinkUrl}`;
    } else if (uqlinkUrl.startsWith('/')) {
      uqlinkUrl = `https://embed69.org${uqlinkUrl}`;
    }

    onLog?.(`Redirección de Uqload encontrada: ${uqlinkUrl}. Descargando iframe...`);

    try {
      const uqHtml = await fetchHtmlFn(uqlinkUrl, pageUrl);
      const iframeMatch = uqHtml.match(/<iframe[^>]+src=['"]([^'"]*uqload[^'"]*)['"]/i);
      if (iframeMatch) {
        uqloadEmbedUrl = iframeMatch[1];
      } else {
        const directMatch =
          uqHtml.match(/(https?:\/\/uqload\.[a-z0-9]+\/(?:embed-|e\/)?[a-zA-Z0-9._-]+\.html)/i) ||
          uqHtml.match(/<iframe[^>]+src=['"]([^'"]+)['"]/i);
        if (directMatch) {
          uqloadEmbedUrl = directMatch[1];
        }
      }
    } catch {
      // Fallback by ID below
    }

    if (!uqloadEmbedUrl) {
      const idMatch = uqlinkUrl.match(/id=([a-zA-Z0-9_-]+)/i);
      if (idMatch?.[1]) {
        uqloadEmbedUrl = `https://uqload.vc/embed-${idMatch[1]}.html`;
        onLog?.(`Iframe Uqload generado a partir del ID: ${uqloadEmbedUrl}`);
      }
    }
  }

  if (!uqloadEmbedUrl) return null;
  if (uqloadEmbedUrl.startsWith('//')) {
    uqloadEmbedUrl = `https:${uqloadEmbedUrl}`;
  }
  return formatDoodstreamUrl(uqloadEmbedUrl, 'uqload');
}

/**
 * Extracts target server links across Uqload direct links and one or more Embed69 tabs.
 */
export async function scrapePelisplusPlayerUrls(params: {
  html: string;
  pageUrl: string;
  targetServer: string;
  extraServerUrls?: string[];
  fetchHtmlFn?: FetchHtmlFn;
  resolveRedirectFn?: (url: string) => Promise<string>;
  onLog?: LogFn;
  labelPrefix?: string;
}): Promise<{ urls: ExtractedLanguageUrls; embedCandidatesCount: number; decodedAnyGroup: boolean }> {
  const {
    html,
    pageUrl,
    targetServer,
    extraServerUrls = [],
    fetchHtmlFn = fetchPelisplusBzHtml,
    resolveRedirectFn = resolvePelisplusProxyRedirect,
    onLog,
    labelPrefix = '',
  } = params;

  const normalizedHtml = html.replace(/\s+/g, ' ');
  const dataSrcList = collectPelisplusDataSrcList(html, extraServerUrls);

  if (targetServer.toLowerCase() === 'uqload') {
    onLog?.(`Buscando enlace de redirección / iframe para Uqload${labelPrefix ? ` en ${labelPrefix}` : ''}...`);
    const uqUrl = await extractUqloadFromPelisplus(normalizedHtml, pageUrl, fetchHtmlFn, dataSrcList, onLog);
    if (uqUrl) {
      return {
        urls: { lat: uqUrl, cast: null, sub: null },
        embedCandidatesCount: 0,
        decodedAnyGroup: true,
      };
    }
    onLog?.(`No se encontró enlace directo de Uqload${labelPrefix ? ` en ${labelPrefix}` : ''}, buscando en Embed69...`);
  }

  const embedUrls = extractEmbed69CandidateUrls(html, normalizedHtml, dataSrcList);
  if (embedUrls.length === 0) {
    return {
      urls: { lat: null, cast: null, sub: null },
      embedCandidatesCount: 0,
      decodedAnyGroup: false,
    };
  }

  let acc: ExtractedLanguageUrls = { lat: null, cast: null, sub: null };
  let decodedAnyGroup = false;

  for (let i = 0; i < embedUrls.length; i++) {
    if (acc.lat && acc.cast && acc.sub) break;

    const embedUrl = embedUrls[i];
    const suffix = embedUrls.length > 1 ? ` (${i + 1}/${embedUrls.length})` : '';
    onLog?.(`Obteniendo reproductor Embed69${labelPrefix ? ` para ${labelPrefix}` : ''}${suffix}...`);

    try {
      const iframeHtml = await fetchHtmlFn(embedUrl, pageUrl);
      const parsedData = await parseAndDecryptEmbed69(iframeHtml, (stepMsg) => {
        onLog?.(labelPrefix ? `${labelPrefix}: ${stepMsg}` : stepMsg);
      });

      if (!parsedData || parsedData.length === 0) {
        onLog?.(`No se encontraron datos JSON en Embed69${suffix}`, true);
        continue;
      }

      decodedAnyGroup = true;
      acc = await resolveEmbed69Urls(parsedData, targetServer, {
        current: acc,
        resolveRedirect: resolveRedirectFn,
        onLog,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      if (embedUrls.length === 1) throw err;
      onLog?.(`Error en Embed69${suffix}: ${msg}`, true);
    }
  }

  return {
    urls: acc,
    embedCandidatesCount: embedUrls.length,
    decodedAnyGroup,
  };
}

/**
 * Checks whether the given series URL directly addresses a single episode.
 */
export function parsePelisplusDirectEpisodeUrl(rawUrl: string): PelisplusEpisodeLink | null {
  const cleanUrl = rawUrl.split('#')[0].trim();
  const match =
    cleanUrl.match(/-(\d+)x(\d+)(?:\/|$)/i) ||
    cleanUrl.match(/\/temporada\/(\d+)\/capitulo\/(\d+)(?:\/|$)/i) ||
    cleanUrl.match(/-temporada-(\d+)-episodio-(\d+)(?:\/|$)/i) ||
    cleanUrl.match(/\/episodio\/(\d+)\/(\d+)(?:\/|$)/i);

  if (!match) return null;
  const season = parseInt(match[1], 10);
  const episode = parseInt(match[2], 10);
  if (season <= 0 || episode <= 0) return null;
  return { season, episode, url: cleanUrl };
}

/**
 * Extracts all season/episode links from a PelisplusHD.bz series page HTML.
 */
export function parsePelisplusSeriesEpisodes(html: string, seriesUrl: string): {
  episodes: PelisplusEpisodeLink[];
  seasons: number[];
} {
  const cleanUrl = seriesUrl.split('#')[0].trim();
  const epLinks: PelisplusEpisodeLink[] = [];

  const pushEpisode = (season: number, episode: number, url: string) => {
    if (season > 0 && episode > 0 && !epLinks.some((ep) => ep.season === season && ep.episode === episode)) {
      epLinks.push({ season, episode, url });
    }
  };

  let endpoint = '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const episodeArea = doc.querySelector('#episode-area');
    endpoint = episodeArea?.getAttribute('data-endpoint') || '';

    if (!endpoint) {
      const endpointMatch =
        html.match(/id=["']episode-area["'][^>]*data-endpoint=["']([^"']+)["']/i) ||
        html.match(/data-endpoint=["']([^"']+)["']/i);
      endpoint = endpointMatch?.[1] || `${cleanUrl.replace(/\/+$/, '')}/episodio`;
    }
    if (endpoint.startsWith('/')) {
      endpoint = new URL(endpoint, cleanUrl).href;
    }
    endpoint = endpoint.replace(/\/+$/, '');

    const modernLinks = Array.from(
      doc.querySelectorAll<HTMLAnchorElement>(
        'a[data-episode-link], a.episode-link, a[data-season][data-episode], .tab-pane a[href*="#s"], .tab-content a[href*="#s"], .VideoPlayer ~ .tab-content a'
      )
    );

    modernLinks.forEach((a) => {
      let s = parseInt(a.getAttribute('data-season') || '', 10);
      let e = parseInt(a.getAttribute('data-episode') || '', 10);
      const href = a.getAttribute('href') || '';

      if (isNaN(s) || s <= 0 || isNaN(e) || e <= 0) {
        const hashMatch = href.match(/#s(\d+)-e(\d+)/i);
        if (hashMatch) {
          s = parseInt(hashMatch[1], 10);
          if (isNaN(e) || e <= 0) e = parseInt(hashMatch[2], 10);
        }
      }

      if (isNaN(s) || s <= 0) {
        const pane = a.closest('.tab-pane, [id^="temporada-"]');
        const tempMatch = (pane?.getAttribute('id') || '').match(/temporada-(\d+)/i);
        if (tempMatch) s = parseInt(tempMatch[1], 10);
      }

      if (isNaN(s) || s <= 0) {
        const textMatch = (a.textContent || '').match(/T(\d+)\s*-\s*E(\d+)/i);
        if (textMatch) {
          s = parseInt(textMatch[1], 10);
          if (isNaN(e) || e <= 0) e = parseInt(textMatch[2], 10);
        }
      }

      if (isNaN(e) || e <= 0) {
        const textMatch = (a.textContent || '').match(/(?:E|Episodio|Cap[ií]tulo)\s*(\d+)/i);
        if (textMatch) e = parseInt(textMatch[1], 10);
      }

      pushEpisode(s, e, `${endpoint}/${s}/${e}`);
    });

    if (epLinks.length === 0) {
      const legacyLinks = Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href*="/episodio/"], a[href*="/capitulo/"]'));
      legacyLinks.forEach((a) => {
        const href = a.getAttribute('href') || '';
        if (!href) return;
        const fullUrl = href.startsWith('http') ? href : new URL(href, cleanUrl).href;
        const parsed = parsePelisplusDirectEpisodeUrl(fullUrl);
        if (parsed) pushEpisode(parsed.season, parsed.episode, parsed.url);
      });
    }
  } else {
    const endpointMatch =
      html.match(/id=["']episode-area["'][^>]*data-endpoint=["']([^"']+)["']/i) ||
      html.match(/data-endpoint=["']([^"']+)["']/i);
    endpoint = endpointMatch?.[1] || `${cleanUrl.replace(/\/+$/, '')}/episodio`;
    if (endpoint.startsWith('/')) {
      endpoint = new URL(endpoint, cleanUrl).href;
    }
    endpoint = endpoint.replace(/\/+$/, '');
  }

  // Regex fallback (also guarantees full parity outside DOM environments)
  if (epLinks.length === 0) {
    for (const m of html.matchAll(/data-season=["'](\d+)["'][^>]*data-episode=["'](\d+)["']/gi)) {
      const s = parseInt(m[1], 10);
      const e = parseInt(m[2], 10);
      pushEpisode(s, e, `${endpoint}/${s}/${e}`);
    }
    for (const m of html.matchAll(/data-episode=["'](\d+)["'][^>]*data-season=["'](\d+)["']/gi)) {
      const e = parseInt(m[1], 10);
      const s = parseInt(m[2], 10);
      pushEpisode(s, e, `${endpoint}/${s}/${e}`);
    }
    for (const m of html.matchAll(/href=["']#s(\d+)-e(\d+)["']/gi)) {
      const s = parseInt(m[1], 10);
      const e = parseInt(m[2], 10);
      pushEpisode(s, e, `${endpoint}/${s}/${e}`);
    }
    if (epLinks.length === 0) {
      for (const m of html.matchAll(/href=["']([^"']*(?:\/episodio\/|\/capitulo\/)[^"']*)["']/gi)) {
        const fullUrl = m[1].startsWith('http') ? m[1] : new URL(m[1], cleanUrl).href;
        const parsed = parsePelisplusDirectEpisodeUrl(fullUrl);
        if (parsed) pushEpisode(parsed.season, parsed.episode, parsed.url);
      }
    }
  }

  epLinks.sort((a, b) => (a.season === b.season ? a.episode - b.episode : a.season - b.season));
  const seasons = Array.from(new Set(epLinks.map((ep) => ep.season))).sort((a, b) => a - b);
  return { episodes: epLinks, seasons };
}
