import crypto from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  extractCleanUrlFromEmbedLink,
  getEmbed69ServerMatchPriority,
  isCloudflareChallengeHtml,
  isEmbed69BotChallenge,
  normalizeValidHttpUrl,
  parseAndDecryptEmbed69,
  resolveEmbed69Urls,
} from '../lib/embed69Utils';
import {
  extractEmbed69CandidateUrls,
  parsePelisplusDirectEpisodeUrl,
  parsePelisplusEpisodeResponse,
  parsePelisplusSeriesEpisodes,
  scrapePelisplusPlayerUrls,
} from '../lib/pelisplusBzUtils';
import { DEFAULT_EARNVIDS_BASE, setEarnvidsBaseUrl } from '../lib/earnvidsUtils';
import { DEFAULT_STREAMWISH_BASE, setStreamwishBaseUrl } from '../lib/streamwishUtils';
import { formatDoodstreamUrl } from '../lib/doodstreamUtils';

function encryptAes256Cbc(plaintext: string, keyInput: string): string {
  const key = crypto.createHash('sha256').update(keyInput, 'utf8').digest();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, encrypted]).toString('base64');
}

describe('Embed69 LINK_CHALLENGE + PoW Decryption & Validation', () => {
  beforeEach(async () => {
    await setStreamwishBaseUrl(DEFAULT_STREAMWISH_BASE, false);
    await setEarnvidsBaseUrl(DEFAULT_EARNVIDS_BASE, false);
  });

  it('descifra dataLink cuando Embed69 usa LINK_CHALLENGE + LINK_SALT sin PoW', async () => {
    const challenge = '032345a432b377960666604571e02eab';
    const salt = '6d07665b9850a0db';
    const keyInput = challenge + salt;

    const jwtPayload = Buffer.from(JSON.stringify({ link: 'https://hglink.to/e/amf0ykb9uyim' })).toString('base64url');
    const jwtToken = `eyJhbGciOiJIUzI1NiJ9.${jwtPayload}.sig`;

    const dataLink = [
      {
        file_id: 143843,
        video_language: 'LAT',
        sortedEmbeds: [
          { servername: 'vidhide', link: encryptAes256Cbc('https://morencius.com/embed/u9dubtoyq4vx', keyInput) },
          { servername: 'voe', link: encryptAes256Cbc('https://voe.sx/e/7jidczhv5gca', keyInput) },
          { servername: 'streamwish', link: encryptAes256Cbc('https://hglink.to/e/jptfahvzuigl', keyInput) },
        ],
      },
      {
        file_id: 143844,
        video_language: 'SUB',
        sortedEmbeds: [
          { servername: 'streamwish', link: encryptAes256Cbc(jwtToken, keyInput) },
          { servername: 'voe', link: encryptAes256Cbc('https://voe.sx/e/j4iot0qoj3t8', keyInput) },
        ],
      },
    ];

    const html = `
      <script>
        (function(){
          let dataLink = ${JSON.stringify(dataLink)};
          const LINK_CHALLENGE = '${challenge}';
          const LINK_SALT = '${salt}';
        })();
      </script>
    `;

    const logs: string[] = [];
    const parsed = await parseAndDecryptEmbed69(html, (m) => logs.push(m));
    expect(parsed).toHaveLength(2);
    expect(logs.some((l) => l.includes('AES-256'))).toBe(true);

    const streamwishUrls = await resolveEmbed69Urls(parsed!, 'streamwish', {
      resolveRedirect: async (u) => u,
    });
    expect(streamwishUrls).toEqual({
      lat: 'https://streamwish.fun/e/jptfahvzuigl',
      cast: null,
      sub: 'https://streamwish.fun/e/amf0ykb9uyim',
    });

    const earnvidsAliasUrls = await resolveEmbed69Urls(parsed!, 'earnvids');
    expect(earnvidsAliasUrls).toEqual({
      lat: 'https://smoothpre.com/v/u9dubtoyq4vx',
      cast: null,
      sub: null,
    });
  });

  it('mantiene compatibilidad con POW_CHALLENGE + POW_DIFFICULTY + POW_SALT', async () => {
    const challenge = 'powtest';
    const salt = 'mysalt';
    let nonce = 0;
    while (true) {
      const h = crypto.createHash('sha256').update(challenge + nonce).digest('hex');
      if (h.startsWith('0')) break;
      nonce++;
    }

    const dataLink = [
      {
        video_language: 'ESP',
        sortedEmbeds: [
          { servername: 'voe', link: encryptAes256Cbc('https://voe.sx/e/abc12345', challenge + nonce + salt) },
        ],
      },
    ];

    const html = `
      <script>
        let dataLink = ${JSON.stringify(dataLink)};
        const POW_CHALLENGE = '${challenge}';
        const POW_DIFFICULTY = 1;
        const POW_SALT = '${salt}';
      </script>
    `;

    const parsed = await parseAndDecryptEmbed69(html);
    const resolved = await resolveEmbed69Urls(parsed!, 'voe');
    expect(resolved).toEqual({
      lat: null,
      cast: 'https://voe.sx/e/abc12345',
      sub: null,
    });
  });

  it('rechaza ciphertext no descifrado en lugar de emitir cadenas Base64 inválidas como enlaces', async () => {
    const errorLogs: string[] = [];
    const urls = await resolveEmbed69Urls(
      [
        {
          video_language: 'LAT',
          sortedEmbeds: [
            { servername: 'streamwish', link: 'ugR/D3gGx3aBNS9XtPteSZ78px2JzsJjiD7k6YTXS+Abcd==' },
          ],
        },
        {
          video_language: 'SUB',
          sortedEmbeds: [
            { servername: 'streamwish', link: 'C1SqQBte50pAc3WsD9xZdf2q1e0xGMf7j7ccCfSPc+Efgh==' },
          ],
        },
      ],
      'streamwish',
      {
        onLog: (msg, isErr) => {
          if (isErr) errorLogs.push(msg);
        },
      }
    );

    expect(urls).toEqual({ lat: null, cast: null, sub: null });
    expect(errorLogs).toHaveLength(2);
    expect(normalizeValidHttpUrl('ugR/D3gGx3aBNS9XtPteSZ78px2JzsJjiD7k6YTXS')).toBeNull();
    expect(normalizeValidHttpUrl('//voe.sx/e/abc123')).toBe('https://voe.sx/e/abc123');
    expect(extractCleanUrlFromEmbedLink('`https://voe.sx/e/abc123`')).toBe('https://voe.sx/e/abc123');
  });

  it('normaliza dominios espejo nuevos hglink.to y morencius.com y prioridades de servidor', () => {
    expect(formatDoodstreamUrl('https://hglink.to/e/jptfahvzuigl')).toBe('https://streamwish.fun/e/jptfahvzuigl');
    expect(formatDoodstreamUrl('https://morencius.com/embed/u9dubtoyq4vx')).toBe('https://smoothpre.com/v/u9dubtoyq4vx');
    expect(getEmbed69ServerMatchPriority('earnvids', 'earnvids')).toBe(2);
    expect(getEmbed69ServerMatchPriority('vidhide', 'earnvids')).toBe(1);
    expect(getEmbed69ServerMatchPriority('voe', 'streamwish')).toBe(0);
  });

  it('distingue bloqueo activo de Cloudflare y Anubis frente a scripts pasivos', () => {
    const validPelisplusPage = `
      <html>
        <head><title>Ver La Cueva vacía (2024) Online - Pelisplus</title></head>
        <body>
          <script src="https://static.cloudflareinsights.com/beacon.min.js"></script>
          <script>var u='/cdn-cgi/challenge-platform/scripts/jsd/main.js';</script>
          <script>var video = []; video[1] = 'https://embed69.org/f/tt5473412/';</script>
        </body>
      </html>
    `;
    expect(isCloudflareChallengeHtml(validPelisplusPage)).toBe(false);
    expect(isCloudflareChallengeHtml('<title>Just a moment...</title><div id="cf-please-wait"></div>')).toBe(true);
    expect(isEmbed69BotChallenge('<html>Making sure you\'re not a bot! anubis</html>')).toBe(true);
  });
});

describe('PelisplusHD.bz Movies & Series Scraper Helpers', () => {
  beforeEach(async () => {
    await setStreamwishBaseUrl(DEFAULT_STREAMWISH_BASE, false);
    await setEarnvidsBaseUrl(DEFAULT_EARNVIDS_BASE, false);
  });

  it('extrae episodios SPA modernos, múltiples temporadas y URLs directas', () => {
    const seriesHtml = `
      <div id="episode-area" data-endpoint="https://pelisplushd.bz/serie/ejemplo-X1/episodio/"></div>
      <div class="tab-content">
        <a href="#s1-e1" class="episode-link" data-episode-link data-season="1" data-episode="1">T1 - E1</a>
        <a href="#s1-e2" class="episode-link" data-episode-link data-episode="2" data-season="1">T1 - E2</a>
        <a href="#s2-e1" class="episode-link" data-episode-link data-season="2" data-episode="1">T2 - E1</a>
      </div>
    `;

    const parsed = parsePelisplusSeriesEpisodes(seriesHtml, 'https://pelisplushd.bz/serie/ejemplo-X1#s1-e2');
    expect(parsed.seasons).toEqual([1, 2]);
    expect(parsed.episodes).toEqual([
      { season: 1, episode: 1, url: 'https://pelisplushd.bz/serie/ejemplo-X1/episodio/1/1' },
      { season: 1, episode: 2, url: 'https://pelisplushd.bz/serie/ejemplo-X1/episodio/1/2' },
      { season: 2, episode: 1, url: 'https://pelisplushd.bz/serie/ejemplo-X1/episodio/2/1' },
    ]);

    expect(parsePelisplusDirectEpisodeUrl('https://pelisplushd.bz/serie/ejemplo-X1/temporada/2/capitulo/5')).toEqual({
      season: 2,
      episode: 5,
      url: 'https://pelisplushd.bz/serie/ejemplo-X1/temporada/2/capitulo/5',
    });
    expect(parsePelisplusDirectEpisodeUrl('https://pelisplushd.bz/serie/ejemplo-X1/episodio/1/3')).toEqual({
      season: 1,
      episode: 3,
      url: 'https://pelisplushd.bz/serie/ejemplo-X1/episodio/1/3',
    });
  });

  it('combina múltiples embeds de Embed69 en episodios con varios servidores para completar LAT y SUB', async () => {
    const rawEpisodeJson = JSON.stringify({
      success: true,
      data: {
        servers: [
          { name: 'Embed69', url: 'https://embed69.org/f/tt47963072-1x01/' },
          { name: 'Embed69', url: 'https://embed69.org/f/tt42498501-1x01/' },
        ],
        html: `
          <ul class="episode-servers">
            <li><a data-src="https://embed69.org/f/tt47963072-1x01/">Embed69</a></li>
            <li><a data-src="https://embed69.org/f/tt42498501-1x01/">Embed69</a></li>
          </ul>
        `,
      },
    });

    const parsedEp = parsePelisplusEpisodeResponse(rawEpisodeJson);
    const embedCandidates = extractEmbed69CandidateUrls(parsedEp.html, parsedEp.html.replace(/\s+/g, ' '), parsedEp.serverUrls);
    expect(embedCandidates).toEqual([
      'https://embed69.org/f/tt47963072-1x01/',
      'https://embed69.org/f/tt42498501-1x01/',
    ]);

    const challenge = 'c1c2c3';
    const salt = 's1s2s3';
    const keyInput = challenge + salt;

    const embed1Html = `
      <script>
        let dataLink = ${JSON.stringify([
          {
            video_language: 'LAT',
            sortedEmbeds: [
              { servername: 'voe', link: encryptAes256Cbc('https://voe.sx/e/lat_ep1', keyInput) },
            ],
          },
        ])};
        const LINK_CHALLENGE = '${challenge}';
        const LINK_SALT = '${salt}';
      </script>
    `;

    const embed2Html = `
      <script>
        let dataLink = ${JSON.stringify([
          {
            video_language: 'LAT',
            sortedEmbeds: [
              { servername: 'voe', link: encryptAes256Cbc('https://voe.sx/e/lat_ep1_alt', keyInput) },
            ],
          },
          {
            video_language: 'SUB',
            sortedEmbeds: [
              { servername: 'voe', link: encryptAes256Cbc('https://voe.sx/e/sub_ep1', keyInput) },
            ],
          },
        ])};
        const LINK_CHALLENGE = '${challenge}';
        const LINK_SALT = '${salt}';
      </script>
    `;

    const scraped = await scrapePelisplusPlayerUrls({
      html: parsedEp.html,
      pageUrl: 'https://pelisplushd.bz/serie/gift/episodio/1/1',
      targetServer: 'voe',
      extraServerUrls: parsedEp.serverUrls,
      fetchHtmlFn: async (u) => (u.includes('tt47963072') ? embed1Html : embed2Html),
      resolveRedirectFn: async (u) => u,
    });

    expect(scraped.embedCandidatesCount).toBe(2);
    expect(scraped.urls).toEqual({
      lat: 'https://voe.sx/e/lat_ep1',
      cast: null,
      sub: 'https://voe.sx/e/sub_ep1',
    });
  });
});
