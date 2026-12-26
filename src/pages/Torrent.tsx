import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Edit2,
  FileDown,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { copyToClipboard } from '@/lib/clipboard';
import {
  formatTorrentSize,
  matchesTorrentQuery,
  resolveTorrentCopyUrl,
  TorrentItem,
} from '@/lib/torrentUtils';
import { useSnackbarStore } from '@/store/snackbarStore';

export default function Torrent() {
  const { showSnackbar } = useSnackbarStore();

  const [items, setItems] = useState<TorrentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Search, copy, inline edit, delete states
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitleValue, setEditTitleValue] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadTorrents = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/torrent?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error((data && (data.error as string)) || `Error ${res.status} al cargar torrents`);
      }
      setItems(Array.isArray(data.items) ? (data.items as TorrentItem[]) : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'No se pudo cargar la lista de torrents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTorrents();
  }, []);

  const applySelectedFiles = (fileList: FileList | File[] | null) => {
    setUploadError(null);
    setUploadSuccess(null);

    if (!fileList || fileList.length === 0) {
      setSelectedFiles([]);
      return;
    }

    const files = Array.from(fileList);
    const invalid = files.filter((file) => !file.name.toLowerCase().endsWith('.torrent'));
    if (invalid.length > 0) {
      setSelectedFiles([]);
      setUploadError('Solo se permiten archivos con extensión .torrent');
      return;
    }

    setSelectedFiles(files);
  };

  const handleUpload = async () => {
    setUploadError(null);
    setUploadSuccess(null);

    if (selectedFiles.length === 0) {
      setUploadError('Selecciona al menos un archivo .torrent');
      return;
    }

    setUploading(true);
    const uploadedItems: TorrentItem[] = [];
    const errors: string[] = [];

    try {
      for (const file of selectedFiles) {
        const formData = new FormData();
        formData.append('file', file, file.name);
        if (selectedFiles.length === 1 && customTitle.trim()) {
          formData.append('title', customTitle.trim());
        }

        try {
          const res = await fetch('/api/torrent', {
            method: 'POST',
            body: formData,
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.success || !data.item) {
            errors.push(`${file.name}: ${(data && (data.error as string)) || `Error ${res.status}`}`);
            continue;
          }
          uploadedItems.push(data.item as TorrentItem);
        } catch {
          errors.push(`${file.name}: Error de red`);
        }
      }

      if (uploadedItems.length > 0) {
        setItems((prev) => {
          const existingIds = new Set(uploadedItems.map((it) => it.id));
          return [...uploadedItems.reverse(), ...prev.filter((it) => !existingIds.has(it.id))];
        });
        setSelectedFiles([]);
        setCustomTitle('');
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }

        const msg =
          uploadedItems.length === 1
            ? `Torrent "${uploadedItems[0].title}" subido correctamente`
            : `${uploadedItems.length} archivos .torrent subidos correctamente`;
        setUploadSuccess(msg);
        showSnackbar(msg, 'success');
      }

      if (errors.length > 0) {
        setUploadError(errors.join(' | '));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleCopyDownloadLink = async (item: TorrentItem) => {
    const link = resolveTorrentCopyUrl(item);
    const ok = await copyToClipboard(link);
    if (ok) {
      setCopiedId(item.id);
      showSnackbar('Enlace de descarga copiado al portapapeles', 'success');
      setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } else {
      showSnackbar('No se pudo copiar el enlace al portapapeles', 'error');
    }
  };

  const startEditingTitle = (item: TorrentItem) => {
    setEditingId(item.id);
    setEditTitleValue(item.title);
  };

  const cancelEditingTitle = () => {
    setEditingId(null);
    setEditTitleValue('');
  };

  const handleSaveTitle = async (item: TorrentItem) => {
    const trimmed = editTitleValue.trim();
    if (!trimmed) {
      showSnackbar('El título no puede estar vacío', 'error');
      return;
    }
    if (trimmed === item.title) {
      cancelEditingTitle();
      return;
    }

    setSavingId(item.id);
    try {
      const res = await fetch('/api/torrent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, title: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data.item) {
        showSnackbar((data && (data.error as string)) || 'No se pudo actualizar el título', 'error');
        return;
      }

      const updatedItem = data.item as TorrentItem;
      setItems((prev) => prev.map((it) => (it.id === item.id ? updatedItem : it)));
      cancelEditingTitle();
      showSnackbar('Título actualizado correctamente', 'success');
    } catch {
      showSnackbar('Error de red al actualizar el título', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteTorrent = async (item: TorrentItem) => {
    if (!window.confirm(`¿Eliminar "${item.title}" y borrar el archivo .torrent del servidor?`)) {
      return;
    }

    setDeletingId(item.id);
    try {
      const res = await fetch(`/api/torrent?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        showSnackbar((data && (data.error as string)) || 'No se pudo eliminar el torrent', 'error');
        return;
      }

      setItems((prev) => prev.filter((it) => it.id !== item.id));
      if (editingId === item.id) {
        cancelEditingTitle();
      }
      showSnackbar('Torrent eliminado correctamente', 'success');
    } catch {
      showSnackbar('Error de red al eliminar el torrent', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredItems = useMemo(
    () => items.filter((item) => matchesTorrentQuery(item, searchQuery)),
    [items, searchQuery]
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
            <FileDown className="h-6 w-6 text-blue-600" />
            Torrent
          </h2>
          <p className="text-sm text-gray-500">
            Sube archivos .torrent, administra sus títulos y copia el enlace de descarga directa.
          </p>
        </div>
        <button
          onClick={loadTorrents}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-colors shadow-sm"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Upload Section */}
      <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
          <Upload className="h-5 w-5 text-gray-700" />
          <h3 className="text-base font-semibold text-gray-800">Subir archivo .torrent</h3>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              setDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              applySelectedFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center w-full rounded-lg border-2 border-dashed p-6 text-sm transition-colors cursor-pointer outline-none focus:ring-2 focus:ring-blue-500 ${
              dragOver ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white hover:bg-gray-50'
            }`}
          >
            <div className="flex items-center gap-2 text-gray-700 font-medium">
              <Upload className="h-4 w-4" />
              <span>Arrastra y suelta uno o varios .torrent aquí, o haz clic para seleccionarlos</span>
            </div>
            <div className="mt-2 text-xs text-gray-500">
              {selectedFiles.length === 0
                ? 'Solo archivos .torrent'
                : selectedFiles.length === 1
                  ? `Seleccionado: ${selectedFiles[0].name} (${formatTorrentSize(selectedFiles[0].size)})`
                  : `${selectedFiles.length} archivos .torrent seleccionados`}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".torrent"
              multiple
              onChange={(e) => applySelectedFiles(e.target.files)}
              className="hidden"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Título personalizado (opcional)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                disabled={selectedFiles.length > 1}
                placeholder={
                  selectedFiles.length > 1
                    ? 'En subida múltiple se usa el título de cada .torrent'
                    : 'Si se deja vacío usa automáticamente el título del .torrent'
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-400"
              />
            </div>

            <button
              type="button"
              onClick={handleUpload}
              disabled={uploading || selectedFiles.length === 0}
              className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-colors shadow-sm"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? 'Subiendo...' : 'Subir .torrent'}
            </button>
          </div>

          {uploadError && (
            <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <div>{uploadError}</div>
            </div>
          )}

          {uploadSuccess && (
            <div className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg p-3">
              {uploadSuccess}
            </div>
          )}
        </div>
      </div>

      {/* Torrents List & Search Section */}
      <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FileDown className="h-5 w-5 text-gray-700" />
            <h3 className="text-base font-semibold text-gray-800">Lista de Torrents</h3>
            <span className="text-xs font-medium bg-gray-100 text-gray-700 px-2.5 py-0.5 rounded-full">
              {searchQuery.trim()
                ? `${filteredItems.length} de ${items.length}`
                : `${items.length}`}
            </span>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre o título parecido..."
              aria-label="Buscar torrent por nombre o título parecido"
              className="w-full pl-9 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                title="Limpiar búsqueda"
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-gray-200">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-gray-400">
              <Loader2 className="h-7 w-7 animate-spin text-blue-500 mb-2" />
              <span className="text-sm">Cargando archivos .torrent...</span>
            </div>
          ) : loadError ? (
            <div className="p-6">
              <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <div>{loadError}</div>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500 px-6">
              Aún no hay archivos .torrent subidos. Sube uno arriba para comenzar.
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500 px-6">
              No se encontraron torrents parecidos a &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredItems.map((item) => {
              const isEditing = editingId === item.id;
              const isSaving = savingId === item.id;
              const isDeleting = deletingId === item.id;
              const isCopied = copiedId === item.id;
              const downloadUrl = resolveTorrentCopyUrl(item);

              return (
                <div
                  key={item.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editTitleValue}
                          onChange={(e) => setEditTitleValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveTitle(item);
                            } else if (e.key === 'Escape') {
                              cancelEditingTitle();
                            }
                          }}
                          autoFocus
                          className="flex-1 px-3 py-1.5 border border-blue-400 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveTitle(item)}
                          disabled={isSaving}
                          title="Guardar título"
                          aria-label="Guardar título"
                          className="p-2 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditingTitle}
                          disabled={isSaving}
                          title="Cancelar edición"
                          aria-label="Cancelar edición"
                          className="p-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 disabled:opacity-50"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="text-sm font-semibold text-gray-900 break-words">
                          {item.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                          <span>Archivo: {item.originalFilename}</span>
                          <span>•</span>
                          <span>{formatTorrentSize(item.size)}</span>
                          <span>•</span>
                          <span className="font-mono text-gray-600 break-all">{downloadUrl}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyDownloadLink(item)}
                        title="Copiar enlace de descarga"
                        aria-label={`Copiar enlace de descarga de ${item.title}`}
                        className={`p-2 rounded-lg border transition-colors ${
                          isCopied
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-white border-gray-200 text-gray-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200'
                        }`}
                      >
                        {isCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      </button>

                      <a
                        href={downloadUrl}
                        download={item.storedFilename}
                        title="Descargar .torrent"
                        aria-label={`Descargar ${item.title}`}
                        className="p-2 rounded-lg border bg-white border-gray-200 text-gray-700 hover:bg-gray-100 transition-colors"
                      >
                        <Download className="h-4 w-4" />
                      </a>

                      <button
                        type="button"
                        onClick={() => startEditingTitle(item)}
                        title="Editar título"
                        aria-label={`Editar título de ${item.title}`}
                        className="p-2 rounded-lg border bg-white border-gray-200 text-gray-700 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 transition-colors"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteTorrent(item)}
                        disabled={isDeleting}
                        title="Eliminar torrent"
                        aria-label={`Eliminar ${item.title}`}
                        className="p-2 rounded-lg border bg-white border-gray-200 text-red-600 hover:bg-red-50 hover:border-red-200 disabled:opacity-50 transition-colors"
                      >
                        {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
