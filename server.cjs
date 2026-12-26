var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server/nodeServer.ts
var import_node_path6 = __toESM(require("node:path"), 1);

// server/env.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
function parseEnvContent(content) {
  const result = {};
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const line = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2 || value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}
var loadedDirs = /* @__PURE__ */ new Set();
function loadEnvFiles(baseDirs = [process.cwd()], options) {
  const nodeEnv = process.env.NODE_ENV?.trim();
  const candidates = [".env", ".env.local"];
  if (nodeEnv) {
    candidates.push(`.env.${nodeEnv}`, `.env.${nodeEnv}.local`);
  }
  const uniqueDirs = Array.from(new Set(baseDirs.map((d) => import_node_path.default.resolve(d))));
  for (const dir of uniqueDirs) {
    if (!options?.force && loadedDirs.has(dir)) continue;
    loadedDirs.add(dir);
    for (const fileName of candidates) {
      const fullPath = import_node_path.default.join(dir, fileName);
      if (!import_node_fs.default.existsSync(fullPath)) continue;
      try {
        const raw = import_node_fs.default.readFileSync(fullPath, "utf-8");
        const parsed = parseEnvContent(raw);
        for (const [k, v] of Object.entries(parsed)) {
          if (process.env[k] === void 0) {
            process.env[k] = v;
          }
        }
      } catch {
      }
    }
  }
}

// server/nodeApp.ts
var import_node_http2 = __toESM(require("node:http"), 1);
var import_node_fs5 = __toESM(require("node:fs"), 1);
var import_node_path5 = __toESM(require("node:path"), 1);

// server/apiPlugin.ts
var import_node_crypto3 = __toESM(require("node:crypto"), 1);
var import_node_fs4 = __toESM(require("node:fs"), 1);
var import_node_path4 = __toESM(require("node:path"), 1);
var import_promise = __toESM(require("mysql2/promise"), 1);
var import_bcryptjs = __toESM(require("bcryptjs"), 1);

// server/duplicateCheck.ts
function normalizeComparableUrl(rawUrl) {
  const trimmed = rawUrl === null || rawUrl === void 0 ? "" : String(rawUrl).trim();
  if (!trimmed) return "";
  const withProtocol = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  try {
    const parsed = new URL(withProtocol);
    const protocol = parsed.protocol === "http:" ? "https:" : parsed.protocol.toLowerCase();
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const port = parsed.port ? `:${parsed.port}` : "";
    const pathname = parsed.pathname.replace(/\/+$/, "");
    return `${protocol}//${hostname}${port}${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return withProtocol.replace(/^http:\/\//i, "https://").replace(/\/+$/, "");
  }
}
function trimNullableUrl(rawUrl) {
  if (rawUrl === null || rawUrl === void 0) return null;
  const trimmed = String(rawUrl).trim();
  return trimmed === "" ? null : trimmed;
}
function computeNextMissingOrder(orders) {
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
function normalizeDooplexFlag(value) {
  if (value === true || value === 1) return "1";
  if (value === false || value === 0 || value === null || value === void 0) return "0";
  if (Array.isArray(value)) {
    return value.length > 0 ? JSON.stringify(value) : "0";
  }
  const trimmed = String(value).trim();
  const lower = trimmed.toLowerCase();
  if (lower === "" || lower === "0" || lower === "false" || lower === "null" || lower === "undefined") {
    return "0";
  }
  if (lower === "1" || lower === "true") {
    return "1";
  }
  return trimmed;
}
function normalizeDooplexLang(value) {
  return typeof value === "string" || typeof value === "number" ? String(value).trim().toUpperCase() : "";
}
function buildDooplexDuplicateKey(identity) {
  const normalizedUrl = normalizeComparableUrl(identity.link);
  if (!normalizedUrl) return "";
  return [
    normalizedUrl,
    normalizeDooplexLang(identity.lang),
    normalizeDooplexFlag(identity.embed),
    normalizeDooplexFlag(identity.youtubelink),
    normalizeDooplexFlag(identity.hls),
    normalizeDooplexFlag(identity.supported_hosts)
  ].join("|");
}
function findDuplicateDooplexRow(rows, incoming) {
  const targetKey = buildDooplexDuplicateKey(incoming);
  if (!targetKey) return null;
  for (const row of rows) {
    if (buildDooplexDuplicateKey(row) === targetKey) {
      return row;
    }
  }
  return null;
}
function findDuplicateCompositeRow(rows, urlColumn, incomingUrl, extraColumns) {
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
async function findDooplexDuplicateResponse(queryRows, input, video) {
  if (!shouldCheckDbDuplicate(input) || !video.link) return null;
  const existingRows = await queryRows();
  const duplicateRow = findDuplicateDooplexRow(existingRows, {
    link: video.link,
    lang: video.lang,
    embed: video.embed,
    youtubelink: video.youtubelink,
    hls: video.hls,
    supported_hosts: video.supportedHosts
  });
  return duplicateRow ? buildDuplicateResponse({ id: String(duplicateRow.id) }) : null;
}
function findCompositeDuplicateResponse(rows, input, urlColumn, incomingUrl, extraColumns, idColumn = "id") {
  if (!shouldCheckDbDuplicate(input) || !incomingUrl) return null;
  const duplicateRow = findDuplicateCompositeRow(rows, urlColumn, incomingUrl, extraColumns);
  if (!duplicateRow) return null;
  return buildDuplicateResponse({ [String(idColumn)]: String(duplicateRow[idColumn]) });
}
function shouldCheckDbDuplicate(input, defaultEnabled = true) {
  if (!input || typeof input !== "object") return defaultEnabled;
  const flag = input.check_duplicate;
  if (flag === false || flag === 0) return false;
  if (flag === true || flag === 1) return true;
  if (typeof flag === "string") {
    const normalized = flag.trim().toLowerCase();
    if (normalized === "0" || normalized === "false") return false;
    if (normalized === "1" || normalized === "true") return true;
  }
  return defaultEnabled;
}
function buildDuplicateResponse(extraData = {}) {
  return {
    success: true,
    duplicate: true,
    skipped: true,
    message: "El enlace ya existe en la BD (omitido)",
    data: {
      ...extraData,
      duplicate: true
    }
  };
}

// server/uploadHandler.ts
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
var MAX_HEADER_BUFFER = 64 * 1024;
var MAX_APK_BYTES = Number(process.env.MAX_APK_UPLOAD_BYTES || 200 * 1024 * 1024);
var APK_UPLOAD_TARGETS = {
  streamnexus: "app-streamnexus.apk",
  movflix_iptv: "movflix_iptv.apk"
};
var ApkUploadHttpError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
function resolveApkTargetFilename(targetKey) {
  const normalized = (targetKey || "").trim().toLowerCase();
  if (!normalized || normalized === "streamnexus" || normalized === "app-streamnexus") {
    return APK_UPLOAD_TARGETS.streamnexus;
  }
  if (normalized === "movflix_iptv" || normalized === "movflix-iptv" || normalized === "moflix_iptv") {
    return APK_UPLOAD_TARGETS.movflix_iptv;
  }
  throw new ApkUploadHttpError(400, "Destino de aplicaci\xF3n no v\xE1lido");
}
function extractBoundary(contentType) {
  if (!contentType || !/multipart\/form-data/i.test(contentType)) {
    return null;
  }
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  return (match?.[1] || match?.[2] || "").trim() || null;
}
function parsePartDisposition(headerText) {
  const dispLine = headerText.split(/\r?\n/).find((line) => /^content-disposition\s*:/i.test(line));
  if (!dispLine) return {};
  const nameMatch = dispLine.match(/\bname="([^"]*)"/i);
  const filenameMatch = dispLine.match(/\bfilename="([^"]*)"/i);
  return {
    name: nameMatch?.[1],
    filename: filenameMatch?.[1]
  };
}
async function streamMultipartApkToFile(req, destinationDir, targetFilename = "app-streamnexus.apk") {
  const boundary = extractBoundary(req.headers["content-type"] ? String(req.headers["content-type"]) : void 0);
  if (!boundary) {
    throw new ApkUploadHttpError(400, "No se recibi\xF3 ning\xFAn archivo");
  }
  import_node_fs2.default.mkdirSync(destinationDir, { recursive: true });
  const destinationPath = import_node_path2.default.join(destinationDir, targetFilename);
  const tmpPath = import_node_path2.default.join(
    destinationDir,
    `.tmp-${targetFilename}-${process.pid}-${import_node_crypto.default.randomBytes(4).toString("hex")}`
  );
  const firstBoundary = Buffer.from(`--${boundary}`);
  const nextBoundary = Buffer.from(`\r
--${boundary}`);
  let state = "preamble";
  let buffer = Buffer.alloc(0);
  let writeStream = null;
  let bytesWritten = 0;
  let fileReceived = false;
  const closeStream = async () => {
    const stream = writeStream;
    if (!stream) return;
    writeStream = null;
    await new Promise((resolve, reject) => {
      stream.on("error", reject);
      stream.end(() => resolve());
    });
  };
  const cleanupTmp = () => {
    if (writeStream) {
      try {
        writeStream.destroy();
      } catch {
      }
      writeStream = null;
    }
    try {
      if (import_node_fs2.default.existsSync(tmpPath)) {
        import_node_fs2.default.unlinkSync(tmpPath);
      }
    } catch {
    }
  };
  const writeFileChunk = async (chunk) => {
    if (chunk.length === 0) return;
    bytesWritten += chunk.length;
    if (bytesWritten > MAX_APK_BYTES) {
      throw new ApkUploadHttpError(413, "El archivo APK excede el tama\xF1o m\xE1ximo permitido");
    }
    if (!writeStream) {
      throw new ApkUploadHttpError(500, "No se pudo escribir el archivo en el servidor");
    }
    const canContinue = writeStream.write(chunk);
    if (!canContinue) {
      await new Promise((resolve, reject) => {
        writeStream.once("drain", resolve);
        writeStream.once("error", reject);
      });
    }
  };
  try {
    for await (const rawChunk of req) {
      const chunk = typeof rawChunk === "string" ? Buffer.from(rawChunk) : rawChunk;
      if (state === "done") continue;
      buffer = buffer.length > 0 ? Buffer.concat([buffer, chunk]) : chunk;
      let progress = true;
      while (progress) {
        progress = false;
        if (state === "preamble" || state === "skip_part") {
          const targetBoundary = state === "preamble" ? firstBoundary : nextBoundary;
          const idx = buffer.indexOf(targetBoundary);
          if (idx === -1) {
            if (buffer.length > targetBoundary.length) {
              buffer = buffer.subarray(buffer.length - targetBoundary.length);
            }
            break;
          }
          buffer = buffer.subarray(idx + targetBoundary.length);
          if (buffer.length >= 2 && buffer.subarray(0, 2).toString() === "--") {
            state = "done";
            break;
          }
          if (buffer.length >= 2 && buffer[0] === 13 && buffer[1] === 10) {
            buffer = buffer.subarray(2);
          }
          state = "headers";
          progress = true;
        } else if (state === "headers") {
          const headerEnd = buffer.indexOf("\r\n\r\n");
          if (headerEnd === -1) {
            if (buffer.length > MAX_HEADER_BUFFER) {
              throw new ApkUploadHttpError(400, "Cabeceras multipart demasiado grandes");
            }
            break;
          }
          const headerText = buffer.subarray(0, headerEnd).toString("utf-8");
          buffer = buffer.subarray(headerEnd + 4);
          const disp = parsePartDisposition(headerText);
          if (disp.filename !== void 0) {
            const ext = import_node_path2.default.extname(disp.filename).toLowerCase();
            if (ext !== ".apk") {
              throw new ApkUploadHttpError(400, "El archivo debe ser .apk");
            }
            fileReceived = true;
            writeStream = import_node_fs2.default.createWriteStream(tmpPath);
            state = "file";
          } else {
            state = "skip_part";
          }
          progress = true;
        } else if (state === "file") {
          const idx = buffer.indexOf(nextBoundary);
          if (idx !== -1) {
            await writeFileChunk(buffer.subarray(0, idx));
            await closeStream();
            buffer = buffer.subarray(idx + nextBoundary.length);
            state = "done";
            break;
          }
          const safeFlushLen = buffer.length - nextBoundary.length;
          if (safeFlushLen > 0) {
            await writeFileChunk(buffer.subarray(0, safeFlushLen));
            buffer = buffer.subarray(safeFlushLen);
          }
          break;
        }
      }
    }
    await closeStream();
    if (!fileReceived || bytesWritten === 0) {
      throw new ApkUploadHttpError(400, "No se recibi\xF3 ning\xFAn archivo");
    }
    import_node_fs2.default.renameSync(tmpPath, destinationPath);
    return { filename: targetFilename, bytes: bytesWritten };
  } catch (err) {
    cleanupTmp();
    throw err;
  }
}
async function handleUploadApkRequest(req, res, staticDir, searchParams) {
  const setCors = (status, body) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.end(JSON.stringify(body));
  };
  if (req.method === "OPTIONS") {
    setCors(200, { ok: true });
    return;
  }
  if (req.method !== "POST") {
    setCors(405, { success: false, error: "M\xE9todo no permitido" });
    return;
  }
  try {
    const targetParam = searchParams?.get("app") ?? searchParams?.get("target");
    const targetFilename = resolveApkTargetFilename(targetParam);
    const saved = await streamMultipartApkToFile(req, staticDir, targetFilename);
    const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
    const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
    const url = `${proto}://${host}/${saved.filename}`;
    setCors(200, {
      success: true,
      filename: saved.filename,
      url
    });
  } catch (err) {
    if (err instanceof ApkUploadHttpError) {
      setCors(err.status, { success: false, error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : "No se pudo guardar el archivo en el servidor";
    setCors(500, { success: false, error: message });
  }
}

// server/torrentHandler.ts
var import_node_crypto2 = __toESM(require("node:crypto"), 1);
var import_node_fs3 = __toESM(require("node:fs"), 1);
var import_node_path3 = __toESM(require("node:path"), 1);
var MAX_TORRENT_BYTES = Number(process.env.MAX_TORRENT_UPLOAD_BYTES || 25 * 1024 * 1024);
var INDEX_FILENAME = "torrents.json";
var TorrentHttpError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
function resolveTorrentsDir(staticDir, overrideDir) {
  if (overrideDir && overrideDir.trim()) {
    return import_node_path3.default.resolve(overrideDir);
  }
  const envDir = process.env.TORRENTS_DIR?.trim();
  if (envDir) {
    return import_node_path3.default.resolve(envDir);
  }
  return import_node_path3.default.join(import_node_path3.default.dirname(import_node_path3.default.resolve(staticDir)), "torrents");
}
function stripTorrentExtension(filename) {
  return filename.replace(/\.torrent$/i, "").trim();
}
function buildStoredTorrentFilename(baseTitle, id) {
  const ascii = baseTitle.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^[-._]+|[-._]+$/g, "").slice(0, 80);
  const prefix = ascii || "archivo";
  return `${prefix}-${id}.torrent`;
}
function extractTorrentTitleFromBuffer(buffer) {
  if (!buffer || buffer.length < 2 || buffer[0] !== 100) {
    return null;
  }
  let offset = 0;
  function readByteString() {
    const colonIdx = buffer.indexOf(58, offset);
    if (colonIdx === -1 || colonIdx === offset) return null;
    const lenStr = buffer.subarray(offset, colonIdx).toString("ascii");
    if (!/^\d+$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const start = colonIdx + 1;
    const end = start + len;
    if (!Number.isSafeInteger(end) || end > buffer.length) return null;
    offset = end;
    return buffer.subarray(start, end);
  }
  function skipValue(depth) {
    if (depth > 20 || offset >= buffer.length) return false;
    const ch = buffer[offset];
    if (ch === 105) {
      const endIdx = buffer.indexOf(101, offset + 1);
      if (endIdx === -1) return false;
      offset = endIdx + 1;
      return true;
    }
    if (ch === 108) {
      offset += 1;
      while (offset < buffer.length && buffer[offset] !== 101) {
        if (!skipValue(depth + 1)) return false;
      }
      if (offset >= buffer.length || buffer[offset] !== 101) return false;
      offset += 1;
      return true;
    }
    if (ch === 100) {
      offset += 1;
      while (offset < buffer.length && buffer[offset] !== 101) {
        if (!readByteString()) return false;
        if (!skipValue(depth + 1)) return false;
      }
      if (offset >= buffer.length || buffer[offset] !== 101) return false;
      offset += 1;
      return true;
    }
    if (ch >= 48 && ch <= 57) {
      return readByteString() !== null;
    }
    return false;
  }
  try {
    offset = 1;
    while (offset < buffer.length && buffer[offset] !== 101) {
      const keyBuf = readByteString();
      if (!keyBuf) return null;
      const key = keyBuf.toString("utf-8");
      if (key === "info") {
        if (offset >= buffer.length || buffer[offset] !== 100) {
          return null;
        }
        offset += 1;
        let utf8Name = null;
        let defaultName = null;
        while (offset < buffer.length && buffer[offset] !== 101) {
          const infoKeyBuf = readByteString();
          if (!infoKeyBuf) break;
          const infoKey = infoKeyBuf.toString("utf-8");
          if ((infoKey === "name.utf-8" || infoKey === "name") && offset < buffer.length && buffer[offset] >= 48 && buffer[offset] <= 57) {
            const valBuf = readByteString();
            if (!valBuf) break;
            const decoded = valBuf.subarray(0, 512).toString("utf-8").trim();
            if (decoded) {
              if (infoKey === "name.utf-8") {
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
function normalizeTorrentQueryText(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[._:/\\-]+/g, " ").replace(/\s+/g, " ").trim();
}
function matchesTorrentFilter(item, query) {
  const cleanQuery = normalizeTorrentQueryText(query);
  if (!cleanQuery) return true;
  const titleNorm = normalizeTorrentQueryText(item.title);
  const fileNorm = normalizeTorrentQueryText(stripTorrentExtension(item.originalFilename));
  const combined = `${titleNorm} ${fileNorm}`;
  const compactQuery = cleanQuery.replace(/\s+/g, "");
  const compactCombined = combined.replace(/\s+/g, "");
  if (compactQuery && compactCombined.includes(compactQuery)) {
    return true;
  }
  const tokens = cleanQuery.split(" ").filter(Boolean);
  return tokens.every((token) => combined.includes(token));
}
function getIndexPath(torrentsDir) {
  return import_node_path3.default.join(torrentsDir, INDEX_FILENAME);
}
function loadTorrentIndex(torrentsDir) {
  const indexPath = getIndexPath(torrentsDir);
  if (!import_node_fs3.default.existsSync(indexPath)) {
    return [];
  }
  try {
    const raw = import_node_fs3.default.readFileSync(indexPath, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) => {
      return Boolean(entry) && typeof entry === "object" && typeof entry.id === "string" && typeof entry.title === "string" && typeof entry.storedFilename === "string";
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}
function saveTorrentIndex(torrentsDir, records) {
  import_node_fs3.default.mkdirSync(torrentsDir, { recursive: true });
  const indexPath = getIndexPath(torrentsDir);
  const tmpPath = import_node_path3.default.join(torrentsDir, `.tmp-${INDEX_FILENAME}-${process.pid}-${import_node_crypto2.default.randomBytes(4).toString("hex")}`);
  import_node_fs3.default.writeFileSync(tmpPath, JSON.stringify(records, null, 2) + "\n", "utf-8");
  import_node_fs3.default.renameSync(tmpPath, indexPath);
}
function extractBoundary2(contentType) {
  if (!contentType || !/multipart\/form-data/i.test(contentType)) {
    return null;
  }
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  return (match?.[1] || match?.[2] || "").trim() || null;
}
function parsePartHeaders(headerText) {
  const dispLine = headerText.split(/\r?\n/).find((line) => /^content-disposition\s*:/i.test(line));
  if (!dispLine) return {};
  const nameMatch = dispLine.match(/\bname="([^"]*)"/i);
  const filenameMatch = dispLine.match(/\bfilename="([^"]*)"/i);
  return {
    name: nameMatch?.[1],
    filename: filenameMatch?.[1]
  };
}
function splitBuffer(buf, delimiter) {
  const parts = [];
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
async function readRequestBody(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const rawChunk of req) {
    const chunk = typeof rawChunk === "string" ? Buffer.from(rawChunk) : rawChunk;
    total += chunk.length;
    if (total > maxBytes) {
      throw new TorrentHttpError(413, "El archivo .torrent excede el tama\xF1o m\xE1ximo permitido");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function parseMultipartPayload(body, contentType) {
  const boundary = extractBoundary2(contentType);
  if (!boundary) {
    throw new TorrentHttpError(400, "Solicitud multipart inv\xE1lida");
  }
  const boundaryBuf = Buffer.from(`--${boundary}`);
  const sections = splitBuffer(body, boundaryBuf);
  const fields = {};
  let uploadedFile;
  for (let i = 1; i < sections.length; i++) {
    let part = sections[i];
    if (part.length >= 2 && part[0] === 45 && part[1] === 45) {
      break;
    }
    if (part.length >= 2 && part[0] === 13 && part[1] === 10) {
      part = part.subarray(2);
    }
    if (part.length >= 2 && part[part.length - 2] === 13 && part[part.length - 1] === 10) {
      part = part.subarray(0, part.length - 2);
    }
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd === -1) continue;
    const headerText = part.subarray(0, headerEnd).toString("utf-8");
    const partBody = part.subarray(headerEnd + 4);
    const disp = parsePartHeaders(headerText);
    if (disp.filename !== void 0) {
      if (!uploadedFile) {
        uploadedFile = {
          filename: import_node_path3.default.basename(disp.filename),
          data: partBody
        };
      }
    } else if (disp.name) {
      fields[disp.name] = partBody.toString("utf-8").trim();
    }
  }
  return { fields, file: uploadedFile };
}
async function readJsonBody(req) {
  const raw = await readRequestBody(req, 1024 * 1024);
  const text = raw.toString("utf-8").trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    throw new TorrentHttpError(400, "JSON inv\xE1lido");
  }
}
function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.end(JSON.stringify(body));
}
function buildPublicTorrentItem(req, record) {
  const downloadPath = `/torrents/${encodeURIComponent(record.storedFilename)}`;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  const downloadUrl = host ? `${proto}://${host}${downloadPath}` : downloadPath;
  return {
    ...record,
    downloadPath,
    downloadUrl
  };
}
async function handleTorrentFileRequest(req, res, torrentsDir, pathname) {
  if (!pathname.startsWith("/torrents/")) {
    return false;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "M\xE9todo no permitido" });
    return true;
  }
  const rawSegment = pathname.slice("/torrents/".length);
  let decodedName = "";
  try {
    decodedName = decodeURIComponent(rawSegment);
  } catch {
    res.statusCode = 400;
    res.end("Bad Request");
    return true;
  }
  if (!decodedName || decodedName.includes("/") || decodedName.includes("\\") || decodedName.includes("..") || !/\.torrent$/i.test(decodedName)) {
    res.statusCode = 400;
    res.end("Nombre de archivo inv\xE1lido");
    return true;
  }
  const resolvedDir = import_node_path3.default.resolve(torrentsDir);
  const filePath = import_node_path3.default.resolve(resolvedDir, decodedName);
  const dirPrefix = resolvedDir.endsWith(import_node_path3.default.sep) ? resolvedDir : `${resolvedDir}${import_node_path3.default.sep}`;
  if (!filePath.startsWith(dirPrefix) || !import_node_fs3.default.existsSync(filePath)) {
    sendJson(res, 404, { error: "Archivo .torrent no encontrado" });
    return true;
  }
  const stat = import_node_fs3.default.statSync(filePath);
  if (!stat.isFile()) {
    sendJson(res, 404, { error: "Archivo .torrent no encontrado" });
    return true;
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/x-bittorrent");
  res.setHeader("Content-Length", stat.size);
  res.setHeader("Content-Disposition", `attachment; filename="${import_node_path3.default.basename(filePath)}"`);
  res.setHeader("Cache-Control", "no-cache");
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  const stream = import_node_fs3.default.createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) {
      sendJson(res, 500, { error: "No se pudo leer el archivo .torrent" });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
  return true;
}
async function handleTorrentApiRequest(req, res, torrentsDir, searchParams) {
  const method = (req.method || "GET").toUpperCase();
  if (method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return;
  }
  try {
    if (method === "GET") {
      const q = searchParams?.get("q") || "";
      const allItems = loadTorrentIndex(torrentsDir).filter((item) => matchesTorrentFilter(item, q));
      sendJson(res, 200, {
        success: true,
        items: allItems.map((item) => buildPublicTorrentItem(req, item))
      });
      return;
    }
    if (method === "POST") {
      const body = await readRequestBody(req, MAX_TORRENT_BYTES + 256 * 1024);
      const contentType = req.headers["content-type"] ? String(req.headers["content-type"]) : void 0;
      const { fields, file } = parseMultipartPayload(body, contentType);
      if (!file || !file.filename) {
        throw new TorrentHttpError(400, "No se recibi\xF3 ning\xFAn archivo .torrent");
      }
      if (import_node_path3.default.extname(file.filename).toLowerCase() !== ".torrent") {
        throw new TorrentHttpError(400, "El archivo debe tener extensi\xF3n .torrent");
      }
      if (file.data.length === 0) {
        throw new TorrentHttpError(400, "El archivo .torrent est\xE1 vac\xEDo");
      }
      if (file.data.length > MAX_TORRENT_BYTES) {
        throw new TorrentHttpError(413, "El archivo .torrent excede el tama\xF1o m\xE1ximo permitido");
      }
      const id = import_node_crypto2.default.randomBytes(6).toString("hex");
      const filenameTitle = stripTorrentExtension(file.filename);
      const parsedTitle = extractTorrentTitleFromBuffer(file.data);
      const explicitTitle = fields.title?.trim();
      const title = explicitTitle || parsedTitle || filenameTitle || `torrent-${id}`;
      const storedFilename = buildStoredTorrentFilename(explicitTitle || filenameTitle || parsedTitle || "archivo", id);
      import_node_fs3.default.mkdirSync(torrentsDir, { recursive: true });
      const targetPath = import_node_path3.default.join(torrentsDir, storedFilename);
      const tmpPath = import_node_path3.default.join(torrentsDir, `.tmp-${storedFilename}`);
      import_node_fs3.default.writeFileSync(tmpPath, file.data);
      import_node_fs3.default.renameSync(tmpPath, targetPath);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const record = {
        id,
        title,
        originalFilename: file.filename,
        storedFilename,
        size: file.data.length,
        createdAt: now,
        updatedAt: now
      };
      const existing = loadTorrentIndex(torrentsDir);
      saveTorrentIndex(torrentsDir, [record, ...existing]);
      sendJson(res, 200, {
        success: true,
        item: buildPublicTorrentItem(req, record)
      });
      return;
    }
    if (method === "PUT" || method === "PATCH") {
      const payload = await readJsonBody(req);
      const id = typeof payload.id === "string" ? payload.id.trim() : "";
      const newTitle = typeof payload.title === "string" ? payload.title.trim() : "";
      if (!id) {
        throw new TorrentHttpError(400, "Falta el par\xE1metro id");
      }
      if (!newTitle) {
        throw new TorrentHttpError(400, "El t\xEDtulo no puede estar vac\xEDo");
      }
      const records = loadTorrentIndex(torrentsDir);
      const targetIndex = records.findIndex((item) => item.id === id);
      if (targetIndex === -1) {
        throw new TorrentHttpError(404, "Torrent no encontrado");
      }
      const updated = {
        ...records[targetIndex],
        title: newTitle,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      records[targetIndex] = updated;
      saveTorrentIndex(torrentsDir, records);
      sendJson(res, 200, {
        success: true,
        item: buildPublicTorrentItem(req, updated)
      });
      return;
    }
    if (method === "DELETE") {
      let id = searchParams?.get("id")?.trim() || "";
      if (!id) {
        const payload = await readJsonBody(req);
        if (typeof payload.id === "string") {
          id = payload.id.trim();
        }
      }
      if (!id) {
        throw new TorrentHttpError(400, "Falta el par\xE1metro id para eliminar");
      }
      const records = loadTorrentIndex(torrentsDir);
      const target = records.find((item) => item.id === id);
      if (!target) {
        throw new TorrentHttpError(404, "Torrent no encontrado");
      }
      const remaining = records.filter((item) => item.id !== id);
      saveTorrentIndex(torrentsDir, remaining);
      const filePath = import_node_path3.default.join(torrentsDir, import_node_path3.default.basename(target.storedFilename));
      try {
        if (import_node_fs3.default.existsSync(filePath)) {
          import_node_fs3.default.unlinkSync(filePath);
        }
      } catch {
      }
      sendJson(res, 200, {
        success: true,
        deletedId: id
      });
      return;
    }
    sendJson(res, 405, { success: false, error: "M\xE9todo no permitido" });
  } catch (err) {
    if (err instanceof TorrentHttpError) {
      sendJson(res, err.status, { success: false, error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : "Error interno en el gestor de torrents";
    sendJson(res, 500, { success: false, error: message });
  }
}

// server/uqloadHandler.ts
var import_node_http = __toESM(require("node:http"), 1);
var import_node_https = __toESM(require("node:https"), 1);
var UQLOAD_API_BASE = "https://uqload.vc/api";
var ALLOWED_UQLOAD_ENDPOINTS = /* @__PURE__ */ new Set([
  "account/info",
  "account/stats",
  "upload/server",
  "upload/url",
  "file/info",
  "file/edit",
  "file/list",
  "file/direct_link",
  "file/clone",
  "file/delete",
  "file/deleted",
  "file/dmca",
  "file/encodings",
  "file/url_uploads",
  "file/url_actions",
  "folder/list",
  "folder/create",
  "folder/edit",
  "folder/delete"
]);
function sendJson2(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}
function getUqloadApiKey(env) {
  if (!env) {
    loadEnvFiles();
  }
  const source = env || process.env;
  return String(source.API_key_uqload || source.API_KEY_UQLOAD || "").trim();
}
function isAllowedUqloadEndpoint(endpoint) {
  const normalized = endpoint.replace(/^\/+|\/+$/g, "");
  return ALLOWED_UQLOAD_ENDPOINTS.has(normalized);
}
function buildUqloadTargetUrl(endpoint, apiKey, searchParams, apiBase = UQLOAD_API_BASE) {
  const cleanEndpoint = endpoint.replace(/^\/+|\/+$/g, "");
  const base = apiBase.replace(/\/+$/, "");
  const upstreamUrl = new URL(`${base}/${cleanEndpoint}`);
  upstreamUrl.searchParams.set("key", apiKey);
  searchParams.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "endpoint" || lower === "key") return;
    upstreamUrl.searchParams.set(key, value);
  });
  return upstreamUrl.toString();
}
function extractMultipartBoundary(contentType) {
  if (!contentType || !/multipart\/form-data/i.test(contentType)) {
    return null;
  }
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  return (match?.[1] || match?.[2] || "").trim() || null;
}
function buildPrependedKeyPart(boundary, apiKey) {
  return Buffer.from(
    `--${boundary}\r
Content-Disposition: form-data; name="key"\r
\r
${apiKey}\r
`,
    "utf-8"
  );
}
async function streamMultipartWithKey(req, targetUrl, apiKey) {
  const rawContentType = req.headers["content-type"] ? String(req.headers["content-type"]) : "";
  const boundary = extractMultipartBoundary(rawContentType);
  if (!boundary) {
    throw new Error("Se esperaba multipart/form-data con boundary v\xE1lido");
  }
  const parsedTarget = new URL(targetUrl);
  if (parsedTarget.protocol !== "http:" && parsedTarget.protocol !== "https:") {
    throw new Error("URL de servidor de subida no v\xE1lida");
  }
  const keyPart = buildPrependedKeyPart(boundary, apiKey);
  const rawLength = req.headers["content-length"] ? Number(req.headers["content-length"]) : NaN;
  const headers = {
    "Content-Type": rawContentType,
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    Accept: "application/json, text/plain, */*"
  };
  if (Number.isFinite(rawLength) && rawLength >= 0) {
    headers["Content-Length"] = rawLength + keyPart.length;
  }
  const transport = parsedTarget.protocol === "https:" ? import_node_https.default : import_node_http.default;
  return await new Promise((resolve, reject) => {
    let settled = false;
    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const upstreamReq = transport.request(
      parsedTarget,
      {
        method: "POST",
        headers
      },
      (upstreamRes) => {
        const chunks = [];
        upstreamRes.on("data", (chunk) => {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        });
        upstreamRes.on("end", () => {
          if (settled) return;
          settled = true;
          resolve({
            status: upstreamRes.statusCode || 200,
            contentType: String(upstreamRes.headers["content-type"] || "application/json; charset=utf-8"),
            body: Buffer.concat(chunks).toString("utf-8")
          });
        });
        upstreamRes.on("error", (err) => finishErr(err));
      }
    );
    upstreamReq.on("error", (err) => finishErr(err));
    const onClientAbort = () => {
      upstreamReq.destroy();
      finishErr(new Error("Subida cancelada por el cliente"));
    };
    const onClientError = (err) => {
      upstreamReq.destroy();
      finishErr(err);
    };
    req.once("aborted", onClientAbort);
    req.once("error", onClientError);
    upstreamReq.write(keyPart);
    req.pipe(upstreamReq);
    req.resume();
  });
}
async function resolveUqloadUploadServer(apiKey, apiBase = UQLOAD_API_BASE) {
  const base = apiBase.replace(/\/+$/, "");
  const res = await fetch(`${base}/upload/server?key=${encodeURIComponent(apiKey)}`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "application/json, text/plain, */*"
    }
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Respuesta inv\xE1lida de upload/server (${res.status})`);
  }
  if (!parsed || typeof parsed.result !== "string" || !/^https?:\/\//i.test(parsed.result.trim())) {
    throw new Error(parsed?.msg || `No se pudo obtener el servidor de subida (status ${parsed?.status ?? res.status})`);
  }
  return parsed.result.trim();
}
async function handleUqloadRequest(req, res, routeKey, searchParams, options = {}) {
  if (routeKey !== "/uqload" && routeKey !== "/uqload/upload" && routeKey !== "/uqload/sub") {
    return false;
  }
  const apiKey = getUqloadApiKey();
  if (!apiKey) {
    sendJson2(res, 500, {
      status: 500,
      msg: "Falta configurar la variable de entorno API_key_uqload en el servidor",
      error: "Falta configurar la variable de entorno API_key_uqload en el servidor"
    });
    return true;
  }
  const apiBase = (options.apiBase || UQLOAD_API_BASE).replace(/\/+$/, "");
  if (routeKey === "/uqload/upload" || routeKey === "/uqload/sub") {
    if (req.method !== "POST") {
      sendJson2(res, 405, { status: 405, msg: "M\xE9todo no permitido", error: "M\xE9todo no permitido" });
      return true;
    }
    req.pause();
    try {
      const targetUrl = routeKey === "/uqload/sub" ? `${apiBase}/upload/sub` : await resolveUqloadUploadServer(apiKey, apiBase);
      const upstream = await streamMultipartWithKey(req, targetUrl, apiKey);
      res.statusCode = upstream.status;
      res.setHeader("Content-Type", upstream.contentType);
      res.end(upstream.body);
    } catch (err) {
      req.resume();
      const message = err instanceof Error ? err.message : "Error al subir archivo a Uqload";
      sendJson2(res, 502, { status: 502, msg: message, error: message });
    }
    return true;
  }
  const endpoint = searchParams.get("endpoint") || "";
  if (!isAllowedUqloadEndpoint(endpoint)) {
    sendJson2(res, 400, {
      status: 400,
      msg: "Endpoint de Uqload no permitido o faltante",
      error: "Endpoint de Uqload no permitido o faltante"
    });
    return true;
  }
  try {
    const targetUrl = buildUqloadTargetUrl(endpoint, apiKey, searchParams, apiBase);
    const upstream = await fetch(targetUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*"
      }
    });
    const text = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
    res.end(text);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al conectar con la API de Uqload";
    sendJson2(res, 502, { status: 502, msg: message, error: message });
  }
  return true;
}

// src/lib/versioning.ts
var STREAMNEXUS_VERSION_REGEX = /^[0-9]\.[0-9]$/;
function isValidStreamNexusVersion(value) {
  return typeof value === "string" && STREAMNEXUS_VERSION_REGEX.test(value);
}

// server/apiPlugin.ts
var pools = {};
function getDbConfig(prefix) {
  loadEnvFiles();
  const host = (process.env[`${prefix}_DB_HOST`] || process.env.DB_HOST || "localhost").trim();
  const rawPort = (process.env[`${prefix}_DB_PORT`] || process.env.DB_PORT || "3306").trim();
  const port = Number(rawPort) || 3306;
  const user = (process.env[`${prefix}_DB_USER`] || process.env.DB_USER || "").trim();
  const password = process.env[`${prefix}_DB_PASSWORD`] ?? process.env.DB_PASSWORD ?? "";
  const database = (process.env[`${prefix}_DB_NAME`] || process.env[`${prefix}_DB_DATABASE`] || process.env.DB_NAME || "").trim();
  if (!user || !database) {
    throw new Error(
      `Faltan variables de entorno de MySQL para ${prefix} (${prefix}_DB_HOST, ${prefix}_DB_NAME, ${prefix}_DB_USER, ${prefix}_DB_PASSWORD)`
    );
  }
  return { host, port, user, password, database };
}
function getPool(prefix) {
  const existing = pools[prefix];
  if (existing) return existing;
  const cfg = getDbConfig(prefix);
  const connectionLimit = Number(
    prefix === "DOOPLEX" ? process.env.DB_POOL_LIMIT || 3 : process.env.DB_SUB_POOL_LIMIT || 2
  );
  const pool = import_promise.default.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    charset: "utf8mb4",
    waitForConnections: true,
    connectionLimit: Number.isFinite(connectionLimit) && connectionLimit > 0 ? connectionLimit : 2,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 1e4
  });
  pools[prefix] = pool;
  return pool;
}
var getDooplexPool = () => getPool("DOOPLEX");
var getDocinesPool = () => getPool("DOCINES");
var getPlusmoviePool = () => getPool("PLUSMOVIE");
function generateStreamKey(length = 12) {
  const chars = "0123456789abcdefghijklmnopqrstuvwxyz";
  let key = "";
  for (let i = 0; i < length; i++) {
    key += chars[Math.floor(Math.random() * chars.length)];
  }
  return key;
}
function nowDatetime() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace("T", " ");
}
function md5(str) {
  return import_node_crypto3.default.createHash("md5").update(str).digest("hex");
}
function verifyPassword(plain, storedHash) {
  if (!storedHash) return false;
  if (storedHash.startsWith("$2y$") || storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$")) {
    const normalized = storedHash.replace(/^\$2y\$/, "$2a$");
    try {
      if (import_bcryptjs.default.compareSync(plain, normalized)) return true;
    } catch {
    }
  }
  if (storedHash.toLowerCase() === md5(plain).toLowerCase()) return true;
  if (storedHash === plain) return true;
  return false;
}
function sendJson3(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With, X-Proxy-Headers, X-Proxy-Cookies"
  );
  res.end(JSON.stringify(payload));
}
function toSqlParam(val) {
  if (val === void 0 || val === null) return null;
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") return val;
  return String(val);
}
function errorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}
function buildDooplexVideoUpdate(input, includeAnimeEpisodeId = false) {
  const updateFields = [];
  const values = [];
  if (includeAnimeEpisodeId && input.anime_episode_id !== void 0 && String(input.anime_episode_id).trim() !== "") {
    updateFields.push("anime_episode_id = ?");
    values.push(toSqlParam(input.anime_episode_id));
  }
  for (const [key, col] of [
    ["server", "server"],
    ["header", "header"],
    ["link", "`link`"],
    ["lang", "lang"]
  ]) {
    if (input[key] !== void 0 && String(input[key]).trim() !== "") {
      updateFields.push(`${col} = ?`);
      values.push(String(input[key]).trim());
    }
  }
  if ("embed" in input) {
    updateFields.push("embed = ?");
    values.push(typeof input.embed === "boolean" ? input.embed ? 1 : 0 : toSqlParam(input.embed));
  }
  if ("youtubelink" in input) {
    updateFields.push("youtubelink = ?");
    values.push(toSqlParam(input.youtubelink));
  }
  if ("hls" in input) {
    updateFields.push("hls = ?");
    values.push(typeof input.hls === "boolean" ? input.hls ? 1 : 0 : toSqlParam(input.hls));
  }
  if ("supported_hosts" in input) {
    updateFields.push("supported_hosts = ?");
    values.push(
      Array.isArray(input.supported_hosts) ? JSON.stringify(input.supported_hosts) : toSqlParam(input.supported_hosts)
    );
  }
  return { updateFields, values };
}
function extractDooplexVideoInsert(input) {
  return {
    server: toSqlParam(input.server),
    header: toSqlParam(input.header),
    link: trimNullableUrl(input.link),
    lang: toSqlParam(input.lang),
    embed: typeof input.embed === "boolean" ? input.embed ? 1 : 0 : toSqlParam(input.embed),
    youtubelink: toSqlParam(input.youtubelink),
    hls: typeof input.hls === "boolean" ? input.hls ? 1 : 0 : toSqlParam(input.hls),
    supportedHosts: Array.isArray(input.supported_hosts) ? JSON.stringify(input.supported_hosts) : toSqlParam(input.supported_hosts)
  };
}
async function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf-8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          resolve(parsed);
          return;
        }
      } catch {
      }
      const params = new URLSearchParams(raw);
      const obj = {};
      for (const [k, v] of params.entries()) {
        obj[k] = v;
      }
      resolve(obj);
    });
    req.on("error", () => resolve({}));
  });
}
async function handleLoginDooplex(req, res) {
  if (req.method !== "POST") {
    sendJson3(res, 405, { success: false, error: "M\xE9todo no permitido" });
    return;
  }
  const input = await readBody(req);
  const email = input.email ? String(input.email).trim() : "";
  const password = input.password ? String(input.password) : "";
  if (!email || !password) {
    sendJson3(res, 400, { success: false, error: "Faltan par\xE1metros (email, password)" });
    return;
  }
  try {
    const [rows] = await getDooplexPool().query(
      "SELECT * FROM `users` WHERE `email` = ? LIMIT 1",
      [email]
    );
    const user = rows[0];
    if (!user) {
      sendJson3(res, 401, { success: false, error: "Credenciales inv\xE1lidas" });
      return;
    }
    const storedPassword = String(user.password ?? "");
    if (!verifyPassword(password, storedPassword)) {
      sendJson3(res, 401, { success: false, error: "Credenciales inv\xE1lidas" });
      return;
    }
    const role = user.role ?? (user.premuim !== void 0 ? user.premuim ? "premium" : "user" : "admin");
    const username = user.name ?? user.username ?? email;
    sendJson3(res, 200, {
      success: true,
      message: "Login correcto",
      data: {
        username,
        role
      }
    });
  } catch (err) {
    sendJson3(res, 500, { success: false, error: "Error al procesar el login: " + errorMessage(err) });
  }
}
async function handleDashboard(req, res) {
  if (req.method !== "GET") {
    sendJson3(res, 405, { success: false, error: "M\xE9todo no permitido" });
    return;
  }
  try {
    const [[moviesRow]] = await getDooplexPool().query("SELECT COUNT(*) AS total FROM movies");
    const [[seriesRow]] = await getDooplexPool().query("SELECT COUNT(*) AS total FROM series");
    const [[animesRow]] = await getDooplexPool().query("SELECT COUNT(*) AS total FROM animes");
    sendJson3(res, 200, {
      success: true,
      data: {
        dooplex: {
          movies: Number(moviesRow?.total ?? 0),
          series: Number(seriesRow?.total ?? 0),
          animes: Number(animesRow?.total ?? 0)
        }
      }
    });
  } catch (err) {
    sendJson3(res, 500, {
      success: false,
      error: "Error al obtener conteos del dashboard: " + errorMessage(err)
    });
  }
}
async function handleMovieDooplex(req, res, query) {
  const method = req.method || "GET";
  try {
    if (method === "GET") {
      const tmdbId = query.get("tmdb_id");
      const movieId = query.get("movie_id");
      if (tmdbId) {
        const [rows] = await getDooplexPool().query(
          "SELECT id, title FROM movies WHERE tmdb_id = ?",
          [tmdbId]
        );
        sendJson3(res, 200, { success: true, data: rows });
      } else if (movieId) {
        const [rows] = await getDooplexPool().query(
          "SELECT id, server, header, link, lang, embed, youtubelink, hls, supported_hosts FROM movie_videos WHERE movie_id = ?",
          [movieId]
        );
        sendJson3(res, 200, { success: true, data: rows });
      } else {
        sendJson3(res, 400, { error: "Faltan par\xE1metros (tmdb_id o movie_id)" });
      }
      return;
    }
    if (method === "DELETE") {
      let id = query.get("id");
      if (!id) {
        const input = await readBody(req);
        if (input.id !== void 0) id = String(input.id);
      }
      if (!id) {
        sendJson3(res, 400, { error: "Falta el par\xE1metro id para eliminar" });
        return;
      }
      await getDooplexPool().execute("DELETE FROM movie_videos WHERE id = ?", [id]);
      sendJson3(res, 200, { success: true, message: "Eliminado correctamente" });
      return;
    }
    if (method === "POST" || method === "PUT") {
      const input = await readBody(req);
      const id = input.id ?? null;
      const currentTime = nowDatetime();
      if (method === "PUT" || id !== null) {
        if (!id) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro id para actualizar" });
          return;
        }
        const { updateFields, values } = buildDooplexVideoUpdate(input, false);
        if (updateFields.length === 0) {
          sendJson3(res, 200, { message: "No se enviaron datos v\xE1lidos para actualizar o no hubieron cambios" });
          return;
        }
        updateFields.push("updated_at = ?");
        values.push(currentTime);
        values.push(toSqlParam(id));
        await getDooplexPool().execute(`UPDATE movie_videos SET ${updateFields.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, {
          success: true,
          message: "Actualizado correctamente",
          updated_at: currentTime
        });
      } else {
        const movieId = toSqlParam(input.movie_id);
        if (!movieId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro movie_id para el registro" });
          return;
        }
        const { server, header, link, lang, embed, youtubelink, hls, supportedHosts } = extractDooplexVideoInsert(input);
        const duplicateRes = await findDooplexDuplicateResponse(
          async () => {
            const [rows] = await getDooplexPool().query(
              "SELECT id, `link`, lang, embed, youtubelink, hls, supported_hosts FROM movie_videos WHERE movie_id = ?",
              [movieId]
            );
            return rows;
          },
          input,
          { link, lang, embed, youtubelink, hls, supportedHosts }
        );
        if (duplicateRes) {
          sendJson3(res, 200, duplicateRes);
          return;
        }
        const [result] = await getDooplexPool().execute(
          "INSERT INTO movie_videos (movie_id, server, header, `link`, lang, embed, youtubelink, hls, supported_hosts, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [movieId, server, header, link, lang, embed, youtubelink, hls, supportedHosts, currentTime, currentTime]
        );
        sendJson3(res, 200, {
          success: true,
          message: "Registrado correctamente",
          data: {
            id: String(result.insertId),
            created_at: currentTime,
            updated_at: currentTime
          }
        });
      }
      return;
    }
    sendJson3(res, 405, { error: "M\xE9todo no permitido" });
  } catch (err) {
    sendJson3(res, 500, { error: "Error en movie_dooplex: " + errorMessage(err) });
  }
}
async function handleSeriesDooplex(req, res, query) {
  const method = req.method || "GET";
  try {
    if (method === "GET") {
      const tmdbId = query.get("tmdb_id");
      const serieId = query.get("serie_id");
      const seasonId = query.get("season_id");
      const episodeId = query.get("episode_id");
      if (tmdbId) {
        const [rows] = await getDooplexPool().query("SELECT id, name FROM series WHERE tmdb_id = ?", [
          tmdbId
        ]);
        sendJson3(res, 200, { success: true, data: rows });
      } else if (serieId) {
        const [rows] = await getDooplexPool().query(
          "SELECT id, season_number, name FROM seasons WHERE serie_id = ?",
          [serieId]
        );
        sendJson3(res, 200, { success: true, data: rows });
      } else if (seasonId) {
        const [rows] = await getDooplexPool().query(
          "SELECT id, episode_number, name FROM episodes WHERE season_id = ?",
          [seasonId]
        );
        sendJson3(res, 200, { success: true, data: rows });
      } else if (episodeId) {
        const [rows] = await getDooplexPool().query(
          "SELECT id, server, header, link, lang, embed, youtubelink, hls, supported_hosts FROM serie_videos WHERE episode_id = ?",
          [episodeId]
        );
        sendJson3(res, 200, { success: true, data: rows });
      } else {
        sendJson3(res, 400, { error: "Faltan par\xE1metros (tmdb_id, serie_id, season_id o episode_id)" });
      }
      return;
    }
    if (method === "DELETE") {
      let id = query.get("id");
      if (!id) {
        const input = await readBody(req);
        if (input.id !== void 0) id = String(input.id);
      }
      if (!id) {
        sendJson3(res, 400, { error: "Falta el par\xE1metro id para eliminar" });
        return;
      }
      await getDooplexPool().execute("DELETE FROM serie_videos WHERE id = ?", [id]);
      sendJson3(res, 200, { success: true, message: "Eliminado correctamente" });
      return;
    }
    if (method === "POST" || method === "PUT") {
      const input = await readBody(req);
      const id = input.id ?? null;
      const episodesId = input.episodes_id ?? null;
      const currentTime = nowDatetime();
      if (episodesId !== null) {
        if (!episodesId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro episodes_id para actualizar" });
          return;
        }
        const updateFields = [];
        const values = [];
        for (const k of ["name", "overview", "still_path", "still_path_tv"]) {
          if (input[k] !== void 0 && input[k] !== null && String(input[k]).trim() !== "") {
            updateFields.push(`${k} = ?`);
            values.push(toSqlParam(input[k]));
          }
        }
        if (updateFields.length === 0) {
          sendJson3(res, 200, { message: "No hay datos v\xE1lidos para actualizar" });
          return;
        }
        values.push(toSqlParam(episodesId));
        await getDooplexPool().execute(`UPDATE episodes SET ${updateFields.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, { success: true, message: "Actualizado correctamente" });
      } else if (method === "PUT" || id !== null) {
        if (!id) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro id para actualizar" });
          return;
        }
        const { updateFields, values } = buildDooplexVideoUpdate(input, false);
        if (updateFields.length === 0) {
          sendJson3(res, 200, { message: "No se enviaron datos v\xE1lidos para actualizar o no hubieron cambios" });
          return;
        }
        updateFields.push("updated_at = ?");
        values.push(currentTime);
        values.push(toSqlParam(id));
        await getDooplexPool().execute(`UPDATE serie_videos SET ${updateFields.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, {
          success: true,
          message: "Actualizado correctamente",
          updated_at: currentTime
        });
      } else {
        const episodeId = toSqlParam(input.episode_id);
        if (!episodeId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro episode_id para el registro" });
          return;
        }
        const { server, header, link, lang, embed, youtubelink, hls, supportedHosts } = extractDooplexVideoInsert(input);
        const duplicateRes = await findDooplexDuplicateResponse(
          async () => {
            const [rows] = await getDooplexPool().query(
              "SELECT id, `link`, lang, embed, youtubelink, hls, supported_hosts FROM serie_videos WHERE episode_id = ?",
              [episodeId]
            );
            return rows;
          },
          input,
          { link, lang, embed, youtubelink, hls, supportedHosts }
        );
        if (duplicateRes) {
          sendJson3(res, 200, duplicateRes);
          return;
        }
        const [result] = await getDooplexPool().execute(
          "INSERT INTO serie_videos (episode_id, server, header, `link`, lang, embed, youtubelink, hls, supported_hosts, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [episodeId, server, header, link, lang, embed, youtubelink, hls, supportedHosts, currentTime, currentTime]
        );
        sendJson3(res, 200, {
          success: true,
          message: "Registrado correctamente",
          data: {
            id: String(result.insertId),
            created_at: currentTime,
            updated_at: currentTime
          }
        });
      }
      return;
    }
    sendJson3(res, 405, { error: "M\xE9todo no permitido" });
  } catch (err) {
    sendJson3(res, 500, { error: "Error en series_dooplex: " + errorMessage(err) });
  }
}
async function handleAnimeDooplex(req, res, query) {
  const method = req.method || "GET";
  try {
    if (method === "GET") {
      const tmdbId = query.get("tmdb_id");
      const animeId = query.get("anime_id");
      const animeSeasonId = query.get("anime_season_id");
      const animeEpisodeId = query.get("anime_episode_id");
      if (tmdbId) {
        const [rows] = await getDooplexPool().query("SELECT id, name FROM animes WHERE tmdb_id = ?", [
          tmdbId
        ]);
        sendJson3(res, 200, { success: true, data: rows });
      } else if (animeId) {
        const [rows] = await getDooplexPool().query("SELECT * FROM anime_seasons WHERE anime_id = ?", [
          animeId
        ]);
        sendJson3(res, 200, { success: true, data: rows });
      } else if (animeSeasonId) {
        const [rows] = await getDooplexPool().query(
          "SELECT id, episode_number, name FROM anime_episodes WHERE anime_season_id = ?",
          [animeSeasonId]
        );
        sendJson3(res, 200, { success: true, data: rows });
      } else if (animeEpisodeId) {
        const [rows] = await getDooplexPool().query(
          "SELECT id, anime_episode_id, server, header, `link`, lang, embed, youtubelink, hls, supported_hosts FROM anime_videos WHERE anime_episode_id = ?",
          [animeEpisodeId]
        );
        sendJson3(res, 200, { success: true, data: rows });
      } else {
        sendJson3(res, 400, { error: "Faltan par\xE1metros (tmdb_id, anime_id, anime_season_id o anime_episode_id)" });
      }
      return;
    }
    if (method === "DELETE") {
      let id = query.get("id");
      if (!id) {
        const input = await readBody(req);
        if (input.id !== void 0) id = String(input.id);
      }
      if (!id) {
        sendJson3(res, 400, { error: "Falta el par\xE1metro id para eliminar" });
        return;
      }
      await getDooplexPool().execute("DELETE FROM anime_videos WHERE id = ?", [id]);
      sendJson3(res, 200, { success: true, message: "Eliminado correctamente" });
      return;
    }
    if (method === "POST" || method === "PUT") {
      const input = await readBody(req);
      const id = input.id ?? null;
      const animeEpisodesId = input.anime_episodes_id ?? null;
      const currentTime = nowDatetime();
      if (animeEpisodesId !== null) {
        if (!animeEpisodesId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro anime_episodes_id para actualizar" });
          return;
        }
        const updateFields = [];
        const values = [];
        for (const k of ["name", "overview", "still_path", "still_path_tv"]) {
          if (input[k] !== void 0 && input[k] !== null && String(input[k]).trim() !== "") {
            updateFields.push(`${k} = ?`);
            values.push(toSqlParam(input[k]));
          }
        }
        if (updateFields.length === 0) {
          sendJson3(res, 200, { message: "No hay datos v\xE1lidos para actualizar" });
          return;
        }
        values.push(toSqlParam(animeEpisodesId));
        await getDooplexPool().execute(`UPDATE anime_episodes SET ${updateFields.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, { success: true, message: "Actualizado correctamente" });
      } else if (method === "PUT" || id !== null) {
        if (!id) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro id para actualizar" });
          return;
        }
        const { updateFields, values } = buildDooplexVideoUpdate(input, true);
        if (updateFields.length === 0) {
          sendJson3(res, 200, { message: "No se enviaron datos v\xE1lidos para actualizar o no hubieron cambios" });
          return;
        }
        updateFields.push("updated_at = ?");
        values.push(currentTime);
        values.push(toSqlParam(id));
        await getDooplexPool().execute(`UPDATE anime_videos SET ${updateFields.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, {
          success: true,
          message: "Actualizado correctamente",
          updated_at: currentTime
        });
      } else {
        const animeEpisodeId = toSqlParam(input.anime_episode_id);
        if (!animeEpisodeId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro anime_episode_id para el registro" });
          return;
        }
        const { server, header, link, lang, embed, youtubelink, hls, supportedHosts } = extractDooplexVideoInsert(input);
        const duplicateRes = await findDooplexDuplicateResponse(
          async () => {
            const [rows] = await getDooplexPool().query(
              "SELECT id, `link`, lang, embed, youtubelink, hls, supported_hosts FROM anime_videos WHERE anime_episode_id = ?",
              [animeEpisodeId]
            );
            return rows;
          },
          input,
          { link, lang, embed, youtubelink, hls, supportedHosts }
        );
        if (duplicateRes) {
          sendJson3(res, 200, duplicateRes);
          return;
        }
        const [result] = await getDooplexPool().execute(
          "INSERT INTO anime_videos (anime_episode_id, server, header, `link`, lang, embed, youtubelink, hls, supported_hosts, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            animeEpisodeId,
            server,
            header,
            link,
            lang,
            embed,
            youtubelink,
            hls,
            supportedHosts,
            currentTime,
            currentTime
          ]
        );
        sendJson3(res, 200, {
          success: true,
          message: "Registrado correctamente",
          data: {
            id: String(result.insertId),
            created_at: currentTime,
            updated_at: currentTime
          }
        });
      }
      return;
    }
    sendJson3(res, 405, { error: "M\xE9todo no permitido" });
  } catch (err) {
    sendJson3(res, 500, { error: "Error en anime_dooplex: " + errorMessage(err) });
  }
}
async function handleMovieDocines(req, res, query) {
  const method = req.method || "GET";
  try {
    if (method === "GET") {
      const tmdbid = query.get("tmdbid");
      const movieId = query.get("movie_id");
      if (tmdbid) {
        const [rows] = await getDocinesPool().query("SELECT id, name FROM movies WHERE TMDB_ID = ?", [
          tmdbid
        ]);
        sendJson3(res, 200, { data: rows });
      } else if (movieId) {
        const [rows] = await getDocinesPool().query(
          "SELECT id, name, url, quality, link_order FROM movie_play_links WHERE movie_id = ?",
          [movieId]
        );
        sendJson3(res, 200, { data: rows });
      } else {
        sendJson3(res, 200, { error: "Faltan par\xE1metros (tmdbid o movie_id)" });
      }
      return;
    }
    if (method === "DELETE") {
      let id = query.get("id");
      if (!id) {
        const input = await readBody(req);
        if (input.id !== void 0) id = String(input.id);
      }
      if (!id) {
        sendJson3(res, 400, { error: "Falta el par\xE1metro id" });
        return;
      }
      await getDocinesPool().execute("DELETE FROM movie_play_links WHERE id = ?", [id]);
      sendJson3(res, 200, { message: "Eliminado correctamente" });
      return;
    }
    if (method === "POST" || method === "PUT") {
      const input = await readBody(req);
      const id = input.id ?? null;
      const moviesId = input.movies_id ?? null;
      if (id !== null) {
        if (!id) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro id para actualizar" });
          return;
        }
        const updates = [];
        const values = [];
        for (const k of ["name", "url", "link_order", "quality"]) {
          if (input[k] !== void 0 && input[k] !== null && input[k] !== "") {
            updates.push(`${k} = ?`);
            values.push(toSqlParam(input[k]));
          }
        }
        if (updates.length === 0) {
          sendJson3(res, 200, { message: "No hay datos v\xE1lidos para actualizar" });
          return;
        }
        values.push(toSqlParam(id));
        await getDocinesPool().execute(`UPDATE movie_play_links SET ${updates.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, { message: "Actualizado correctamente" });
      } else if (moviesId !== null) {
        if (!moviesId || !input.movie_name || String(input.movie_name).trim() === "") {
          sendJson3(res, 400, { error: "Faltan par\xE1metros (movies_id o movie_name)" });
          return;
        }
        await getDocinesPool().execute("UPDATE movies SET name = ? WHERE id = ?", [
          toSqlParam(input.movie_name),
          toSqlParam(moviesId)
        ]);
        sendJson3(res, 200, { message: "Actualizado correctamente" });
      } else if (method === "PUT") {
        sendJson3(res, 400, { error: "Faltan par\xE1metros (id o movies_id)" });
      } else {
        const movieId = toSqlParam(input.movie_id);
        if (!movieId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro movie_id para el registro" });
          return;
        }
        const cleanUrl = trimNullableUrl(input.url);
        const [existingRows] = await getDocinesPool().query(
          "SELECT id, url, quality, link_order FROM movie_play_links WHERE movie_id = ? ORDER BY link_order ASC",
          [movieId]
        );
        const duplicateRes = findCompositeDuplicateResponse(existingRows, input, "url", cleanUrl, [
          { column: "quality", value: input.quality }
        ]);
        if (duplicateRes) {
          sendJson3(res, 200, duplicateRes);
          return;
        }
        const nextLinkOrder = computeNextMissingOrder(existingRows.map((row) => Number(row.link_order ?? 0)));
        const [result] = await getDocinesPool().execute(
          "INSERT INTO movie_play_links (movie_id, name, url, quality, link_order, type, status, skip_available, link_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [movieId, toSqlParam(input.name), cleanUrl, toSqlParam(input.quality), nextLinkOrder, "Embed", 1, 0, 0]
        );
        sendJson3(res, 200, {
          message: "Registrado correctamente",
          data: {
            id: String(result.insertId),
            link_order: nextLinkOrder
          }
        });
      }
      return;
    }
    sendJson3(res, 405, { error: "M\xE9todo no permitido" });
  } catch (err) {
    sendJson3(res, 500, { error: "Error en movie_docines: " + errorMessage(err) });
  }
}
async function handleSeriesDocines(req, res, query) {
  const method = req.method || "GET";
  try {
    if (method === "GET") {
      const tmdbid = query.get("tmdbid");
      const webSeriesId = query.get("web_series_id");
      const seasonId = query.get("season_id");
      const episodeId = query.get("episode_id");
      if (tmdbid) {
        const [rows] = await getDocinesPool().query("SELECT id, name FROM web_series WHERE TMDB_ID = ?", [
          tmdbid
        ]);
        sendJson3(res, 200, { data: rows });
      } else if (webSeriesId) {
        const [rows] = await getDocinesPool().query(
          "SELECT id, Session_Name, season_order FROM web_series_seasons WHERE web_series_id = ?",
          [webSeriesId]
        );
        sendJson3(res, 200, { data: rows });
      } else if (seasonId) {
        const [rows] = await getDocinesPool().query(
          "SELECT id, Episoade_Name, episoade_order FROM web_series_episoade WHERE season_id = ? ORDER BY episoade_order ASC, id ASC",
          [seasonId]
        );
        sendJson3(res, 200, { data: rows });
      } else if (episodeId) {
        const [rows] = await getDocinesPool().query(
          "SELECT id, name, url, quality FROM episode_play_links WHERE episode_id = ?",
          [episodeId]
        );
        sendJson3(res, 200, { data: rows });
      } else {
        sendJson3(res, 200, { error: "Faltan par\xE1metros (tmdbid, web_series_id, season_id o episode_id)" });
      }
      return;
    }
    if (method === "DELETE") {
      let id = query.get("id");
      if (!id) {
        const input = await readBody(req);
        if (input.id !== void 0) id = String(input.id);
      }
      if (!id) {
        sendJson3(res, 400, { error: "Falta el par\xE1metro id" });
        return;
      }
      await getDocinesPool().execute("DELETE FROM episode_play_links WHERE id = ?", [id]);
      sendJson3(res, 200, { message: "Eliminado correctamente" });
      return;
    }
    if (method === "POST" || method === "PUT") {
      const input = await readBody(req);
      const id = input.id ?? null;
      const webSeriesEpisoadeId = input.web_series_episoade_id ?? input.episodes_id ?? null;
      if (webSeriesEpisoadeId !== null) {
        if (!webSeriesEpisoadeId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro web_series_episoade_id para actualizar" });
          return;
        }
        const updates = [];
        const values = [];
        for (const k of ["Episoade_Name", "episoade_image", "episoade_description"]) {
          if (input[k] !== void 0 && input[k] !== null && String(input[k]).trim() !== "") {
            updates.push(`${k} = ?`);
            values.push(toSqlParam(input[k]));
          }
        }
        if (updates.length === 0) {
          sendJson3(res, 200, { message: "No hay datos v\xE1lidos para actualizar" });
          return;
        }
        values.push(toSqlParam(webSeriesEpisoadeId));
        await getDocinesPool().execute(`UPDATE web_series_episoade SET ${updates.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, { message: "Actualizado correctamente" });
      } else if (id !== null) {
        if (!id) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro id para actualizar" });
          return;
        }
        const updates = [];
        const values = [];
        for (const k of ["name", "url", "quality"]) {
          if (input[k] !== void 0 && input[k] !== null && input[k] !== "") {
            updates.push(`${k} = ?`);
            values.push(toSqlParam(input[k]));
          }
        }
        if (updates.length === 0) {
          sendJson3(res, 200, { message: "No hay datos v\xE1lidos para actualizar" });
          return;
        }
        values.push(toSqlParam(id));
        await getDocinesPool().execute(`UPDATE episode_play_links SET ${updates.join(", ")} WHERE id = ?`, values);
        sendJson3(res, 200, { message: "Actualizado correctamente" });
      } else if (method === "PUT") {
        sendJson3(res, 400, { error: "Faltan par\xE1metros (id o web_series_episoade_id)" });
      } else {
        const episodeId = toSqlParam(input.episode_id);
        if (!episodeId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro episode_id para el registro" });
          return;
        }
        const cleanUrl = trimNullableUrl(input.url);
        const [existingRows] = await getDocinesPool().query(
          "SELECT id, url, quality FROM episode_play_links WHERE episode_id = ?",
          [episodeId]
        );
        const duplicateRes = findCompositeDuplicateResponse(existingRows, input, "url", cleanUrl, [
          { column: "quality", value: input.quality }
        ]);
        if (duplicateRes) {
          sendJson3(res, 200, duplicateRes);
          return;
        }
        const linkOrder = existingRows.length + 1;
        const [result] = await getDocinesPool().execute(
          "INSERT INTO episode_play_links (name, episode_id, url, quality, status, type, skip_available, link_type, link_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [toSqlParam(input.name), episodeId, cleanUrl, toSqlParam(input.quality), 1, "Embed", 0, 0, linkOrder]
        );
        sendJson3(res, 200, {
          message: "Registrado correctamente",
          data: {
            id: String(result.insertId),
            link_order: linkOrder
          }
        });
      }
      return;
    }
    sendJson3(res, 405, { error: "M\xE9todo no permitido" });
  } catch (err) {
    sendJson3(res, 500, { error: "Error en series_docines: " + errorMessage(err) });
  }
}
async function handleMoviePlusmovie(req, res, query) {
  const method = req.method || "GET";
  try {
    if (method === "GET") {
      const tmdbid = query.get("tmdbid");
      const videosId = query.get("videos_id");
      if (tmdbid) {
        const [rows] = await getPlusmoviePool().query(
          "SELECT title, videos_id FROM videos WHERE tmdbid = ?",
          [tmdbid]
        );
        sendJson3(res, 200, { data: rows });
      } else if (videosId) {
        const [rows] = await getPlusmoviePool().query(
          "SELECT video_file_id, file_url, label, `order` FROM video_file WHERE videos_id = ?",
          [videosId]
        );
        sendJson3(res, 200, { data: rows });
      } else {
        sendJson3(res, 200, { error: "Faltan par\xE1metros (tmdbid o videos_id)" });
      }
      return;
    }
    if (method === "DELETE") {
      let videoFileId = query.get("video_file_id");
      if (!videoFileId) {
        const input = await readBody(req);
        if (input.video_file_id !== void 0) videoFileId = String(input.video_file_id);
      }
      if (!videoFileId) {
        sendJson3(res, 400, { error: "Falta el par\xE1metro video_file_id" });
        return;
      }
      await getPlusmoviePool().execute("DELETE FROM video_file WHERE video_file_id = ?", [videoFileId]);
      sendJson3(res, 200, { message: "Eliminado correctamente" });
      return;
    }
    if (method === "POST" || method === "PUT") {
      const input = await readBody(req);
      const videoFileId = input.video_file_id ?? null;
      if (method === "PUT" || videoFileId !== null) {
        if (!videoFileId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro video_file_id para actualizar" });
          return;
        }
        await getPlusmoviePool().execute(
          "UPDATE video_file SET file_url = ?, label = ?, `order` = ? WHERE video_file_id = ?",
          [toSqlParam(input.file_url), toSqlParam(input.label), toSqlParam(input.order), toSqlParam(videoFileId)]
        );
        sendJson3(res, 200, { message: "Actualizado correctamente" });
      } else {
        const videosId = toSqlParam(input.videos_id);
        const cleanFileUrl = trimNullableUrl(input.file_url);
        if (!videosId || !cleanFileUrl || !input.label) {
          sendJson3(res, 400, { error: "Faltan par\xE1metros (videos_id, file_url, label)" });
          return;
        }
        const [existingRows] = await getPlusmoviePool().query(
          "SELECT video_file_id, file_url, label, `order` FROM video_file WHERE videos_id = ? ORDER BY `order` ASC",
          [videosId]
        );
        const duplicateRes = findCompositeDuplicateResponse(
          existingRows,
          input,
          "file_url",
          cleanFileUrl,
          [{ column: "label", value: input.label }],
          "video_file_id"
        );
        if (duplicateRes) {
          sendJson3(res, 200, duplicateRes);
          return;
        }
        const nextOrder = computeNextMissingOrder(existingRows.map((row) => Number(row.order ?? 0)));
        const streamKey = generateStreamKey(12);
        const [result] = await getPlusmoviePool().execute(
          "INSERT INTO video_file (stream_key, videos_id, file_source, source_type, file_url, label, `order`) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [streamKey, videosId, "embed", "link", cleanFileUrl, toSqlParam(input.label), nextOrder]
        );
        sendJson3(res, 200, {
          message: "Registrado correctamente",
          data: {
            video_file_id: String(result.insertId),
            stream_key: streamKey,
            order: nextOrder
          }
        });
      }
      return;
    }
    sendJson3(res, 405, { error: "M\xE9todo no permitido" });
  } catch (err) {
    sendJson3(res, 500, { error: "Error en movie_plusmovie: " + errorMessage(err) });
  }
}
async function handleSeriesPlusmovie(req, res, query) {
  const method = req.method || "GET";
  try {
    if (method === "GET") {
      const title = query.get("title");
      const videosInfoId = query.get("videos_info_id");
      const tmdbid = query.get("tmdbid");
      const videosId = query.get("videos_id");
      const seasonsId = query.get("seasons_id");
      if (title) {
        const [rows] = await getPlusmoviePool().query(
          "SELECT videos_id, title, tmdbid FROM videos WHERE title LIKE ?",
          [`%${title}%`]
        );
        sendJson3(res, 200, { data: rows });
      } else if (videosInfoId) {
        const [rows] = await getPlusmoviePool().query(
          "SELECT videos_id, title, tmdbid FROM videos WHERE videos_id = ?",
          [videosInfoId]
        );
        sendJson3(res, 200, { data: rows });
      } else if (tmdbid) {
        const [rows] = await getPlusmoviePool().query(
          "SELECT videos_id, title FROM videos WHERE tmdbid = ?",
          [tmdbid]
        );
        sendJson3(res, 200, { data: rows });
      } else if (videosId) {
        const [rows] = await getPlusmoviePool().query(
          "SELECT seasons_id, seasons_name, `order` FROM seasons WHERE videos_id = ?",
          [videosId]
        );
        sendJson3(res, 200, { data: rows });
      } else if (seasonsId) {
        const [rows] = await getPlusmoviePool().query(
          "SELECT episodes_id, episodes_name, file_url, `order` FROM episodes WHERE seasons_id = ?",
          [seasonsId]
        );
        sendJson3(res, 200, { data: rows });
      } else {
        sendJson3(res, 400, { error: "Faltan par\xE1metros (tmdbid, videos_id o seasons_id)" });
      }
      return;
    }
    if (method === "DELETE") {
      let episodesId = query.get("episodes_id");
      if (!episodesId) {
        const input = await readBody(req);
        if (input.episodes_id !== void 0) episodesId = String(input.episodes_id);
      }
      if (!episodesId) {
        sendJson3(res, 400, { error: "Falta el par\xE1metro episodes_id" });
        return;
      }
      await getPlusmoviePool().execute("DELETE FROM episodes WHERE episodes_id = ?", [episodesId]);
      sendJson3(res, 200, { message: "Eliminado correctamente" });
      return;
    }
    if (method === "POST" || method === "PUT") {
      const input = await readBody(req);
      const episodesId = input.episodes_id ?? null;
      const videosId = input.videos_id ?? null;
      const seasonsId = input.seasons_id ?? null;
      const title = input.title ?? null;
      const tmdbid = input.tmdbid ?? null;
      const currentDate = nowDatetime();
      if (episodesId === null && seasonsId === null && videosId !== null && (title !== null || tmdbid !== null)) {
        if (!title || !tmdbid) {
          sendJson3(res, 400, { error: "Faltan par\xE1metros (videos_id, title, tmdbid)" });
          return;
        }
        await getPlusmoviePool().execute("UPDATE videos SET title = ?, tmdbid = ? WHERE videos_id = ?", [
          toSqlParam(title),
          toSqlParam(tmdbid),
          toSqlParam(videosId)
        ]);
        sendJson3(res, 200, { message: "Actualizado correctamente" });
        return;
      }
      if (method === "PUT" || episodesId !== null) {
        if (!episodesId) {
          sendJson3(res, 400, { error: "Falta el par\xE1metro episodes_id para actualizar" });
          return;
        }
        await getPlusmoviePool().execute(
          "UPDATE episodes SET episodes_name = ?, file_url = ?, `order` = ?, last_ep_added = ? WHERE episodes_id = ?",
          [
            toSqlParam(input.episodes_name),
            toSqlParam(input.file_url),
            toSqlParam(input.order),
            currentDate,
            toSqlParam(episodesId)
          ]
        );
        sendJson3(res, 200, { message: "Actualizado correctamente", last_ep_added: currentDate });
      } else {
        const cleanSeasonsId = toSqlParam(seasonsId);
        const cleanVideosId = toSqlParam(videosId);
        if (!cleanSeasonsId || !cleanVideosId) {
          sendJson3(res, 400, { error: "Faltan par\xE1metros requeridos (seasons_id o videos_id) para el registro" });
          return;
        }
        const cleanFileUrl = trimNullableUrl(input.file_url);
        if (shouldCheckDbDuplicate(input) && cleanFileUrl) {
          const [existingRows] = await getPlusmoviePool().query(
            "SELECT episodes_id, file_url, episodes_name, file_source, source_type FROM episodes WHERE videos_id = ? AND seasons_id = ?",
            [cleanVideosId, cleanSeasonsId]
          );
          const duplicateRes = findCompositeDuplicateResponse(
            existingRows,
            input,
            "file_url",
            cleanFileUrl,
            [
              { column: "episodes_name", value: input.episodes_name },
              { column: "file_source", value: input.file_source ?? "embed" },
              { column: "source_type", value: input.source_type ?? "link" }
            ],
            "episodes_id"
          );
          if (duplicateRes) {
            sendJson3(res, 200, duplicateRes);
            return;
          }
        }
        const streamKey = generateStreamKey(12);
        const [result] = await getPlusmoviePool().execute(
          "INSERT INTO episodes (stream_key, videos_id, seasons_id, episodes_name, file_source, source_type, file_url, `order`, date_added, last_ep_added) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            streamKey,
            cleanVideosId,
            cleanSeasonsId,
            toSqlParam(input.episodes_name),
            toSqlParam(input.file_source ?? "embed"),
            toSqlParam(input.source_type ?? "link"),
            cleanFileUrl,
            toSqlParam(input.order),
            currentDate,
            currentDate
          ]
        );
        sendJson3(res, 200, {
          message: "Registrado correctamente",
          data: {
            episodes_id: String(result.insertId),
            stream_key: streamKey,
            date_added: currentDate
          }
        });
      }
      return;
    }
    sendJson3(res, 405, { error: "M\xE9todo no permitido" });
  } catch (err) {
    sendJson3(res, 500, { error: "Error en series_plusmovie: " + errorMessage(err) });
  }
}
async function handleLoginPlusmovie(req, res) {
  if (req.method !== "POST") {
    sendJson3(res, 405, { success: false, error: "M\xE9todo no permitido" });
    return;
  }
  const input = await readBody(req);
  const email = input.email ? String(input.email).trim() : "";
  const password = input.password ? String(input.password) : "";
  if (!email || !password) {
    sendJson3(res, 400, { success: false, error: "Faltan par\xE1metros (email, password)" });
    return;
  }
  try {
    const [rows] = await getPlusmoviePool().query(
      "SELECT username, role FROM `user` WHERE email = ? AND password = ? AND role = ? LIMIT 1",
      [email, md5(password), "admin"]
    );
    const user = rows[0];
    if (!user) {
      sendJson3(res, 401, { success: false, error: "Credenciales inv\xE1lidas o sin permisos" });
      return;
    }
    sendJson3(res, 200, {
      success: true,
      message: "Login correcto",
      data: {
        username: user.username,
        role: user.role
      }
    });
  } catch (err) {
    sendJson3(res, 500, { success: false, error: "Error al procesar el login: " + errorMessage(err) });
  }
}
async function handleUpdateVersion(req, res, staticDir) {
  if (req.method !== "POST") {
    sendJson3(res, 405, { success: false, error: "M\xE9todo no permitido" });
    return;
  }
  const input = await readBody(req);
  let version = null;
  if (input && typeof input === "object") {
    if (isValidStreamNexusVersion(input.version)) {
      version = input.version;
    } else if (typeof input.v === "number" && Number.isFinite(input.v)) {
      const d = Math.max(0, Math.min(9, Math.trunc(input.v)));
      version = `${d}.0`;
    }
  }
  if (!version || !isValidStreamNexusVersion(version)) {
    sendJson3(res, 400, {
      success: false,
      error: 'Payload inv\xE1lido. Se espera {"version":"X.X"} con X en [0-9]'
    });
    return;
  }
  try {
    import_node_fs4.default.mkdirSync(staticDir, { recursive: true });
    const targetFile = import_node_path4.default.join(staticDir, "v-streamnexus.json");
    const fallbackTemplate = import_node_path4.default.resolve(process.cwd(), "public", "v-streamnexus.json");
    let current = {};
    const existingSource = import_node_fs4.default.existsSync(targetFile) ? targetFile : import_node_fs4.default.existsSync(fallbackTemplate) ? fallbackTemplate : null;
    if (existingSource) {
      try {
        const parsed = JSON.parse(import_node_fs4.default.readFileSync(existingSource, "utf-8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          current = parsed;
        }
      } catch {
      }
    }
    current.version = version;
    import_node_fs4.default.writeFileSync(targetFile, JSON.stringify(current, null, 2) + "\n", "utf-8");
    sendJson3(res, 200, { success: true, version });
  } catch (err) {
    sendJson3(res, 500, {
      success: false,
      error: "No se pudo escribir v-streamnexus.json: " + errorMessage(err)
    });
  }
}
var CANONICAL_API_ROUTES = /* @__PURE__ */ new Set([
  "/login_dooplex",
  "/dashboard",
  "/movie_dooplex",
  "/series_dooplex",
  "/anime_dooplex",
  "/movie_docines",
  "/series_docines",
  "/movie_plusmovie",
  "/series_plusmovie",
  "/login_plusmovie",
  "/update_version",
  "/upload_app",
  "/torrent",
  "/uqload",
  "/uqload/upload",
  "/uqload/sub"
]);
function normalizeApiRoute(pathname) {
  if (!pathname.startsWith("/api/") && !pathname.endsWith(".php")) {
    return null;
  }
  let candidate = pathname;
  if (candidate.startsWith("/api/")) {
    candidate = candidate.slice(4);
  }
  if (candidate.endsWith(".php")) {
    candidate = candidate.slice(0, -4);
  }
  return CANONICAL_API_ROUTES.has(candidate) ? candidate : null;
}
async function handleApiRequest(req, res, options = {}) {
  if (!req.url) return false;
  const parsedUrl = new URL(req.url, "http://localhost");
  const pathname = options.pathnameOverride || parsedUrl.pathname;
  const staticDir = import_node_path4.default.resolve(options.staticDir || import_node_path4.default.join(process.cwd(), "dist"));
  const torrentsDir = resolveTorrentsDir(staticDir, options.torrentsDir);
  if (await handleTorrentFileRequest(req, res, torrentsDir, pathname)) {
    return true;
  }
  const routeKey = normalizeApiRoute(pathname);
  if (!routeKey) {
    return false;
  }
  if (req.method === "OPTIONS") {
    sendJson3(res, 200, { ok: true });
    return true;
  }
  switch (routeKey) {
    case "/login_dooplex":
      await handleLoginDooplex(req, res);
      return true;
    case "/dashboard":
      await handleDashboard(req, res);
      return true;
    case "/movie_dooplex":
      await handleMovieDooplex(req, res, parsedUrl.searchParams);
      return true;
    case "/series_dooplex":
      await handleSeriesDooplex(req, res, parsedUrl.searchParams);
      return true;
    case "/anime_dooplex":
      await handleAnimeDooplex(req, res, parsedUrl.searchParams);
      return true;
    case "/movie_docines":
      await handleMovieDocines(req, res, parsedUrl.searchParams);
      return true;
    case "/series_docines":
      await handleSeriesDocines(req, res, parsedUrl.searchParams);
      return true;
    case "/movie_plusmovie":
      await handleMoviePlusmovie(req, res, parsedUrl.searchParams);
      return true;
    case "/series_plusmovie":
      await handleSeriesPlusmovie(req, res, parsedUrl.searchParams);
      return true;
    case "/login_plusmovie":
      await handleLoginPlusmovie(req, res);
      return true;
    case "/update_version":
      await handleUpdateVersion(req, res, staticDir);
      return true;
    case "/upload_app":
      await handleUploadApkRequest(req, res, staticDir, parsedUrl.searchParams);
      return true;
    case "/torrent":
      await handleTorrentApiRequest(req, res, torrentsDir, parsedUrl.searchParams);
      return true;
    case "/uqload":
    case "/uqload/upload":
    case "/uqload/sub":
      return await handleUqloadRequest(req, res, routeKey, parsedUrl.searchParams);
    default:
      return false;
  }
}

// server/proxyHandler.ts
var PROXY_PATHS = /* @__PURE__ */ new Set(["/proxy.php", "/proxy", "/api/proxy"]);
function isProxyPath(pathname) {
  return PROXY_PATHS.has(pathname);
}
async function handleProxyRequest(req, res, pathnameOverride) {
  const parsedUrl = new URL(req.url || "/", "http://localhost");
  const pathname = pathnameOverride || parsedUrl.pathname;
  if (!isProxyPath(pathname)) {
    return false;
  }
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, HEAD");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return true;
  }
  const targetUrl = parsedUrl.searchParams.get("url");
  const referer = parsedUrl.searchParams.get("referer");
  const resolveRedirect = parsedUrl.searchParams.get("resolve_redirect") === "true";
  if (!targetUrl) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "No URL provided" }));
    return true;
  }
  try {
    if (resolveRedirect) {
      const r = await fetch(targetUrl, {
        method: "GET",
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          ...referer ? { Referer: referer } : targetUrl.includes("embed69.org") ? { Referer: "https://pelisplushd.bz/" } : {}
        }
      });
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ finalUrl: r.url || targetUrl }));
      return true;
    }
    const outgoingHeaders = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
      "Cache-Control": "no-cache",
      Pragma: "no-cache"
    };
    if (req.method === "POST") {
      outgoingHeaders["Accept"] = "*/*";
      outgoingHeaders["X-Requested-With"] = "XMLHttpRequest";
      if (req.headers["content-type"]) {
        outgoingHeaders["Content-Type"] = String(req.headers["content-type"]);
      }
    } else {
      outgoingHeaders["Accept"] = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
    }
    if (referer) {
      outgoingHeaders["Referer"] = referer;
    } else if (targetUrl.includes("embed69.org")) {
      outgoingHeaders["Referer"] = "https://pelisplushd.bz/";
    }
    const customHeadersRaw = req.headers["x-proxy-headers"];
    if (typeof customHeadersRaw === "string" && customHeadersRaw.trim()) {
      try {
        const parsedCustom = JSON.parse(customHeadersRaw);
        if (parsedCustom && typeof parsedCustom === "object") {
          for (const [k, v] of Object.entries(parsedCustom)) {
            outgoingHeaders[k] = String(v);
          }
        }
      } catch {
      }
    }
    const customCookiesRaw = req.headers["x-proxy-cookies"];
    if (typeof customCookiesRaw === "string" && customCookiesRaw.trim()) {
      outgoingHeaders["Cookie"] = customCookiesRaw;
    }
    let body;
    if (["POST", "PUT", "PATCH"].includes(req.method || "")) {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      }
      if (chunks.length > 0) {
        body = Buffer.concat(chunks);
      }
    }
    const response = await fetch(targetUrl, {
      method: req.method,
      headers: outgoingHeaders,
      body,
      redirect: "follow"
    });
    res.statusCode = response.status;
    res.setHeader("Content-Type", response.headers.get("content-type") || "text/plain; charset=utf-8");
    const arrayBuffer = await response.arrayBuffer();
    res.end(Buffer.from(arrayBuffer));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    const message = err instanceof Error ? err.message : "Proxy request failed";
    res.end(JSON.stringify({ error: message }));
  }
  return true;
}

// server/nodeApp.ts
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".apk": "application/vnd.android.package-archive",
  ".torrent": "application/x-bittorrent"
};
function normalizeBasePath(raw) {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "/") return "";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, "");
}
function stripBasePath(pathname, basePath) {
  if (!basePath) return pathname;
  if (pathname === basePath) return "/";
  if (pathname.startsWith(`${basePath}/`)) {
    return pathname.slice(basePath.length) || "/";
  }
  return pathname;
}
function sendStaticFile(req, res, filePath, stat, isAsset) {
  const ext = import_node_path5.default.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  res.statusCode = 200;
  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Length", stat.size);
  if (ext === ".apk") {
    res.setHeader("Content-Disposition", `attachment; filename="${import_node_path5.default.basename(filePath)}"`);
  }
  if (isAsset) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  } else if (ext === ".html" || ext === ".json") {
    res.setHeader("Cache-Control", "no-cache");
  }
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = import_node_fs5.default.createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Error al leer el archivo est\xE1tico" }));
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}
function createNodeAppHandler(options = {}) {
  loadEnvFiles([process.cwd()]);
  const distDir = import_node_path5.default.resolve(options.distDir || process.env.DIST_DIR || import_node_path5.default.join(process.cwd(), "dist"));
  const basePath = normalizeBasePath(
    options.basePath ?? process.env.APP_BASE_PATH ?? process.env.PASSENGER_BASE_URI
  );
  return async function requestHandler(req, res) {
    const parsedUrl = new URL(req.url || "/", "http://localhost");
    const pathname = stripBasePath(parsedUrl.pathname, basePath);
    if (pathname === "/health" || pathname === "/api/health") {
      const hasDist = import_node_fs5.default.existsSync(import_node_path5.default.join(distDir, "index.html"));
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ ok: true, status: "up", distAvailable: hasDist }));
      return;
    }
    if (await handleProxyRequest(req, res, pathname)) {
      return;
    }
    if (await handleApiRequest(req, res, { staticDir: distDir, torrentsDir: options.torrentsDir, pathnameOverride: pathname })) {
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Ruta no encontrada" }));
      return;
    }
    let decodedPath = "/";
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      res.statusCode = 400;
      res.end("Bad Request");
      return;
    }
    const relativePath = decodedPath.replace(/^\/+/, "");
    const candidatePath = import_node_path5.default.resolve(distDir, relativePath || "index.html");
    const distPrefix = distDir.endsWith(import_node_path5.default.sep) ? distDir : `${distDir}${import_node_path5.default.sep}`;
    if (candidatePath !== distDir && !candidatePath.startsWith(distPrefix)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    if (import_node_fs5.default.existsSync(candidatePath)) {
      const stat = import_node_fs5.default.statSync(candidatePath);
      if (stat.isFile()) {
        sendStaticFile(req, res, candidatePath, stat, decodedPath.startsWith("/assets/"));
        return;
      }
      if (stat.isDirectory()) {
        const nestedIndex = import_node_path5.default.join(candidatePath, "index.html");
        if (import_node_fs5.default.existsSync(nestedIndex)) {
          const nestedStat = import_node_fs5.default.statSync(nestedIndex);
          if (nestedStat.isFile()) {
            sendStaticFile(req, res, nestedIndex, nestedStat, false);
            return;
          }
        }
      }
    }
    const hasExtension = import_node_path5.default.posix.basename(decodedPath).includes(".");
    if (hasExtension || decodedPath.startsWith("/assets/")) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Archivo o endpoint no encontrado" }));
      return;
    }
    const indexPath = import_node_path5.default.join(distDir, "index.html");
    if (!import_node_fs5.default.existsSync(indexPath)) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(
        "<!doctype html><html><body><h1>Falta subir la carpeta dist/</h1><p>Compila localmente con <code>npm run build</code> y sube <code>dist/</code> junto a <code>server.cjs</code>.</p></body></html>"
      );
      return;
    }
    const indexStat = import_node_fs5.default.statSync(indexPath);
    sendStaticFile(req, res, indexPath, indexStat, false);
  };
}
function createNodeAppServer(options = {}) {
  const handler = createNodeAppHandler(options);
  return import_node_http2.default.createServer((req, res) => {
    void handler(req, res).catch((err) => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        const message = err instanceof Error ? err.message : "Internal server error";
        res.end(JSON.stringify({ error: message }));
      } else {
        res.destroy();
      }
    });
  });
}

// server/nodeServer.ts
var shouldStart = !process.env.VITEST && process.env.DISABLE_AUTO_LISTEN !== "1";
if (shouldStart) {
  const rootDir = typeof __dirname === "string" ? __dirname : process.cwd();
  loadEnvFiles([process.cwd(), rootDir]);
  const rawPort = process.env.PORT;
  const port = rawPort && /^\d+$/.test(rawPort) ? Number(rawPort) : rawPort || 3e3;
  const host = process.env.HOST?.trim();
  const distDir = import_node_path6.default.resolve(process.env.DIST_DIR || import_node_path6.default.join(rootDir, "dist"));
  const server = createNodeAppServer({ distDir });
  if (host && typeof port === "number") {
    server.listen(port, host, () => {
      console.log(`[dashboard_web] Servidor Node.js activo en http://${host}:${port} (dist: ${distDir})`);
    });
  } else {
    server.listen(port, () => {
      console.log(`[dashboard_web] Servidor Node.js activo en puerto ${port} (dist: ${distDir})`);
    });
  }
  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
