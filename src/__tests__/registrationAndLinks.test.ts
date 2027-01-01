import { describe, it, expect, beforeEach } from 'vitest';
import { formatDoodstreamUrl, normalizeScrapedUrl } from '../lib/doodstreamUtils';
import { HEADER_OPTIONS, SERVER_OPTIONS } from '../lib/constants';
import { DEFAULT_EARNVIDS_BASE, setEarnvidsBaseUrl } from '../lib/earnvidsUtils';
import { DEFAULT_STREAMWISH_BASE, setStreamwishBaseUrl } from '../lib/streamwishUtils';
import {
  buildDooplexSourceFlags,
  BYSE_OPTION,
  formatV2ServerValue,
  getDooplexSourceBadgeLabel,
  inferSourceFromSelection,
  normalizeServerLabel,
  parseBulkEpisodesV2Text,
  prepareRegistrationLink
} from '../lib/registrationUtils';

describe('Canonical Server Link Normalization (All 9 Required Servers)', () => {
  beforeEach(async () => {
    await setStreamwishBaseUrl(DEFAULT_STREAMWISH_BASE, false);
    await setEarnvidsBaseUrl(DEFAULT_EARNVIDS_BASE, false);
  });

  it('normaliza Vidara -> https://vidara.so/v/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://vidara.to/e/4Y2q4yZDtxGWw')).toBe('https://vidara.so/v/4Y2q4yZDtxGWw');
    expect(formatDoodstreamUrl('https://vidara.so/d/vr123456.html')).toBe('https://vidara.so/v/vr123456');
    expect(formatDoodstreamUrl('https://mirror.example.com/v/virda999', 'virda')).toBe('https://vidara.so/v/virda999');
    expect(normalizeScrapedUrl('https://vidara.to/e/test01')).toBe('https://vidara.so/v/test01');
  });

  it('normaliza VidHide / EarnVids -> https://smoothpre.com/v/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://vidhidepro.com/e/vh12345')).toBe('https://smoothpre.com/v/vh12345');
    expect(formatDoodstreamUrl('https://earnvids.com/d/ev67890')).toBe('https://smoothpre.com/v/ev67890');
    expect(formatDoodstreamUrl('https://dhtpre.com/embed/dh11223')).toBe('https://smoothpre.com/v/dh11223');
    expect(formatDoodstreamUrl('https://peytonepre.com/v/py44556')).toBe('https://smoothpre.com/v/py44556');
  });

  it('normaliza StreamWish -> https://streamwish.fun/e/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://streamwish.to/f/sw12345')).toBe('https://streamwish.fun/e/sw12345');
    expect(formatDoodstreamUrl('https://hgcloud.to/v/hg67890')).toBe('https://streamwish.fun/e/hg67890');
    expect(formatDoodstreamUrl('https://custom.domain/e/st999', 'StreaWhist')).toBe('https://streamwish.fun/e/st999');
  });

  it('normaliza VOE -> https://voe.sx/e/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://voe.sx/d/voe12345')).toBe('https://voe.sx/e/voe12345');
    expect(formatDoodstreamUrl('https://voesx.com/voe67890')).toBe('https://voe.sx/e/voe67890');
    expect(formatDoodstreamUrl('https://aleatory-mirror.com/e/voe999', 'VOE')).toBe('https://voe.sx/e/voe999');
  });

  it('normaliza MixDrop -> https://mixdrop.ps/e/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://mixdrop.co/f/mx12345')).toBe('https://mixdrop.ps/e/mx12345');
    expect(formatDoodstreamUrl('https://mxdrop.to/d/mx67890')).toBe('https://mixdrop.ps/e/mx67890');
  });

  it('normaliza UQLoad -> https://uqload.vc/embed-VIDEO_ID.html', () => {
    expect(formatDoodstreamUrl('https://uqload.io/abc12345.html')).toBe('https://uqload.vc/embed-abc12345.html');
    expect(formatDoodstreamUrl('https://uqload.to/e/xyz98765')).toBe('https://uqload.vc/embed-xyz98765.html');
    expect(formatDoodstreamUrl('https://uqload.net/embed-def54321.html')).toBe('https://uqload.vc/embed-def54321.html');
  });

  it('normaliza DoodStream -> https://playmogo.com/e/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://dood.to/d/dd12345')).toBe('https://playmogo.com/e/dd12345');
    expect(formatDoodstreamUrl('https://ds2play.com/f/dd67890')).toBe('https://playmogo.com/e/dd67890');
    expect(formatDoodstreamUrl('https://doodstream.com/e/dd11223')).toBe('https://playmogo.com/e/dd11223');
    expect(formatDoodstreamUrl('https://playmogo.com/d/dd44556')).toBe('https://playmogo.com/e/dd44556');
  });

  it('normaliza FileMoon / Bysekoze -> https://bysekoze.com/e/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://filemoon.sx/d/fm12345')).toBe('https://bysekoze.com/e/fm12345');
    expect(formatDoodstreamUrl('https://bysesukior.com/v/bs67890')).toBe('https://bysekoze.com/e/bs67890');
    expect(formatDoodstreamUrl('https://bysevepoin.com/e/bv11223')).toBe('https://bysekoze.com/e/bv11223');
    expect(formatDoodstreamUrl('https://byseqekaho.com/e/6wbosve3hlry', 'FileMoon / Bysekoze')).toBe(
      'https://bysekoze.com/e/6wbosve3hlry'
    );
  });

  it('normaliza YouTube -> https://www.youtube.com/watch?v=VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://youtu.be/dQw4w9WgXcQ?si=test')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(formatDoodstreamUrl('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(formatDoodstreamUrl('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(formatDoodstreamUrl('https://m.youtube.com/watch?time_continue=5&v=dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
  });

  it('no sobrescribe hosts ajenos conocidos aunque serverName sugiera otro servidor', () => {
    expect(formatDoodstreamUrl('https://vidsonic.net/e/vs12345', 'bysevepoin')).toBe(
      'https://vidsonic.net/e/vs12345'
    );
    expect(formatDoodstreamUrl('https://ok.ru/videoembed/987654', 'voe')).toBe(
      'https://ok.ru/videoembed/987654'
    );
    expect(formatDoodstreamUrl('https://mega.nz/embed/abc!def', 'streamwish')).toBe(
      'https://mega.nz/embed/abc!def'
    );
  });

  it('normaliza STREAMCASH -> https://streamcash.to/embed/VIDEO_ID', () => {
    expect(formatDoodstreamUrl('https://streamcash.to/embed/3b1gBnk1Qu')).toBe(
      'https://streamcash.to/embed/3b1gBnk1Qu'
    );
    expect(formatDoodstreamUrl('https://streamcash.to/v/3b1gBnk1Qu')).toBe(
      'https://streamcash.to/embed/3b1gBnk1Qu'
    );
    expect(formatDoodstreamUrl('http://www.streamcash.com/d/3b1gBnk1Qu')).toBe(
      'https://streamcash.to/embed/3b1gBnk1Qu'
    );
    expect(formatDoodstreamUrl('https://mirror-example.net/e/3b1gBnk1Qu', 'STREAMCASH')).toBe(
      'https://streamcash.to/embed/3b1gBnk1Qu'
    );
  });
});

describe('Constants & Registration Helpers (Byse, EarnVids, VidHide, YouTube, Vidara)', () => {
  it('separa EarnVids y VidHide, usa Byse en lugar de FileMoon / Bysekoze e incluye YouTube y Vidara en Header y Calidad', () => {
    expect(SERVER_OPTIONS.some((o) => o.value === BYSE_OPTION && o.label === BYSE_OPTION)).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === BYSE_OPTION && o.label === BYSE_OPTION)).toBe(true);

    expect(SERVER_OPTIONS.some((o) => o.value === 'EarnVids' && o.label === 'EarnVids')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'EarnVids' && o.label === 'EarnVids')).toBe(true);

    expect(SERVER_OPTIONS.some((o) => o.value === 'VidHide' && o.label === 'VidHide')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'VidHide' && o.label === 'VidHide')).toBe(true);

    expect(SERVER_OPTIONS.some((o) => o.value === 'VidHigh' && o.label === 'VidHigh')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'VidHigh' && o.label === 'VidHigh')).toBe(true);

    expect(SERVER_OPTIONS.some((o) => o.value === 'YouTube')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'YouTube')).toBe(true);

    expect(SERVER_OPTIONS.some((o) => o.value === 'Vidara')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'Vidara')).toBe(true);

    expect(SERVER_OPTIONS.some((o) => o.value === 'Primeload' && o.label === 'Primeload')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'Primeload' && o.label === 'Primeload')).toBe(true);
    expect(SERVER_OPTIONS.some((o) => o.value === 'FLYFILE' && o.label === 'FLYFILE')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'FLYFILE' && o.label === 'FLYFILE')).toBe(true);
    expect(SERVER_OPTIONS.some((o) => o.value === 'STREAMCASH' && o.label === 'STREAMCASH')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'STREAMCASH' && o.label === 'STREAMCASH')).toBe(true);
    expect(SERVER_OPTIONS.some((o) => o.value === 'Filesunny' && o.label === 'Filesunny')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'Filesunny' && o.label === 'Filesunny')).toBe(true);
    expect(SERVER_OPTIONS.some((o) => o.value === 'LuluStream' && o.label === 'LuluStream')).toBe(true);
    expect(HEADER_OPTIONS.some((o) => o.value === 'LuluStream' && o.label === 'LuluStream')).toBe(true);
    expect(SERVER_OPTIONS).toEqual(HEADER_OPTIONS);

    expect(SERVER_OPTIONS.some((o) => /filemoon|byse\.sx/i.test(o.value) || /filemoon/i.test(o.label))).toBe(false);
    expect(HEADER_OPTIONS.some((o) => /filemoon|byse\.sx/i.test(o.value) || /filemoon/i.test(o.label))).toBe(false);
    expect(SERVER_OPTIONS.some((o) => /earnvids\s*\/\s*vidhide/i.test(o.label))).toBe(false);
    expect(HEADER_OPTIONS.some((o) => /earnvids\s*\/\s*vidhide/i.test(o.label))).toBe(false);
  });

  it('normaliza etiquetas heredadas de servidor y deduce source correctamente', () => {
    expect(normalizeServerLabel('Byse')).toBe('Byse');
    expect(normalizeServerLabel('Byse.sx')).toBe('Byse');
    expect(normalizeServerLabel('filemoon')).toBe('Byse');
    expect(normalizeServerLabel('FileMoon / Bysekoze')).toBe('Byse');
    expect(normalizeServerLabel('earnvids')).toBe('EarnVids');
    expect(normalizeServerLabel('EarnVids / VidHide')).toBe('EarnVids');
    expect(normalizeServerLabel('vidhide')).toBe('VidHide');
    expect(normalizeServerLabel('vidhigh')).toBe('VidHigh');
    expect(normalizeServerLabel('virda')).toBe('Vidara');
    expect(normalizeServerLabel('youtube')).toBe('YouTube');
    expect(normalizeServerLabel('primeload')).toBe('Primeload');
    expect(normalizeServerLabel('primeoad')).toBe('Primeload');
    expect(normalizeServerLabel('flyfile')).toBe('FLYFILE');
    expect(normalizeServerLabel('streamcash')).toBe('STREAMCASH');
    expect(normalizeServerLabel('filesunny')).toBe('Filesunny');
    expect(normalizeServerLabel('lulustream')).toBe('LuluStream');
    expect(normalizeServerLabel('luluvdo')).toBe('LuluStream');
    expect(normalizeServerLabel('1080P')).toBe('1080P');

    expect(inferSourceFromSelection('YouTube')).toBe('youtubelink');
    expect(inferSourceFromSelection('Vidara')).toBe('supported_hosts');
    expect(inferSourceFromSelection('virda')).toBe('supported_hosts');
    expect(inferSourceFromSelection('Byse')).toBe('embed');
    expect(inferSourceFromSelection('EarnVids')).toBe('embed');
    expect(inferSourceFromSelection('VidHide')).toBe('embed');
  });

  it('prepareRegistrationLink asigna URLs canónicas y banderas de base de datos (youtubelink / supported_hosts)', () => {
    const yt = prepareRegistrationLink({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      server: 'YouTube',
      header: 'YouTube',
      source: 'embed'
    });
    expect(yt.link).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(yt.source).toBe('youtubelink');
    expect(yt.sourceFlags).toEqual({ embed: '0', youtubelink: '1', hls: '0', supported_hosts: '0' });

    const vidara = prepareRegistrationLink({
      url: 'https://vidara.to/e/vr42abc',
      server: 'virda',
      header: 'virda',
      source: 'embed'
    });
    expect(vidara.server).toBe('Vidara');
    expect(vidara.header).toBe('Vidara');
    expect(vidara.link).toBe('https://vidara.so/v/vr42abc');
    expect(vidara.source).toBe('supported_hosts');
    expect(vidara.sourceFlags).toEqual({ embed: '0', youtubelink: '0', hls: '0', supported_hosts: '1' });

    const byse = prepareRegistrationLink({
      url: 'https://bysesukior.com/e/bs999',
      server: 'FileMoon / Bysekoze',
      header: 'Byse.sx',
      source: 'embed'
    });
    expect(byse.server).toBe('Byse');
    expect(byse.header).toBe('Byse');
    expect(byse.link).toBe('https://bysekoze.com/e/bs999');
    expect(byse.sourceFlags).toEqual({ embed: '1', youtubelink: '0', hls: '0', supported_hosts: '0' });

    const vidhide = prepareRegistrationLink({
      url: 'https://vidhidepro.com/e/vh555',
      server: 'VidHide',
      header: 'VidHide',
      source: 'embed'
    });
    expect(vidhide.server).toBe('VidHide');
    expect(vidhide.header).toBe('VidHide');
    expect(vidhide.link).toBe('https://smoothpre.com/v/vh555');
    expect(vidhide.sourceFlags).toEqual({ embed: '1', youtubelink: '0', hls: '0', supported_hosts: '0' });

    const vidhigh = prepareRegistrationLink({
      url: 'https://vidhigh-player.com/CmMiQa7IiHY',
      server: 'vidhigh',
      header: 'vidhigh',
      source: 'embed'
    });
    expect(vidhigh.server).toBe('VidHigh');
    expect(vidhigh.header).toBe('VidHigh');
    expect(vidhigh.link).toBe('https://vidhigh-player.com/CmMiQa7IiHY');
    expect(vidhigh.sourceFlags).toEqual({ embed: '1', youtubelink: '0', hls: '0', supported_hosts: '0' });

    const earnvids = prepareRegistrationLink({
      url: 'https://earnvids.com/d/ev678',
      server: 'EarnVids',
      header: 'EarnVids',
      source: 'embed'
    });
    expect(earnvids.server).toBe('EarnVids');
    expect(earnvids.header).toBe('EarnVids');
    expect(earnvids.link).toBe('https://smoothpre.com/v/ev678');
    expect(earnvids.sourceFlags).toEqual({ embed: '1', youtubelink: '0', hls: '0', supported_hosts: '0' });

    const primeload = prepareRegistrationLink({
      url: 'https://primeload.co/e/pl123',
      server: 'primeoad',
      header: 'Primeload',
      source: 'embed'
    });
    expect(primeload.server).toBe('Primeload');
    expect(primeload.header).toBe('Primeload');
    expect(primeload.link).toBe('https://primeload.co/e/pl123');
    expect(primeload.source).toBe('embed');
    expect(primeload.sourceFlags).toEqual({ embed: '1', youtubelink: '0', hls: '0', supported_hosts: '0' });

    const streamcash = prepareRegistrationLink({
      url: 'https://streamcash.sx/v/3b1gBnk1Qu',
      server: 'streamcash',
      header: 'STREAMCASH',
      source: 'embed'
    });
    expect(streamcash.server).toBe('STREAMCASH');
    expect(streamcash.header).toBe('STREAMCASH');
    expect(streamcash.link).toBe('https://streamcash.to/embed/3b1gBnk1Qu');
    expect(streamcash.source).toBe('embed');
    expect(streamcash.sourceFlags).toEqual({ embed: '1', youtubelink: '0', hls: '0', supported_hosts: '0' });

    expect(buildDooplexSourceFlags('hls')).toEqual({ embed: '0', youtubelink: '0', hls: '1', supported_hosts: '0' });
    expect(getDooplexSourceBadgeLabel('youtubelink')).toBe('YOUTUBE');
    expect(getDooplexSourceBadgeLabel('supported_hosts')).toBe('SUPPORTED HOST');
    expect(getDooplexSourceBadgeLabel('hls')).toBe('HLS');
    expect(getDooplexSourceBadgeLabel('embed')).toBe('EMBED');
  });

  it('parseBulkEpisodesV2Text normaliza FileMoon/Bysekoze, YouTube y los 9 servidores en bloque', () => {
    const raw = `
EPISODIO 1 [T1·E1] - Inicio
  • [1080p HD] [Latino] virda -> https://vidara.to/e/vr111
  • [1080p HD] [Español España] YouTube -> https://youtu.be/abc123XYZ00
  • [1080p HD] [Subtitulado] Byse.sx -> https://bysesukior.com/d/bs222
  • [1080p HD] [Latino] UQLoad -> https://uqload.io/uq333.html
  • [1080p HD] [Latino] MixDrop -> https://mixdrop.co/f/mx444
  • [1080p HD] [Latino] VidHide -> https://vidhidepro.com/e/vh555
  • [1080p HD] [Latino] StreamWish -> https://streamwish.to/e/sw666
  • [1080p HD] [Latino] VOE -> https://voe.sx/d/vo777
  • [1080p HD] [Latino] DoodStream -> https://dood.to/d/dd888
`;

    const parsed = parseBulkEpisodesV2Text(raw, true, [], []);
    expect(parsed.groups).toHaveLength(1);
    const items = parsed.groups[0].items;
    expect(items).toHaveLength(9);

    expect(items[0]).toMatchObject({ server: '1080p HD Vidara', header: 'Vidara', link: 'https://vidara.so/v/vr111', source: 'supported_hosts', lang: 'LAT' });
    expect(items[1]).toMatchObject({ server: '1080p HD YouTube', header: 'YouTube', link: 'https://www.youtube.com/watch?v=abc123XYZ00', source: 'youtubelink', lang: 'CAST' });
    expect(items[2]).toMatchObject({ server: '1080p HD Byse', header: 'Byse', link: 'https://bysekoze.com/e/bs222', source: 'embed', lang: 'SUB' });
    expect(items[3]).toMatchObject({ server: '1080p HD UQLoad', link: 'https://uqload.vc/embed-uq333.html' });
    expect(items[4]).toMatchObject({ server: '1080p HD MixDrop', link: 'https://mixdrop.ps/e/mx444' });
    expect(items[5]).toMatchObject({ server: '1080p HD VidHide', header: 'VidHide', link: 'https://smoothpre.com/v/vh555' });
    expect(items[6]).toMatchObject({ server: '1080p HD StreamWish', link: 'https://streamwish.fun/e/sw666' });
    expect(items[7]).toMatchObject({ server: '1080p HD VOE', link: 'https://voe.sx/e/vo777' });
    expect(items[8]).toMatchObject({ server: '1080p HD DoodStream', link: 'https://playmogo.com/e/dd888' });
  });

  it('formatV2ServerValue y parseBulkEpisodesV2Text soportan quality_and_header, header_only y quality_only', () => {
    expect(formatV2ServerValue('1080p HD', 'Vidara', 'quality_and_header')).toBe('1080p HD Vidara');
    expect(formatV2ServerValue('Vidara', 'Vidara', 'quality_and_header')).toBe('Vidara');
    expect(formatV2ServerValue('1080p HD Vidara', 'Vidara', 'quality_and_header')).toBe('1080p HD Vidara');
    expect(formatV2ServerValue('1080p HD', 'Vidara', 'header_only')).toBe('Vidara');
    expect(formatV2ServerValue('1080p HD', 'Vidara', 'quality_only')).toBe('1080p HD');

    const block = `EPISODIO 1\n• [1080p HD] [Latino] virda -> https://vidara.to/e/vr111`;

    const asHeader = parseBulkEpisodesV2Text(block, true, [], [], 'header_only');
    expect(asHeader.groups[0].items[0]).toMatchObject({ server: 'Vidara', header: 'Vidara' });

    const asQuality = parseBulkEpisodesV2Text(block, true, [], [], 'quality_only');
    expect(asQuality.groups[0].items[0]).toMatchObject({ server: '1080p HD', header: 'Vidara' });
  });
});
