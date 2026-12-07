import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export interface UqloadApiEnvelope<T = unknown> {
  msg: string;
  status: number;
  server_time?: string;
  requests_available?: number;
  result?: T;
  error?: string;
}

export interface UqloadAccountInfo {
  files_total: string | number;
  storage_left: string | number;
  storage_used: string | number;
  login: string;
  email?: string;
  premium?: number | string;
  premium_expire?: string;
  balance?: string;
}

export interface UqloadAccountStatItem {
  day: string;
  downloads: string | number;
  views: string | number;
  views_adb?: string | number;
  views_prem?: string | number;
  sales?: string | number;
  refs?: string | number;
  profit_views?: string;
  profit_sales?: string;
  profit_refs?: string;
  profit_site?: string;
  profit_total: string;
}

export interface UqloadFolder {
  fld_id: string | number;
  name: string;
  code?: string;
}

export interface UqloadFile {
  file_code: string;
  title: string;
  thumbnail?: string;
  link?: string;
  canplay?: number | string;
  length?: string | number;
  views?: string | number;
  uploaded?: string;
  public?: string | number;
  fld_id?: string | number;
}

export interface UqloadFolderListResult {
  folders?: UqloadFolder[];
  files?: UqloadFile[];
}

export interface UqloadFileListResult {
  files?: UqloadFile[];
  results_total?: number;
  pages?: number;
  results?: number;
}

export interface UqloadFileInfo {
  file_code: string;
  file_title: string;
  file_descr?: string;
  cat_id?: string | number;
  player_img?: string;
  status?: number | string;
  file_last_download?: string;
  canplay?: number | string;
  file_public?: string | number;
  file_length?: string | number;
  file_views?: string | number;
  file_views_full?: string | number;
  file_created?: string;
  file_premium_only?: string | number;
  file_adult?: string | number;
  file_fld_id?: string | number;
  tags?: string;
}

export interface UqloadUploadedFileResult {
  filecode: string;
  filename: string;
  status: string;
}

export interface UqloadUploadFileResponse {
  msg: string;
  status: number;
  files?: UqloadUploadedFileResult[];
  error?: string;
}

export interface UqloadUrlUploadItem {
  remote_url: string;
  progress: string | number;
  status: string;
  file_code?: string;
  fld_id?: string | number;
}

export interface UqloadEncodingItem {
  file_code: string;
  title?: string;
  link?: string;
  progress: string | number;
  status: string;
  quality?: string;
}

export interface UqloadDeletedFile {
  file_code: string;
  deleted_by?: string;
  deleted_ago_sec?: string | number;
  deleted?: string;
  title?: string;
}

export interface UqloadDmcaFile {
  file_code: string;
  del_in_sec?: string | number;
  del_time?: string;
}

export interface UqloadDirectLinkResult {
  versions?: Array<{ url: string; name: string; size?: string | number }>;
  file_length?: string | number;
  player_img?: string;
  hls_direct?: string;
}

/**
 * Normalizes any Uqload file code or URL into canonical embed format `https://uqload.vc/embed-CODE.html`.
 */
export function getUqloadEmbedUrl(fileCode: string): string {
  const clean = fileCode
    .trim()
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/^embed-/i, '')
    .replace(/\.html?$/i, '');
  return clean ? `https://uqload.vc/embed-${clean}.html` : '';
}

export function formatUqloadDuration(secondsRaw?: string | number): string {
  const sec = Number(secondsRaw);
  if (!Number.isFinite(sec) || sec <= 0) return '--:--';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatUqloadBytes(bytesOrKb?: string | number, isKilobytes = false): string {
  const n = Number(bytesOrKb);
  if (!Number.isFinite(n) || n < 0) return '-';
  const bytes = isKilobytes ? n * 1024 : n;
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, i);
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(2)} ${units[i]}`;
}

async function callUqloadApi<T>(
  endpoint: string,
  params: Record<string, string | number | undefined> = {}
): Promise<UqloadApiEnvelope<T>> {
  const queryParams: Record<string, string | number> = { endpoint };
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && String(v) !== '') {
      queryParams[k] = v;
    }
  }

  try {
    const res = await axios.get<UqloadApiEnvelope<T>>(`${API_BASE}/api/uqload`, { params: queryParams });
    return typeof res.data === 'string' ? (JSON.parse(res.data) as UqloadApiEnvelope<T>) : res.data;
  } catch (err: unknown) {
    if (axios.isAxiosError(err) && err.response?.data && typeof err.response.data === 'object') {
      return err.response.data as UqloadApiEnvelope<T>;
    }
    throw err;
  }
}

// --- Account ---

export const getUqloadAccountInfo = () => callUqloadApi<UqloadAccountInfo>('account/info');

export const getUqloadAccountStats = (last = 14) => callUqloadApi<UqloadAccountStatItem[]>('account/stats', { last });

// --- Folder ---

export const listUqloadFolder = (fldId: string | number = '0', files: 0 | 1 = 1) =>
  callUqloadApi<UqloadFolderListResult>('folder/list', { fld_id: String(fldId), files });

export const createUqloadFolder = (params: {
  name: string;
  parentId?: string | number;
  descr?: string;
}) =>
  callUqloadApi<{ fld_id: string | number }>('folder/create', {
    name: params.name.trim(),
    parent_id: params.parentId !== undefined ? String(params.parentId) : '0',
    descr: params.descr?.trim() || undefined,
  });

export const editUqloadFolder = (params: {
  fldId: string | number;
  name?: string;
  parentId?: string | number;
  descr?: string;
}) =>
  callUqloadApi<string | boolean>('folder/edit', {
    fld_id: String(params.fldId),
    name: params.name?.trim(),
    parent_id: params.parentId !== undefined && String(params.parentId) !== '' ? String(params.parentId) : undefined,
    descr: params.descr !== undefined ? params.descr.trim() : undefined,
  });

export const deleteUqloadFolder = (fldId: string | number) =>
  callUqloadApi<unknown>('folder/delete', { fld_id: String(fldId) });

// --- File ---

export const listUqloadFiles = (params: {
  fldId?: string | number;
  title?: string;
  created?: string;
  publicOnly?: '' | '1' | '0';
  adultOnly?: '' | '1' | '0';
  perPage?: number;
  page?: number;
}) =>
  callUqloadApi<UqloadFileListResult>('file/list', {
    fld_id: params.fldId !== undefined && String(params.fldId) !== '' ? String(params.fldId) : undefined,
    title: params.title?.trim() || undefined,
    created: params.created?.trim() || undefined,
    public: params.publicOnly || undefined,
    adult: params.adultOnly || undefined,
    per_page: params.perPage ?? 50,
    page: params.page ?? 1,
  });

export const getUqloadFileInfo = (fileCodes: string | string[]) =>
  callUqloadApi<UqloadFileInfo[]>('file/info', {
    file_code: Array.isArray(fileCodes) ? fileCodes.join(',') : fileCodes,
  });

export const editUqloadFile = (params: {
  fileCode: string;
  fileTitle?: string;
  fileDescr?: string;
  catId?: string | number;
  fileFldId?: string | number;
  filePublic?: '0' | '1';
  fileAdult?: '0' | '1';
  tags?: string;
}) =>
  callUqloadApi<string | boolean>('file/edit', {
    file_code: params.fileCode,
    file_title: params.fileTitle?.trim(),
    file_descr: params.fileDescr !== undefined ? params.fileDescr.trim() : undefined,
    cat_id: params.catId !== undefined && String(params.catId) !== '' ? String(params.catId) : undefined,
    file_fld_id: params.fileFldId !== undefined && String(params.fileFldId) !== '' ? String(params.fileFldId) : undefined,
    file_public: params.filePublic,
    file_adult: params.fileAdult,
    tags: params.tags !== undefined ? params.tags.trim() : undefined,
  });

export const cloneUqloadFile = (params: {
  fileCode: string;
  fileTitle?: string;
  fldId?: string | number;
}) =>
  callUqloadApi<{ url: string; filecode: string }>('file/clone', {
    file_code: params.fileCode,
    file_title: params.fileTitle?.trim() || undefined,
    fld_id: params.fldId !== undefined && String(params.fldId) !== '' ? String(params.fldId) : undefined,
  });

export const deleteUqloadFile = (fileCode: string) =>
  callUqloadApi<unknown>('file/delete', { file_code: fileCode });

export const getUqloadDirectLink = (fileCode: string, q?: 'n' | 'h' | 'l' | 'o', hls?: boolean) =>
  callUqloadApi<UqloadDirectLinkResult>('file/direct_link', {
    file_code: fileCode,
    q: q || undefined,
    hls: hls ? 1 : undefined,
  });

export const getUqloadDeletedFiles = (last = 48) =>
  callUqloadApi<UqloadDeletedFile[]>('file/deleted', { last });

export const getUqloadDmcaFiles = (last = 72) =>
  callUqloadApi<UqloadDmcaFile[]>('file/dmca', { last });

export const getUqloadEncodings = (fileCode?: string) =>
  callUqloadApi<UqloadEncodingItem[]>('file/encodings', { file_code: fileCode || undefined });

export const getUqloadUrlUploads = (fileCode?: string) =>
  callUqloadApi<UqloadUrlUploadItem[]>('file/url_uploads', { file_code: fileCode || undefined });

export const runUqloadUrlUploadAction = (params: {
  restartErrors?: boolean;
  deleteErrors?: boolean;
  deleteAll?: boolean;
  deleteCode?: string;
}) =>
  callUqloadApi<unknown>('file/url_actions', {
    restart_errors: params.restartErrors ? 1 : undefined,
    delete_errors: params.deleteErrors ? 1 : undefined,
    delete_all: params.deleteAll ? 1 : undefined,
    delete_code: params.deleteCode || undefined,
  });

// --- Upload by URL ---

export const uploadUqloadByUrl = (params: {
  url: string;
  fldId?: string | number;
  catId?: string | number;
  filePublic?: '0' | '1';
  fileAdult?: '0' | '1';
  tags?: string;
}) =>
  callUqloadApi<{ filecode: string }>('upload/url', {
    url: params.url.trim(),
    fld_id: params.fldId !== undefined && String(params.fldId) !== '' ? String(params.fldId) : undefined,
    cat_id: params.catId !== undefined && String(params.catId) !== '' ? String(params.catId) : undefined,
    file_public: params.filePublic,
    file_adult: params.fileAdult,
    tags: params.tags?.trim() || undefined,
  });

// --- Upload Video from Browser (streaming via /api/uqload/upload) ---

export function uploadUqloadLocalFile(params: {
  file: File;
  fileTitle?: string;
  fileDescr?: string;
  snapshot?: File | null;
  fldId?: string | number;
  catId?: string | number;
  tags?: string;
  filePublic?: '0' | '1';
  fileAdult?: '0' | '1';
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void;
  signal?: AbortSignal;
}): Promise<UqloadUploadFileResponse> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    if (params.fileTitle?.trim()) formData.append('file_title', params.fileTitle.trim());
    if (params.fileDescr?.trim()) formData.append('file_descr', params.fileDescr.trim());
    if (params.fldId !== undefined && String(params.fldId) !== '' && String(params.fldId) !== '0') {
      formData.append('fld_id', String(params.fldId));
    }
    if (params.catId !== undefined && String(params.catId) !== '') {
      formData.append('cat_id', String(params.catId));
    }
    if (params.tags?.trim()) formData.append('tags', params.tags.trim());
    if (params.filePublic !== undefined) formData.append('file_public', params.filePublic);
    if (params.fileAdult !== undefined) formData.append('file_adult', params.fileAdult);
    if (params.snapshot) formData.append('snapshot', params.snapshot);
    formData.append('file', params.file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/api/uqload/upload`, true);

    const onAbort = () => xhr.abort();
    if (params.signal) {
      if (params.signal.aborted) {
        reject(new Error('Subida cancelada'));
        return;
      }
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      if (params.signal) {
        params.signal.removeEventListener('abort', onAbort);
      }
    };

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && params.onProgress) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        params.onProgress(pct, evt.loaded, evt.total);
      }
    };

    xhr.onload = () => {
      cleanup();
      try {
        const parsed = JSON.parse(xhr.responseText) as UqloadUploadFileResponse;
        if (xhr.status >= 400 && (!parsed.status || parsed.status < 400)) {
          reject(new Error(parsed.msg || parsed.error || `Error HTTP ${xhr.status} al subir el video`));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error(`Respuesta no válida del servidor (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Error de red al subir el video a Uqload'));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new Error('Subida cancelada por el usuario'));
    };

    xhr.send(formData);
  });
}

// --- Upload Subtitle ---

export async function uploadUqloadSubtitle(params: {
  fileCode: string;
  subLang: string;
  subFile: File;
}): Promise<UqloadApiEnvelope<unknown>> {
  const formData = new FormData();
  formData.append('file_code', params.fileCode.trim());
  formData.append('sub_lang', params.subLang.trim());
  formData.append('sub_file', params.subFile);

  const res = await fetch(`${API_BASE}/api/uqload/sub`, {
    method: 'POST',
    body: formData,
  });

  const text = await res.text();
  try {
    return JSON.parse(text) as UqloadApiEnvelope<unknown>;
  } catch {
    throw new Error(`Error ${res.status} al subir subtítulo`);
  }
}
