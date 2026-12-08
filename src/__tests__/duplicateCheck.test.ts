import { describe, it, expect } from 'vitest';
import {
  buildDooplexDuplicateKey,
  buildDuplicateResponse,
  computeNextMissingOrder,
  findCompositeDuplicateResponse,
  findDooplexDuplicateResponse,
  findDuplicateCompositeRow,
  findDuplicateDooplexRow,
  findDuplicateUrlRow,
  normalizeComparableUrl,
  normalizeDooplexFlag,
  shouldCheckDbDuplicate,
  trimNullableUrl
} from '../../server/duplicateCheck';
import { isDuplicateRegisterResponse } from '../lib/registrationUtils';

describe('DB Duplicate Link Detection Helpers', () => {
  it('normalizeComparableUrl unifica esquema, www, barra final y espacios sin alterar IDs', () => {
    expect(normalizeComparableUrl('  http://www.vidara.so/v/4Y2q4yZDtxGWw/  ')).toBe(
      'https://vidara.so/v/4Y2q4yZDtxGWw'
    );
    expect(normalizeComparableUrl('https://VIDARA.SO/v/4Y2q4yZDtxGWw')).toBe(
      'https://vidara.so/v/4Y2q4yZDtxGWw'
    );
    expect(normalizeComparableUrl('//youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(normalizeComparableUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://youtube.com/watch?v=dQw4w9WgXcQ'
    );
    expect(normalizeComparableUrl('https://vidara.so/v/AbCdEf')).not.toBe(
      normalizeComparableUrl('https://vidara.so/v/abcdef')
    );
    expect(normalizeComparableUrl(null)).toBe('');
    expect(normalizeComparableUrl('   ')).toBe('');
  });

  it('trimNullableUrl recorta espacios y convierte vacíos en null', () => {
    expect(trimNullableUrl('  https://voe.sx/e/abc123  ')).toBe('https://voe.sx/e/abc123');
    expect(trimNullableUrl('   ')).toBeNull();
    expect(trimNullableUrl(undefined)).toBeNull();
  });

  it('findDuplicateUrlRow detecta enlaces repetidos en columnas link, url o file_url', () => {
    const dooplexRows = [
      { id: 10, link: 'https://vidara.so/v/4Y2q4yZDtxGWw' },
      { id: 11, link: 'https://bysekoze.com/e/6wbosve3hlry' }
    ];
    expect(findDuplicateUrlRow(dooplexRows, 'link', 'http://vidara.so/v/4Y2q4yZDtxGWw/')).toEqual(dooplexRows[0]);
    expect(findDuplicateUrlRow(dooplexRows, 'link', 'https://vidara.so/v/OTRO_ID')).toBeNull();
    expect(findDuplicateUrlRow(dooplexRows, 'link', '')).toBeNull();

    const docinesRows = [{ id: 5, url: 'https://smoothpre.com/v/abc123', link_order: 2 }];
    expect(findDuplicateUrlRow(docinesRows, 'url', '  https://smoothpre.com/v/abc123  ')).toEqual(docinesRows[0]);

    const plusmovieRows = [{ video_file_id: 99, file_url: 'https://uqload.vc/embed-xyz123.html', order: 1 }];
    expect(findDuplicateUrlRow(plusmovieRows, 'file_url', 'https://www.uqload.vc/embed-xyz123.html')).toEqual(
      plusmovieRows[0]
    );
  });

  it('computeNextMissingOrder encuentra el primer hueco secuencial libre', () => {
    expect(computeNextMissingOrder([])).toBe(1);
    expect(computeNextMissingOrder([1, 2, 4])).toBe(3);
    expect(computeNextMissingOrder([1, 2, 3])).toBe(4);
  });

  it('buildDuplicateResponse y isDuplicateRegisterResponse usan el contrato unificado', () => {
    const res = buildDuplicateResponse({ id: '42' });
    expect(res).toEqual({
      success: true,
      duplicate: true,
      skipped: true,
      message: 'El enlace ya existe en la BD (omitido)',
      data: {
        id: '42',
        duplicate: true
      }
    });
    expect(isDuplicateRegisterResponse(res)).toBe(true);
    expect(isDuplicateRegisterResponse({ data: { id: '42' }, message: 'Registrado correctamente' })).toBe(false);
    expect(isDuplicateRegisterResponse(undefined)).toBe(false);
  });

  it('shouldCheckDbDuplicate activa por defecto y respeta opt-out explícito', () => {
    expect(shouldCheckDbDuplicate({})).toBe(true);
    expect(shouldCheckDbDuplicate(null)).toBe(true);
    expect(shouldCheckDbDuplicate({ check_duplicate: true })).toBe(true);
    expect(shouldCheckDbDuplicate({ check_duplicate: 1 })).toBe(true);
    expect(shouldCheckDbDuplicate({ check_duplicate: '1' })).toBe(true);
    expect(shouldCheckDbDuplicate({ check_duplicate: 'true' })).toBe(true);

    expect(shouldCheckDbDuplicate({ check_duplicate: false })).toBe(false);
    expect(shouldCheckDbDuplicate({ check_duplicate: 0 })).toBe(false);
    expect(shouldCheckDbDuplicate({ check_duplicate: '0' })).toBe(false);
    expect(shouldCheckDbDuplicate({ check_duplicate: 'FALSE' })).toBe(false);
    expect(shouldCheckDbDuplicate({}, false)).toBe(false);
  });

  it('findDuplicateDooplexRow permite misma URL con embed=1 y supported_hosts=1 y bloquea duplicados exactos', async () => {
    expect(normalizeDooplexFlag(1)).toBe('1');
    expect(normalizeDooplexFlag('true')).toBe('1');
    expect(normalizeDooplexFlag(null)).toBe('0');
    expect(normalizeDooplexFlag('0')).toBe('0');

    const existingRows = [
      {
        id: 10,
        link: 'https://vidara.so/v/abc123',
        lang: 'LAT',
        embed: 1,
        youtubelink: 0,
        hls: 0,
        supported_hosts: 0
      }
    ];

    // Misma URL con supported_hosts = 1 (y embed = 0) -> PERMITIDA
    expect(
      findDuplicateDooplexRow(existingRows, {
        link: 'https://www.vidara.so/v/abc123/',
        lang: 'LAT',
        embed: '0',
        youtubelink: '0',
        hls: '0',
        supported_hosts: '1'
      })
    ).toBeNull();

    // Misma URL pero distinto idioma -> PERMITIDA
    expect(
      findDuplicateDooplexRow(existingRows, {
        link: 'https://vidara.so/v/abc123',
        lang: 'CAST',
        embed: '1',
        youtubelink: '0',
        hls: '0',
        supported_hosts: '0'
      })
    ).toBeNull();

    // Misma URL con embed = 1 e idioma LAT -> DUPLICADA
    expect(
      findDuplicateDooplexRow(existingRows, {
        link: 'http://www.vidara.so/v/abc123/',
        lang: 'lat',
        embed: '1',
        youtubelink: null,
        hls: '',
        supported_hosts: false
      })
    ).toEqual(existingRows[0]);

    // Una vez registrados ambos modos (embed=1 y supported_hosts=1), repetir supported_hosts=1 -> DUPLICADA
    const bothRows = [
      ...existingRows,
      {
        id: 11,
        link: 'https://vidara.so/v/abc123',
        lang: 'LAT',
        embed: '0',
        youtubelink: '0',
        hls: '0',
        supported_hosts: '1'
      }
    ];
    expect(
      findDuplicateDooplexRow(bothRows, {
        link: 'https://vidara.so/v/abc123',
        lang: 'LAT',
        embed: 0,
        youtubelink: 0,
        hls: 0,
        supported_hosts: 1
      })
    ).toEqual(bothRows[1]);

    // Array JSON de supported_hosts coincide con cadena JSON serializada
    expect(
      buildDooplexDuplicateKey({
        link: 'https://vidara.so/v/abc123',
        lang: 'LAT',
        embed: 0,
        supported_hosts: ['streamwish']
      })
    ).toBe('https://vidara.so/v/abc123|LAT|0|0|0|["streamwish"]');

    // Wrapper async findDooplexDuplicateResponse respeta opt-out y devuelve contrato unificado
    const dupRes = await findDooplexDuplicateResponse(
      async () => bothRows,
      { link: 'https://vidara.so/v/abc123' },
      { link: 'https://vidara.so/v/abc123', lang: 'LAT', embed: '1', youtubelink: '0', hls: '0', supportedHosts: '0' }
    );
    expect(dupRes).toEqual(buildDuplicateResponse({ id: '10' }));

    const skippedRes = await findDooplexDuplicateResponse(
      async () => bothRows,
      { check_duplicate: false },
      { link: 'https://vidara.so/v/abc123', lang: 'LAT', embed: '1', youtubelink: '0', hls: '0', supportedHosts: '0' }
    );
    expect(skippedRes).toBeNull();
  });

  it('findDuplicateCompositeRow y findCompositeDuplicateResponse protegen Docines y PlusMovie por clave compuesta', () => {
    const docinesRows = [{ id: 5, url: 'https://streamwish.to/e/xyz', quality: 'LAT' }];
    expect(
      findDuplicateCompositeRow(docinesRows, 'url', 'https://www.streamwish.to/e/xyz/', [
        { column: 'quality', value: 'SUB' }
      ])
    ).toBeNull();
    expect(
      findCompositeDuplicateResponse(docinesRows, {}, 'url', 'http://streamwish.to/e/xyz', [
        { column: 'quality', value: 'lat' }
      ])
    ).toEqual(buildDuplicateResponse({ id: '5' }));

    const plusmovieRows = [{ video_file_id: 77, file_url: 'https://uqload.vc/embed-123.html', label: 'LAT' }];
    expect(
      findCompositeDuplicateResponse(
        plusmovieRows,
        {},
        'file_url',
        'https://www.uqload.vc/embed-123.html',
        [{ column: 'label', value: 'lat' }],
        'video_file_id'
      )
    ).toEqual(buildDuplicateResponse({ video_file_id: '77' }));
  });
});
