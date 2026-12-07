import { useState, useEffect, useRef, useCallback, DragEvent, ChangeEvent } from 'react';
import {
  Folder,
  FileVideo,
  Upload,
  Link as LinkIcon,
  Trash2,
  FolderPlus,
  RefreshCw,
  ArrowLeft,
  Edit2,
  Loader2,
  CheckCircle,
  AlertCircle,
  Copy,
  Check,
  CopyPlus,
  Subtitles,
  Search,
  HardDrive,
  Activity,
  X,
  ExternalLink,
  Square,
} from 'lucide-react';
import { copyToClipboard } from '@/lib/clipboard';
import {
  cloneUqloadFile,
  createUqloadFolder,
  deleteUqloadFile,
  deleteUqloadFolder,
  editUqloadFile,
  editUqloadFolder,
  formatUqloadBytes,
  formatUqloadDuration,
  getUqloadAccountInfo,
  getUqloadDeletedFiles,
  getUqloadDmcaFiles,
  getUqloadEmbedUrl,
  getUqloadEncodings,
  getUqloadFileInfo,
  getUqloadUrlUploads,
  listUqloadFiles,
  listUqloadFolder,
  runUqloadUrlUploadAction,
  uploadUqloadByUrl,
  uploadUqloadLocalFile,
  uploadUqloadSubtitle,
  UqloadAccountInfo,
  UqloadDeletedFile,
  UqloadDmcaFile,
  UqloadEncodingItem,
  UqloadFile,
  UqloadFolder,
  UqloadUrlUploadItem,
} from '@/services/uqload';

interface Breadcrumb {
  id: string;
  name: string;
}

interface LocalUploadQueueItem {
  id: string;
  file: File;
  customTitle: string;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  fileCode?: string;
  error?: string;
}

interface RemoteResultItem {
  url: string;
  status: 'ok' | 'error';
  fileCode?: string;
  msg?: string;
}

type ModalState =
  | { kind: 'none' }
  | {
      kind: 'editFolder';
      fldId: string;
      name: string;
      descr: string;
    }
  | {
      kind: 'editFile';
      fileCode: string;
      title: string;
      descr: string;
      fldId: string;
      tags: string;
      catId: string;
      filePublic: '0' | '1';
      fileAdult: '0' | '1';
      loadingInfo?: boolean;
    }
  | {
      kind: 'cloneFile';
      fileCode: string;
      title: string;
      fldId: string;
    }
  | {
      kind: 'uploadSub';
      fileCode: string;
      title: string;
      subLang: string;
      subFile: File | null;
    }
  | {
      kind: 'confirmDeleteFile';
      fileCode: string;
      title: string;
    }
  | {
      kind: 'confirmDeleteFolder';
      fldId: string;
      name: string;
    };

export default function Uqload() {
  const [activeTab, setActiveTab] = useState<'explorer' | 'upload-file' | 'upload-url' | 'activity'>('explorer');

  // Account & Global Notification
  const [accountInfo, setAccountInfo] = useState<UqloadAccountInfo | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Explorer State
  const [currentFolderId, setCurrentFolderId] = useState('0');
  const [breadcrumbs, setBreadcrumbs] = useState<Breadcrumb[]>([{ id: '0', name: 'Root' }]);
  const [folders, setFolders] = useState<UqloadFolder[]>([]);
  const [allRootFolders, setAllRootFolders] = useState<UqloadFolder[]>([]);
  const [files, setFiles] = useState<UqloadFile[]>([]);
  const [isLoadingExplorer, setIsLoadingExplorer] = useState(false);

  // Search / Pagination inside Explorer
  const [searchTitle, setSearchTitle] = useState('');
  const [publicFilter, setPublicFilter] = useState<'' | '1' | '0'>('');
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);

  // Create Folder State
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDescr, setNewFolderDescr] = useState('');

  // Browser File Upload State
  const [localQueue, setLocalQueue] = useState<LocalUploadQueueItem[]>([]);
  const [uploadTargetFolderId, setUploadTargetFolderId] = useState('0');
  const [uploadTitleOverride, setUploadTitleOverride] = useState('');
  const [uploadDescr, setUploadDescr] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [uploadCatId, setUploadCatId] = useState('');
  const [uploadPublic, setUploadPublic] = useState<'1' | '0'>('1');
  const [uploadAdult, setUploadAdult] = useState<'0' | '1'>('0');
  const [snapshotFile, setSnapshotFile] = useState<File | null>(null);
  const [isUploadingLocal, setIsUploadingLocal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Remote URL Upload State
  const [remoteUrlsInput, setRemoteUrlsInput] = useState('');
  const [remoteFolderId, setRemoteFolderId] = useState('0');
  const [remoteTags, setRemoteTags] = useState('');
  const [remoteCatId, setRemoteCatId] = useState('');
  const [remotePublic, setRemotePublic] = useState<'1' | '0'>('1');
  const [remoteAdult, setRemoteAdult] = useState<'0' | '1'>('0');
  const [isSubmittingRemote, setIsSubmittingRemote] = useState(false);
  const [remoteResults, setRemoteResults] = useState<RemoteResultItem[]>([]);
  const [remoteQueueList, setRemoteQueueList] = useState<UqloadUrlUploadItem[]>([]);
  const [remoteSlotsAvailable, setRemoteSlotsAvailable] = useState<number | null>(null);
  const [isLoadingRemoteQueue, setIsLoadingRemoteQueue] = useState(false);

  // Activity / Queues State
  const [encodings, setEncodings] = useState<UqloadEncodingItem[]>([]);
  const [deletedFiles, setDeletedFiles] = useState<UqloadDeletedFile[]>([]);
  const [dmcaFiles, setDmcaFiles] = useState<UqloadDmcaFile[]>([]);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);

  // Modal State
  const [modal, setModal] = useState<ModalState>({ kind: 'none' });
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);

  const showNotification = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  }, []);

  const handleCopy = async (text: string, key: string, toastMsg = 'Enlace copiado al portapapeles') => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      showNotification(toastMsg);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } else {
      showNotification('No se pudo copiar al portapapeles', 'error');
    }
  };

  const loadAccountInfo = async () => {
    try {
      const res = await getUqloadAccountInfo();
      if (res.status === 200 && res.result) {
        setAccountInfo(res.result);
        setAccountError(null);
      } else {
        setAccountError(res.msg || res.error || `Error ${res.status} al consultar cuenta`);
      }
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'No se pudo conectar con /api/uqload');
    }
  };

  const loadRootFolders = async () => {
    try {
      const res = await listUqloadFolder('0', 0);
      if (res.status === 200 && res.result?.folders) {
        setAllRootFolders(res.result.folders);
      }
    } catch {
      // Non-blocking folder picker refresh
    }
  };

  const loadExplorerFolder = useCallback(async (folderId: string) => {
    setIsLoadingExplorer(true);
    setIsSearchMode(false);
    try {
      const res = await listUqloadFolder(folderId, 1);
      if (res.status === 200 && res.result) {
        setFolders(res.result.folders || []);
        setFiles(res.result.files || []);
        if (folderId === '0' && res.result.folders) {
          setAllRootFolders(res.result.folders);
        }
      } else {
        setFolders([]);
        setFiles([]);
        showNotification(res.msg || res.error || 'Error al cargar carpeta', 'error');
      }
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Error al cargar explorador', 'error');
    } finally {
      setIsLoadingExplorer(false);
    }
  }, [showNotification]);

  const loadFilteredFiles = async (nextPage = 1) => {
    setIsLoadingExplorer(true);
    setIsSearchMode(true);
    setPage(nextPage);
    try {
      const res = await listUqloadFiles({
        fldId: currentFolderId !== '0' ? currentFolderId : undefined,
        title: searchTitle,
        publicOnly: publicFilter,
        perPage: 50,
        page: nextPage,
      });
      if (res.status === 200 && res.result) {
        setFiles(res.result.files || []);
        setTotalPages(Math.max(1, Number(res.result.pages || 1)));
        setTotalResults(Number(res.result.results_total || res.result.files?.length || 0));
      } else {
        setFiles([]);
        showNotification(res.msg || res.error || 'Error al buscar videos', 'error');
      }
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Error al buscar videos', 'error');
    } finally {
      setIsLoadingExplorer(false);
    }
  };

  const loadRemoteQueue = useCallback(async () => {
    setIsLoadingRemoteQueue(true);
    try {
      const res = await getUqloadUrlUploads();
      if (res.status === 200) {
        setRemoteQueueList(res.result || []);
        if (res.requests_available !== undefined) {
          setRemoteSlotsAvailable(res.requests_available);
        }
      }
    } catch {
      showNotification('Error al consultar cola remota', 'error');
    } finally {
      setIsLoadingRemoteQueue(false);
    }
  }, [showNotification]);

  const loadActivity = useCallback(async () => {
    setIsLoadingActivity(true);
    try {
      const [encRes, delRes, dmcaRes] = await Promise.all([
        getUqloadEncodings(),
        getUqloadDeletedFiles(48),
        getUqloadDmcaFiles(72),
      ]);
      setEncodings(encRes.status === 200 && Array.isArray(encRes.result) ? encRes.result : []);
      setDeletedFiles(delRes.status === 200 && Array.isArray(delRes.result) ? delRes.result : []);
      setDmcaFiles(dmcaRes.status === 200 && Array.isArray(dmcaRes.result) ? dmcaRes.result : []);
    } catch {
      showNotification('Error al cargar colas y actividad', 'error');
    } finally {
      setIsLoadingActivity(false);
    }
  }, [showNotification]);

  useEffect(() => {
    loadAccountInfo();
    loadRootFolders();
  }, []);

  useEffect(() => {
    if (activeTab === 'explorer') {
      loadExplorerFolder(currentFolderId);
      setUploadTargetFolderId(currentFolderId);
      setRemoteFolderId(currentFolderId);
    } else if (activeTab === 'upload-url') {
      loadRemoteQueue();
    } else if (activeTab === 'activity') {
      loadActivity();
    }
  }, [activeTab, currentFolderId, loadActivity, loadExplorerFolder, loadRemoteQueue]);

  const handleNavigateFolder = (folderId: string, folderName: string) => {
    setSearchTitle('');
    setPublicFilter('');
    setCurrentFolderId(folderId);
    setBreadcrumbs((prev) => [...prev, { id: folderId, name: folderName }]);
  };

  const handleBreadcrumbClick = (index: number) => {
    const target = breadcrumbs[index];
    setSearchTitle('');
    setPublicFilter('');
    setCurrentFolderId(target.id);
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      const res = await createUqloadFolder({
        name: newFolderName,
        parentId: currentFolderId,
        descr: newFolderDescr,
      });
      if (res.status === 200) {
        showNotification(`Carpeta "${newFolderName.trim()}" creada (ID: ${res.result?.fld_id ?? '-'})`);
        setNewFolderName('');
        setNewFolderDescr('');
        setIsCreatingFolder(false);
        loadExplorerFolder(currentFolderId);
      } else {
        showNotification(res.msg || res.error || 'No se pudo crear la carpeta', 'error');
      }
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Error al crear carpeta', 'error');
    }
  };

  const openEditFileModal = async (file: UqloadFile) => {
    setModal({
      kind: 'editFile',
      fileCode: file.file_code,
      title: file.title || '',
      descr: '',
      fldId: String(file.fld_id ?? currentFolderId),
      tags: '',
      catId: '',
      filePublic: String(file.public ?? '1') === '0' ? '0' : '1',
      fileAdult: '0',
      loadingInfo: true,
    });

    try {
      const infoRes = await getUqloadFileInfo(file.file_code);
      const info = infoRes.status === 200 && Array.isArray(infoRes.result) ? infoRes.result[0] : null;
      if (info) {
        setModal((prev) =>
          prev.kind === 'editFile' && prev.fileCode === file.file_code
            ? {
                ...prev,
                title: info.file_title || prev.title,
                descr: info.file_descr || '',
                fldId: String(info.file_fld_id ?? prev.fldId),
                tags: info.tags || '',
                catId: info.cat_id ? String(info.cat_id) : '',
                filePublic: String(info.file_public ?? '1') === '0' ? '0' : '1',
                fileAdult: String(info.file_adult ?? '0') === '1' ? '1' : '0',
                loadingInfo: false,
              }
            : prev
        );
      } else {
        setModal((prev) => (prev.kind === 'editFile' ? { ...prev, loadingInfo: false } : prev));
      }
    } catch {
      setModal((prev) => (prev.kind === 'editFile' ? { ...prev, loadingInfo: false } : prev));
    }
  };

  const handleModalSubmit = async () => {
    if (modal.kind === 'none') return;
    setIsSubmittingModal(true);
    try {
      if (modal.kind === 'editFolder') {
        if (!modal.name.trim()) return;
        const res = await editUqloadFolder({
          fldId: modal.fldId,
          name: modal.name,
          descr: modal.descr,
        });
        if (res.status === 200) {
          showNotification('Carpeta actualizada');
          setModal({ kind: 'none' });
          loadExplorerFolder(currentFolderId);
        } else {
          showNotification(res.msg || res.error || 'No se pudo actualizar la carpeta', 'error');
        }
      } else if (modal.kind === 'editFile') {
        const res = await editUqloadFile({
          fileCode: modal.fileCode,
          fileTitle: modal.title,
          fileDescr: modal.descr,
          fileFldId: modal.fldId,
          tags: modal.tags,
          catId: modal.catId,
          filePublic: modal.filePublic,
          fileAdult: modal.fileAdult,
        });
        if (res.status === 200) {
          showNotification('Video actualizado correctamente');
          setModal({ kind: 'none' });
          if (isSearchMode) loadFilteredFiles(page);
          else loadExplorerFolder(currentFolderId);
        } else {
          showNotification(res.msg || res.error || 'No se pudo editar el video', 'error');
        }
      } else if (modal.kind === 'cloneFile') {
        const res = await cloneUqloadFile({
          fileCode: modal.fileCode,
          fileTitle: modal.title,
          fldId: modal.fldId,
        });
        if (res.status === 200) {
          showNotification(`Video clonado (código: ${res.result?.filecode || '-'})`);
          setModal({ kind: 'none' });
          loadExplorerFolder(currentFolderId);
        } else {
          showNotification(res.msg || res.error || 'Error al clonar video', 'error');
        }
      } else if (modal.kind === 'uploadSub') {
        if (!modal.subFile || !modal.subLang.trim()) {
          showNotification('Selecciona archivo de subtítulo e idioma', 'error');
          return;
        }
        const res = await uploadUqloadSubtitle({
          fileCode: modal.fileCode,
          subLang: modal.subLang,
          subFile: modal.subFile,
        });
        if (res.status === 200) {
          showNotification('Subtítulo subido correctamente');
          setModal({ kind: 'none' });
        } else {
          showNotification(res.msg || res.error || 'Error al subir subtítulo', 'error');
        }
      } else if (modal.kind === 'confirmDeleteFile') {
        const res = await deleteUqloadFile(modal.fileCode);
        if (res.status === 200) {
          showNotification('Video eliminado');
          setModal({ kind: 'none' });
          if (isSearchMode) loadFilteredFiles(page);
          else loadExplorerFolder(currentFolderId);
          loadAccountInfo();
        } else {
          showNotification(res.msg || res.error || 'Error al eliminar video', 'error');
        }
      } else if (modal.kind === 'confirmDeleteFolder') {
        const res = await deleteUqloadFolder(modal.fldId);
        if (res.status === 200) {
          showNotification('Carpeta eliminada');
          setModal({ kind: 'none' });
          loadExplorerFolder(currentFolderId);
        } else {
          showNotification(res.msg || res.error || 'La carpeta debe estar vacía para eliminarla', 'error');
        }
      }
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Error al ejecutar acción', 'error');
    } finally {
      setIsSubmittingModal(false);
    }
  };

  // --- Local Browser File Queue Handlers ---

  const addFilesToLocalQueue = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming: LocalUploadQueueItem[] = Array.from(fileList).map((f) => ({
      id: `${f.name}-${f.size}-${f.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
      file: f,
      customTitle: f.name.replace(/\.[^.]+$/, ''),
      progress: 0,
      status: 'pending',
    }));
    setLocalQueue((prev) => [...prev, ...incoming]);
  };

  const handleDropFiles = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    addFilesToLocalQueue(e.dataTransfer.files);
  };

  const handleSnapshotChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    if (picked && picked.size > 300 * 1024) {
      showNotification('La portada snapshot no debe superar 300 KB según Uqload', 'error');
      e.target.value = '';
      return;
    }
    setSnapshotFile(picked);
  };

  const startLocalUploads = async () => {
    const pendingItems = localQueue.filter((item) => item.status === 'pending' || item.status === 'error');
    if (pendingItems.length === 0 || isUploadingLocal) return;

    setIsUploadingLocal(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    for (const item of pendingItems) {
      if (controller.signal.aborted) break;

      setLocalQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading', progress: 0, error: undefined } : q))
      );

      const effectiveTitle =
        pendingItems.length === 1 && uploadTitleOverride.trim()
          ? uploadTitleOverride.trim()
          : item.customTitle.trim() || item.file.name;

      try {
        const res = await uploadUqloadLocalFile({
          file: item.file,
          fileTitle: effectiveTitle,
          fileDescr: uploadDescr,
          snapshot: snapshotFile,
          fldId: uploadTargetFolderId,
          catId: uploadCatId,
          tags: uploadTags,
          filePublic: uploadPublic,
          fileAdult: uploadAdult,
          signal: controller.signal,
          onProgress: (pct) => {
            setLocalQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q)));
          },
        });

        const uploadedEntry = res.files?.[0];
        if (res.status === 200 && uploadedEntry?.filecode) {
          setLocalQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: 'done', progress: 100, fileCode: uploadedEntry.filecode }
                : q
            )
          );
        } else {
          setLocalQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: 'error', error: res.msg || res.error || uploadedEntry?.status || 'Error en subida' }
                : q
            )
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al subir archivo';
        setLocalQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'error', error: msg } : q))
        );
        if (controller.signal.aborted) break;
      }
    }

    abortControllerRef.current = null;
    setIsUploadingLocal(false);
    loadAccountInfo();
  };

  const cancelLocalUploads = () => {
    abortControllerRef.current?.abort();
  };

  // --- Remote URL Uploads ---

  const handleSubmitRemoteUrls = async () => {
    const urls = remoteUrlsInput
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));

    if (urls.length === 0) {
      showNotification('Introduce al menos una URL http(s) válida', 'error');
      return;
    }

    setIsSubmittingRemote(true);
    const out: RemoteResultItem[] = [];
    for (const url of urls) {
      try {
        const res = await uploadUqloadByUrl({
          url,
          fldId: remoteFolderId !== '0' ? remoteFolderId : undefined,
          catId: remoteCatId,
          filePublic: remotePublic,
          fileAdult: remoteAdult,
          tags: remoteTags,
        });
        if (res.status === 200 && res.result?.filecode) {
          out.push({ url, status: 'ok', fileCode: res.result.filecode });
        } else {
          out.push({ url, status: 'error', msg: res.msg || res.error || 'Falló upload/url' });
        }
      } catch (err) {
        out.push({ url, status: 'error', msg: err instanceof Error ? err.message : 'Error de red' });
      }
    }

    setRemoteResults((prev) => [...out, ...prev]);
    setRemoteUrlsInput('');
    setIsSubmittingRemote(false);
    loadRemoteQueue();
  };

  const handleRemoteQueueAction = async (action: {
    restartErrors?: boolean;
    deleteErrors?: boolean;
    deleteAll?: boolean;
    deleteCode?: string;
  }) => {
    try {
      const res = await runUqloadUrlUploadAction(action);
      if (res.status === 200) {
        showNotification('Acción ejecutada en la cola de URLs');
        loadRemoteQueue();
      } else {
        showNotification(res.msg || res.error || 'No se pudo ejecutar acción', 'error');
      }
    } catch {
      showNotification('Error al modificar la cola remota', 'error');
    }
  };

  const allFolderOptions = (() => {
    const map = new Map<string, string>();
    map.set('0', 'Root (Raíz)');
    allRootFolders.forEach((f) => map.set(String(f.fld_id), f.name));
    folders.forEach((f) => map.set(String(f.fld_id), f.name));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  })();

  const allExplorerEmbeds = files.map((f) => getUqloadEmbedUrl(f.file_code)).filter(Boolean).join('\n');
  const allUploadedEmbeds = localQueue
    .filter((q) => q.status === 'done' && q.fileCode)
    .map((q) => getUqloadEmbedUrl(q.fileCode!))
    .join('\n');

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 text-white ${
            notification.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle className="h-5 w-5" />
          ) : (
            <AlertCircle className="h-5 w-5" />
          )}
          <span className="text-sm font-medium">{notification.msg}</span>
        </div>
      )}

      {/* Header + Account Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FileVideo className="h-7 w-7 text-blue-600" />
            Uqload — Gestor y Subida de Videos
          </h1>
          <p className="text-gray-600 text-sm mt-1">
            Conectado a <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">https://uqload.vc/api</code> usando{' '}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">API_key_uqload</code> en el servidor.
          </p>
        </div>

        {accountInfo && (
          <div className="flex flex-wrap items-center gap-3 bg-white border border-gray-200 rounded-xl px-4 py-2.5 shadow-sm text-xs">
            <div className="flex items-center gap-1.5 text-gray-700 font-medium">
              <HardDrive className="h-4 w-4 text-blue-600" />
              <span>{accountInfo.login}</span>
              {String(accountInfo.premium) === '1' && (
                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded font-semibold">PRO</span>
              )}
            </div>
            <span className="text-gray-300">|</span>
            <span className="text-gray-600">
              Videos: <strong className="text-gray-900">{accountInfo.files_total}</strong>
            </span>
            <span className="text-gray-300">|</span>
            <span className="text-gray-600">
              Libre: <strong className="text-gray-900">{formatUqloadBytes(accountInfo.storage_left)}</strong>
            </span>
            <button
              type="button"
              onClick={loadAccountInfo}
              className="p-1 text-gray-500 hover:text-blue-600 rounded"
              title="Actualizar información de cuenta"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {accountError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 flex items-start gap-2.5 text-sm">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Error de conexión con Uqload API</p>
            <p className="text-red-700 mt-0.5">{accountError}</p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap border-b border-gray-200 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('explorer')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'explorer'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <Folder className="h-4 w-4" />
          Explorador y Carpetas
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('upload-file')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'upload-file'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <Upload className="h-4 w-4" />
          Subir Video (Navegador)
          {localQueue.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 text-xs bg-blue-100 text-blue-700 rounded-full">
              {localQueue.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('upload-url')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'upload-url'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <LinkIcon className="h-4 w-4" />
          Subida Remota (URL)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'activity'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <Activity className="h-4 w-4" />
          Codificando / Eliminados / DMCA
        </button>
      </div>

      {/* TAB 1: EXPLORER */}
      {activeTab === 'explorer' && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Breadcrumbs */}
              <div className="flex items-center gap-1.5 text-sm overflow-x-auto">
                {breadcrumbs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleBreadcrumbClick(breadcrumbs.length - 2)}
                    className="p-1.5 hover:bg-gray-100 rounded text-gray-600"
                    title="Subir un nivel"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                {breadcrumbs.map((b, i) => (
                  <div key={`${b.id}-${i}`} className="flex items-center">
                    {i > 0 && <span className="text-gray-400 mx-1">/</span>}
                    <button
                      type="button"
                      onClick={() => handleBreadcrumbClick(i)}
                      className={`px-2 py-1 rounded transition-colors ${
                        i === breadcrumbs.length - 1
                          ? 'font-semibold text-blue-600 bg-blue-50'
                          : 'text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      {b.name}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {files.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(allExplorerEmbeds, 'all-embeds', `${files.length} embeds copiados`)
                    }
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      copiedKey === 'all-embeds'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                    }`}
                  >
                    {copiedKey === 'all-embeds' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    Copiar Todos ({files.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsCreatingFolder((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-sm font-medium"
                >
                  <FolderPlus className="h-4 w-4" />
                  Nueva Carpeta
                </button>
                <button
                  type="button"
                  onClick={() => (isSearchMode ? loadFilteredFiles(page) : loadExplorerFolder(currentFolderId))}
                  disabled={isLoadingExplorer}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg border border-gray-200"
                  title="Recargar"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoadingExplorer ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Search & Filter Row */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadFilteredFiles(1);
              }}
              className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100"
            >
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchTitle}
                  onChange={(e) => setSearchTitle(e.target.value)}
                  placeholder="Buscar videos por título en file/list..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <select
                value={publicFilter}
                onChange={(e) => setPublicFilter(e.target.value as '' | '1' | '0')}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
              >
                <option value="">Todos (Público/Privado)</option>
                <option value="1">Solo Públicos</option>
                <option value="0">Solo Privados</option>
              </select>
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-gray-800 hover:bg-gray-900 text-white rounded-lg text-sm font-medium"
              >
                Filtrar
              </button>
              {isSearchMode && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTitle('');
                    setPublicFilter('');
                    loadExplorerFolder(currentFolderId);
                  }}
                  className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm"
                >
                  Ver Carpeta
                </button>
              )}
            </form>
          </div>

          {/* Create Folder Form */}
          {isCreatingFolder && (
            <div className="bg-blue-50/70 p-4 rounded-xl border border-blue-200 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-medium text-blue-900 mb-1">Nombre de la carpeta</label>
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Ej. Películas 2026"
                  className="w-full px-3 py-2 border border-blue-300 rounded-lg text-sm bg-white"
                  autoFocus
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium text-blue-900 mb-1">Descripción (opcional)</label>
                <input
                  type="text"
                  value={newFolderDescr}
                  onChange={(e) => setNewFolderDescr(e.target.value)}
                  placeholder="Descripción breve"
                  className="w-full px-3 py-2 border border-blue-300 rounded-lg text-sm bg-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCreateFolder}
                  disabled={!newFolderName.trim()}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  Crear Carpeta
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreatingFolder(false)}
                  className="px-3 py-2 text-gray-700 hover:bg-blue-100 rounded-lg text-sm"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Explorer Listing */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {isLoadingExplorer ? (
              <div className="p-12 text-center text-gray-500">
                <Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-600 mb-2" />
                Cargando carpetas y videos...
              </div>
            ) : folders.length === 0 && files.length === 0 ? (
              <div className="p-12 text-center text-gray-400">
                <Folder className="h-12 w-12 mx-auto opacity-30 mb-2" />
                No hay carpetas ni videos aquí.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {/* Folders */}
                {!isSearchMode &&
                  folders.map((folder) => (
                    <div
                      key={String(folder.fld_id)}
                      className="flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => handleNavigateFolder(String(folder.fld_id), folder.name)}
                        className="flex items-center gap-3 text-left flex-1 min-w-0"
                      >
                        <div className="p-2 bg-amber-100 text-amber-600 rounded-lg shrink-0">
                          <Folder className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-semibold text-gray-800 hover:text-blue-600 truncate">{folder.name}</h4>
                          <p className="text-xs text-gray-500">
                            ID: {folder.fld_id}
                            {folder.code ? ` • Código: ${folder.code}` : ''}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              kind: 'editFolder',
                              fldId: String(folder.fld_id),
                              name: folder.name,
                              descr: '',
                            })
                          }
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Editar carpeta"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              kind: 'confirmDeleteFolder',
                              fldId: String(folder.fld_id),
                              name: folder.name,
                            })
                          }
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          title="Eliminar carpeta (debe estar vacía)"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                {/* Files */}
                {files.map((file) => {
                  const embedUrl = getUqloadEmbedUrl(file.file_code);
                  return (
                    <div
                      key={file.file_code}
                      className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {file.thumbnail ? (
                          <img
                            src={file.thumbnail}
                            alt={file.title}
                            className="w-20 h-12 object-cover rounded border border-gray-200 bg-gray-100 shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-12 bg-blue-50 text-blue-600 rounded flex items-center justify-center shrink-0">
                            <FileVideo className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-medium text-gray-900 truncate max-w-md" title={file.title}>
                              {file.title || file.file_code}
                            </h4>
                            <span
                              className={`text-[11px] px-1.5 py-0.5 rounded font-medium ${
                                String(file.public) === '0'
                                  ? 'bg-gray-100 text-gray-600'
                                  : 'bg-green-100 text-green-700'
                              }`}
                            >
                              {String(file.public) === '0' ? 'Privado' : 'Público'}
                            </span>
                            {Number(file.canplay) === 0 && (
                              <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-medium">
                                Procesando
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
                            <span>Código: {file.file_code}</span>
                            <span>Duración: {formatUqloadDuration(file.length)}</span>
                            <span>Vistas: {file.views ?? 0}</span>
                            {file.uploaded && <span>Subido: {file.uploaded}</span>}
                          </div>
                          <div className="text-xs font-mono text-blue-600 truncate mt-1">{embedUrl}</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(embedUrl, `embed-${file.file_code}`)}
                          className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                            copiedKey === `embed-${file.file_code}`
                              ? 'bg-green-100 text-green-700'
                              : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                          }`}
                          title="Copiar enlace embed"
                        >
                          {copiedKey === `embed-${file.file_code}` ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Embed
                        </button>
                        <a
                          href={embedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
                          title="Abrir reproductor"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => openEditFileModal(file)}
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Editar título, carpeta o metadatos"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              kind: 'cloneFile',
                              fileCode: file.file_code,
                              title: file.title ? `${file.title} (Copia)` : '',
                              fldId: String(file.fld_id ?? currentFolderId),
                            })
                          }
                          className="p-2 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg"
                          title="Clonar video"
                        >
                          <CopyPlus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              kind: 'uploadSub',
                              fileCode: file.file_code,
                              title: file.title || file.file_code,
                              subLang: 'spa',
                              subFile: null,
                            })
                          }
                          className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                          title="Subir subtítulo (.srt, .vtt, .ass)"
                        >
                          <Subtitles className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              kind: 'confirmDeleteFile',
                              fileCode: file.file_code,
                              title: file.title || file.file_code,
                            })
                          }
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          title="Eliminar video"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {isSearchMode && totalPages > 1 && (
            <div className="flex items-center justify-between bg-white px-4 py-3 rounded-xl border border-gray-200 text-sm">
              <span className="text-gray-600">
                Página {page} de {totalPages} ({totalResults} videos en total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => loadFilteredFiles(page - 1)}
                  className="px-3 py-1 border rounded-lg disabled:opacity-50 hover:bg-gray-50"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => loadFilteredFiles(page + 1)}
                  className="px-3 py-1 border rounded-lg disabled:opacity-50 hover:bg-gray-50"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: UPLOAD VIDEO FROM BROWSER */}
      {activeTab === 'upload-file' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-gray-800 border-b pb-2">Subir Videos desde Navegador</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Carpeta destino (`fld_id`)</label>
              <select
                value={uploadTargetFolderId}
                onChange={(e) => setUploadTargetFolderId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
              >
                {allFolderOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name} {opt.id !== '0' ? `(ID: ${opt.id})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Título personalizado (cuando subes 1 video)
              </label>
              <input
                type="text"
                value={uploadTitleOverride}
                onChange={(e) => setUploadTitleOverride(e.target.value)}
                placeholder="Opcional — si subes varios, edita cada título en la cola"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Descripción (opcional)</label>
              <textarea
                rows={2}
                value={uploadDescr}
                onChange={(e) => setUploadDescr(e.target.value)}
                placeholder="Descripción del video"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tags (separadas por coma)</label>
                <input
                  type="text"
                  value={uploadTags}
                  onChange={(e) => setUploadTags(e.target.value)}
                  placeholder="hd, latino"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Categoría ID (cat_id)</label>
                <input
                  type="number"
                  value={uploadCatId}
                  onChange={(e) => setUploadCatId(e.target.value)}
                  placeholder="Opcional"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Visibilidad</label>
                <select
                  value={uploadPublic}
                  onChange={(e) => setUploadPublic(e.target.value as '1' | '0')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="1">Público (1)</option>
                  <option value="0">Privado (0)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Contenido +18</label>
                <select
                  value={uploadAdult}
                  onChange={(e) => setUploadAdult(e.target.value as '0' | '1')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="0">No (0)</option>
                  <option value="1">Sí (1)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Snapshot / Portada opcional (máx. 300 KB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleSnapshotChange}
                className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
              />
              {snapshotFile && (
                <p className="text-xs text-green-700 mt-1">
                  Portada: {snapshotFile.name} ({formatUqloadBytes(snapshotFile.size)})
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDropFiles}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                isDragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white hover:border-blue-400'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="video/*,.mkv,.mp4,.avi,.mov,.wmv,.flv,.webm"
                onChange={(e) => {
                  addFilesToLocalQueue(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <Upload className="h-10 w-10 text-blue-600 mx-auto mb-2" />
              <p className="font-semibold text-gray-800">Arrastra tus videos aquí o haz clic para seleccionarlos</p>
              <p className="text-xs text-gray-500 mt-1">
                Subida en streaming vía <code>/api/uqload/upload</code> hacia el servidor de Uqload obtenido con{' '}
                <code>upload/server</code>.
              </p>
            </div>

            {localQueue.length > 0 && (
              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <h3 className="font-bold text-gray-800">Cola de Subida ({localQueue.length})</h3>
                  <div className="flex flex-wrap gap-2">
                    {allUploadedEmbeds && (
                      <button
                        type="button"
                        onClick={() => handleCopy(allUploadedEmbeds, 'uploaded-all', 'Embeds subidos copiados')}
                        className="px-3 py-1.5 bg-green-50 text-green-700 hover:bg-green-100 rounded-lg text-xs font-medium flex items-center gap-1"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar Embeds Subidos
                      </button>
                    )}
                    {isUploadingLocal ? (
                      <button
                        type="button"
                        onClick={cancelLocalUploads}
                        className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-medium flex items-center gap-1"
                      >
                        <Square className="h-3.5 w-3.5" />
                        Cancelar
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={startLocalUploads}
                          className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Iniciar Subida
                        </button>
                        <button
                          type="button"
                          onClick={() => setLocalQueue([])}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs"
                        >
                          Limpiar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  {localQueue.map((item) => {
                    const embedUrl = item.fileCode ? getUqloadEmbedUrl(item.fileCode) : '';
                    return (
                      <div key={item.id} className="border border-gray-200 rounded-lg p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {item.status === 'pending' ? (
                              <input
                                type="text"
                                value={item.customTitle}
                                onChange={(e) =>
                                  setLocalQueue((prev) =>
                                    prev.map((q) => (q.id === item.id ? { ...q, customTitle: e.target.value } : q))
                                  )
                                }
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded font-medium"
                              />
                            ) : (
                              <p className="font-medium text-sm text-gray-900 truncate">{item.customTitle}</p>
                            )}
                            <p className="text-xs text-gray-500 mt-0.5">
                              {item.file.name} • {formatUqloadBytes(item.file.size)}
                            </p>
                          </div>
                          {item.status !== 'uploading' && (
                            <button
                              type="button"
                              onClick={() => setLocalQueue((prev) => prev.filter((q) => q.id !== item.id))}
                              className="p-1 text-gray-400 hover:text-red-600"
                              title="Quitar de la cola"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              item.status === 'error'
                                ? 'bg-red-500'
                                : item.status === 'done'
                                  ? 'bg-green-500'
                                  : 'bg-blue-600'
                            }`}
                            style={{ width: `${item.status === 'done' ? 100 : item.progress}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={
                              item.status === 'error'
                                ? 'text-red-600 font-medium'
                                : item.status === 'done'
                                  ? 'text-green-700 font-medium'
                                  : 'text-gray-600'
                            }
                          >
                            {item.status === 'pending' && 'En cola'}
                            {item.status === 'uploading' && `Subiendo ${item.progress}%...`}
                            {item.status === 'done' && `Subido correctamente (${item.fileCode})`}
                            {item.status === 'error' && `Error: ${item.error}`}
                          </span>
                          {embedUrl && (
                            <button
                              type="button"
                              onClick={() => handleCopy(embedUrl, `q-${item.id}`)}
                              className="text-blue-600 hover:underline font-mono flex items-center gap-1"
                            >
                              <Copy className="h-3 w-3" />
                              {embedUrl}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: UPLOAD BY URL & QUEUE */}
      {activeTab === 'upload-url' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-gray-800 border-b pb-2">Subida Remota por URL</h2>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">URLs de Video (una por línea)</label>
              <textarea
                rows={5}
                value={remoteUrlsInput}
                onChange={(e) => setRemoteUrlsInput(e.target.value)}
                placeholder="https://ejemplo.com/video.mp4"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Carpeta destino (`fld_id`)</label>
              <select
                value={remoteFolderId}
                onChange={(e) => setRemoteFolderId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
              >
                {allFolderOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name} {opt.id !== '0' ? `(ID: ${opt.id})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tags</label>
                <input
                  type="text"
                  value={remoteTags}
                  onChange={(e) => setRemoteTags(e.target.value)}
                  placeholder="hd, serie"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Categoría ID</label>
                <input
                  type="number"
                  value={remoteCatId}
                  onChange={(e) => setRemoteCatId(e.target.value)}
                  placeholder="Opcional"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Público</label>
                <select
                  value={remotePublic}
                  onChange={(e) => setRemotePublic(e.target.value as '1' | '0')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="1">Sí (1)</option>
                  <option value="0">No (0)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Adulto</label>
                <select
                  value={remoteAdult}
                  onChange={(e) => setRemoteAdult(e.target.value as '0' | '1')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="0">No (0)</option>
                  <option value="1">Sí (1)</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSubmitRemoteUrls}
              disabled={isSubmittingRemote || !remoteUrlsInput.trim()}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmittingRemote ? <Loader2 className="h-4 w-4 animate-spin" /> : <LinkIcon className="h-4 w-4" />}
              Enviar URLs a Uqload
            </button>

            {remoteResults.length > 0 && (
              <div className="pt-3 border-t border-gray-100 space-y-2 max-h-56 overflow-y-auto">
                {remoteResults.map((r, i) => (
                  <div key={i} className="text-xs p-2 rounded border border-gray-200 bg-gray-50 space-y-1">
                    <p className="truncate text-gray-600">{r.url}</p>
                    {r.status === 'ok' && r.fileCode ? (
                      <button
                        type="button"
                        onClick={() => handleCopy(getUqloadEmbedUrl(r.fileCode!), `rem-${i}`)}
                        className="text-blue-600 hover:underline font-mono flex items-center gap-1"
                      >
                        <Copy className="h-3 w-3" />
                        {getUqloadEmbedUrl(r.fileCode)}
                      </button>
                    ) : (
                      <p className="text-red-600">{r.msg}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div>
                <h2 className="text-lg font-bold text-gray-800">Cola de Subidas Remotas (`file/url_uploads`)</h2>
                {remoteSlotsAvailable !== null && (
                  <p className="text-xs text-gray-500">Requests disponibles: {remoteSlotsAvailable}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleRemoteQueueAction({ restartErrors: true })}
                  className="px-2.5 py-1.5 text-xs bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg font-medium"
                >
                  Reintentar Errores
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoteQueueAction({ deleteErrors: true })}
                  className="px-2.5 py-1.5 text-xs bg-red-50 text-red-700 hover:bg-red-100 rounded-lg font-medium"
                >
                  Borrar Errores
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoteQueueAction({ deleteAll: true })}
                  className="px-2.5 py-1.5 text-xs bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg font-medium"
                >
                  Vaciar Todo
                </button>
                <button
                  type="button"
                  onClick={loadRemoteQueue}
                  disabled={isLoadingRemoteQueue}
                  className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg border"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoadingRemoteQueue ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {remoteQueueList.length === 0 ? (
              <p className="text-center text-gray-400 py-10 text-sm">No hay subidas remotas activas en la cola.</p>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                {remoteQueueList.map((slot, idx) => (
                  <div key={`${slot.file_code || slot.remote_url}-${idx}`} className="p-3 border rounded-lg space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-gray-700 truncate flex-1">{slot.remote_url}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                          {slot.status} ({slot.progress}%)
                        </span>
                        {slot.file_code && (
                          <button
                            type="button"
                            onClick={() => handleRemoteQueueAction({ deleteCode: slot.file_code })}
                            className="p-1 text-gray-400 hover:text-red-600"
                            title="Eliminar de cola"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {slot.file_code && (
                      <button
                        type="button"
                        onClick={() => handleCopy(getUqloadEmbedUrl(slot.file_code!), `slot-${slot.file_code}`)}
                        className="text-xs text-blue-600 hover:underline font-mono"
                      >
                        {getUqloadEmbedUrl(slot.file_code)}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ACTIVITY (ENCODINGS / DELETED / DMCA) */}
      {activeTab === 'activity' && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={loadActivity}
              disabled={isLoadingActivity}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw className={`h-4 w-4 ${isLoadingActivity ? 'animate-spin' : ''}`} />
              Actualizar Registros
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Encodings */}
            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
              <h3 className="font-bold text-gray-800 border-b pb-2">Codificando ({encodings.length})</h3>
              {encodings.length === 0 ? (
                <p className="text-xs text-gray-400">No hay videos codificando.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                  {encodings.map((enc, idx) => (
                    <div key={`${enc.file_code}-${idx}`} className="p-2.5 border rounded-lg space-y-1">
                      <p className="font-medium text-gray-800 truncate">{enc.title || enc.file_code}</p>
                      <p className="text-gray-500">
                        {enc.status} • {enc.progress}% • Calidad: {enc.quality || '-'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Deleted */}
            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
              <h3 className="font-bold text-gray-800 border-b pb-2">Eliminados 48h ({deletedFiles.length})</h3>
              {deletedFiles.length === 0 ? (
                <p className="text-xs text-gray-400">Sin eliminaciones recientes.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                  {deletedFiles.map((d) => (
                    <div key={d.file_code} className="p-2.5 border rounded-lg space-y-0.5">
                      <p className="font-medium text-gray-800 truncate">{d.title || d.file_code}</p>
                      <p className="text-gray-500">
                        {d.file_code} • {d.deleted || ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* DMCA */}
            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
              <h3 className="font-bold text-gray-800 border-b pb-2">Avisos DMCA ({dmcaFiles.length})</h3>
              {dmcaFiles.length === 0 ? (
                <p className="text-xs text-gray-400">Sin avisos DMCA programados.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                  {dmcaFiles.map((item) => (
                    <div key={item.file_code} className="p-2.5 border border-red-200 bg-red-50 rounded-lg space-y-0.5">
                      <p className="font-mono font-semibold text-red-800">{item.file_code}</p>
                      <p className="text-red-700">Borrado programado: {item.del_time || '-'}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {modal.kind !== 'none' && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            {modal.kind === 'editFolder' && (
              <>
                <h3 className="text-lg font-bold text-gray-800">Editar Carpeta</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Nombre</label>
                    <input
                      type="text"
                      value={modal.name}
                      onChange={(e) => setModal({ ...modal, name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Descripción (opcional)</label>
                    <input
                      type="text"
                      value={modal.descr}
                      onChange={(e) => setModal({ ...modal, descr: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              </>
            )}

            {modal.kind === 'editFile' && (
              <>
                <h3 className="text-lg font-bold text-gray-800 flex items-center justify-between">
                  <span>Editar Video</span>
                  {modal.loadingInfo && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Título</label>
                    <input
                      type="text"
                      value={modal.title}
                      onChange={(e) => setModal({ ...modal, title: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Descripción</label>
                    <textarea
                      rows={2}
                      value={modal.descr}
                      onChange={(e) => setModal({ ...modal, descr: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Carpeta (`file_fld_id`)</label>
                    <select
                      value={modal.fldId}
                      onChange={(e) => setModal({ ...modal, fldId: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    >
                      {allFolderOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name} {opt.id !== '0' ? `(ID: ${opt.id})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Tags</label>
                      <input
                        type="text"
                        value={modal.tags}
                        onChange={(e) => setModal({ ...modal, tags: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Categoría ID</label>
                      <input
                        type="number"
                        value={modal.catId}
                        onChange={(e) => setModal({ ...modal, catId: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Público</label>
                      <select
                        value={modal.filePublic}
                        onChange={(e) => setModal({ ...modal, filePublic: e.target.value as '0' | '1' })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        <option value="1">Sí (1)</option>
                        <option value="0">No (0)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Adulto</label>
                      <select
                        value={modal.fileAdult}
                        onChange={(e) => setModal({ ...modal, fileAdult: e.target.value as '0' | '1' })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        <option value="0">No (0)</option>
                        <option value="1">Sí (1)</option>
                      </select>
                    </div>
                  </div>
                </div>
              </>
            )}

            {modal.kind === 'cloneFile' && (
              <>
                <h3 className="text-lg font-bold text-gray-800">Clonar Video</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Nuevo título (opcional)</label>
                    <input
                      type="text"
                      value={modal.title}
                      onChange={(e) => setModal({ ...modal, title: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Carpeta destino (`fld_id`)</label>
                    <select
                      value={modal.fldId}
                      onChange={(e) => setModal({ ...modal, fldId: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    >
                      {allFolderOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            {modal.kind === 'uploadSub' && (
              <>
                <h3 className="text-lg font-bold text-gray-800">Subir Subtítulo</h3>
                <p className="text-xs text-gray-500 truncate">Video: {modal.title}</p>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Código idioma (`sub_lang`)</label>
                    <input
                      type="text"
                      value={modal.subLang}
                      onChange={(e) => setModal({ ...modal, subLang: e.target.value })}
                      placeholder="spa, eng, lat"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Archivo (.srt, .vtt, .ass, .ssa)</label>
                    <input
                      type="file"
                      accept=".srt,.vtt,.ass,.ssa"
                      onChange={(e) =>
                        setModal({ ...modal, subFile: e.target.files?.[0] || null })
                      }
                      className="block w-full text-xs text-gray-600"
                    />
                  </div>
                </div>
              </>
            )}

            {modal.kind === 'confirmDeleteFile' && (
              <>
                <h3 className="text-lg font-bold text-gray-800">Eliminar Video</h3>
                <p className="text-sm text-gray-600">
                  ¿Seguro que quieres eliminar <strong>{modal.title}</strong> ({modal.fileCode})?
                </p>
              </>
            )}

            {modal.kind === 'confirmDeleteFolder' && (
              <>
                <h3 className="text-lg font-bold text-gray-800">Eliminar Carpeta</h3>
                <p className="text-sm text-gray-600">
                  ¿Eliminar la carpeta <strong>{modal.name}</strong>? Uqload requiere que esté vacía sin archivos ni subcarpetas.
                </p>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModal({ kind: 'none' })}
                className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSubmittingModal}
                onClick={handleModalSubmit}
                className={`px-4 py-2 text-sm text-white rounded-lg font-medium flex items-center gap-1.5 ${
                  modal.kind === 'confirmDeleteFile' || modal.kind === 'confirmDeleteFolder'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isSubmittingModal && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
