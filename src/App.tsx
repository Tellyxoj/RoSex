import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, Upload } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import { RobloxClothingImport } from './components/RobloxClothingImport';
import { StudioViewport, StudioViewportHandle } from './components/StudioViewport';
import {
  CHEST_PRESETS,
  ChestPresetId,
  DEFAULT_STUDIO_CONFIG,
  SavedConfigPreset,
  StudioConfig,
} from './types/studio';

const PRESETS_STORAGE_KEY = 'proprig3d.savedPresets.v1';

function loadSavedPresets(): SavedConfigPreset[] {
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedConfigPreset =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.savedAt === 'number' &&
        Boolean(item.config) &&
        typeof item.config === 'object'
    );
  } catch {
    return [];
  }
}

export default function App() {
  const [config, setConfig] = useState<StudioConfig>(DEFAULT_STUDIO_CONFIG);
  const [savedPresets, setSavedPresets] = useState<SavedConfigPreset[]>(loadSavedPresets);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [loadedShirtImage, setLoadedShirtImage] = useState<HTMLImageElement | null>(null);
  const [snapshotSaved, setSnapshotSaved] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const viewportRef = useRef<StudioViewportHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  const PRESET_CONTROLLED_KEYS = new Set<keyof StudioConfig>([
    'shape',
    'scale',
    'sag',
    'offsetX',
    'offsetY',
    'offsetZ',
    'upperAngle',
    'twistLimit',
    'damping',
    'gravity',
    'jiggle',
  ]);

  const updateConfig = useCallback(
    <K extends keyof StudioConfig>(key: K, value: StudioConfig[K]) => {
      setConfig((prev) => ({
        ...prev,
        [key]: value,
        ...(PRESET_CONTROLLED_KEYS.has(key) ? { chestPreset: 'custom' as const } : {}),
      }));
    },
    []
  );

  const applyChestPreset = useCallback((presetId: Exclude<ChestPresetId, 'custom'>) => {
    const found = CHEST_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setConfig((prev) => ({
      ...prev,
      chestPreset: presetId,
      ...found.patch,
    }));
    viewportRef.current?.kickPhysics();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(savedPresets));
    } catch {
      // Ignore storage quota or private browsing write errors
    }
  }, [savedPresets]);

  const sanitizeConfigForSave = useCallback((cfg: StudioConfig): StudioConfig => {
    if (cfg.shirtPreset === 'custom' && cfg.customShirtUrl?.startsWith('blob:')) {
      return {
        ...cfg,
        shirtPreset: 'heart',
        customShirtUrl: null,
        customShirtName: null,
      };
    }
    return { ...cfg };
  }, []);

  const handleSavePreset = useCallback(
    (rawName: string) => {
      const trimmed = rawName.trim();
      const name = trimmed || `Setup ${savedPresets.length + 1}`;
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const thumbnail = viewportRef.current?.captureThumbnail() ?? undefined;
      const nextPreset: SavedConfigPreset = {
        id,
        name,
        savedAt: Date.now(),
        thumbnail,
        config: sanitizeConfigForSave(config),
      };
      setSavedPresets((prev) => [nextPreset, ...prev]);
      setActivePresetId(id);
    },
    [config, sanitizeConfigForSave, savedPresets.length]
  );

  const handleLoadPreset = useCallback(
    (presetId: string) => {
      const found = savedPresets.find((p) => p.id === presetId);
      if (!found) return;
      const merged: StudioConfig = {
        ...DEFAULT_STUDIO_CONFIG,
        ...found.config,
      };
      if (merged.shirtPreset === 'custom' && merged.customShirtUrl?.startsWith('blob:')) {
        if (!loadedShirtImage || merged.customShirtUrl !== activeObjectUrlRef.current) {
          merged.shirtPreset = 'heart';
          merged.customShirtUrl = null;
          merged.customShirtName = null;
        }
      }
      setConfig(merged);
      setActivePresetId(presetId);
      viewportRef.current?.kickPhysics();
    },
    [loadedShirtImage, savedPresets]
  );

  const handleOverwritePreset = useCallback(
    (presetId: string) => {
      const thumbnail = viewportRef.current?.captureThumbnail() ?? undefined;
      setSavedPresets((prev) =>
        prev.map((item) =>
          item.id === presetId
            ? {
                ...item,
                savedAt: Date.now(),
                thumbnail: thumbnail ?? item.thumbnail,
                config: sanitizeConfigForSave(config),
              }
            : item
        )
      );
      setActivePresetId(presetId);
    },
    [config, sanitizeConfigForSave]
  );

  const handleRandomizePose = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      motionMode: 'pose',
      poseSeed: prev.poseSeed + 1 + Math.floor(Math.random() * 97),
    }));
  }, []);

  const handleDeletePreset = useCallback((presetId: string) => {
    setSavedPresets((prev) => prev.filter((item) => item.id !== presetId));
    setActivePresetId((curr) => (curr === presetId ? null : curr));
  }, []);

  const handleLoadShirtFile = useCallback((file: File) => {
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a PNG, JPG, or WebP image file.');
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
      }
      activeObjectUrlRef.current = nextUrl;
      setLoadedShirtImage(img);
      setConfig((prev) => ({
        ...prev,
        propMode: 'shirtSync',
        shirtPreset: 'custom',
        customShirtUrl: nextUrl,
        customShirtName: file.name,
      }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      setUploadError('Could not decode that image file.');
    };
    img.src = nextUrl;
  }, []);

  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        viewportRef.current?.kickPhysics();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSnapshot = () => {
    const dataUrl = viewportRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `proprig-3d-${config.rigType}-${config.propMode}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setSnapshotSaved(true);
    window.setTimeout(() => setSnapshotSaved(false), 1800);
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_STUDIO_CONFIG);
    setLoadedShirtImage(null);
    setActivePresetId(null);
    setUploadError(null);
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    viewportRef.current?.resetPhysics();
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#e8edf3] text-slate-900">
      {/* Full-screen 3D WebGL Viewport */}
      <StudioViewport
        ref={viewportRef}
        config={config}
        loadedShirtImage={loadedShirtImage}
        onDropImageFile={handleLoadShirtFile}
      />

      {/* Compact Top Bar */}
      <header className="fixed top-2 left-1/2 -translate-x-1/2 z-20 w-[min(560px,94vw)] pointer-events-none">
        <div className="pointer-events-auto flex items-center justify-between gap-2 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-md shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              style={{ fontFamily: '"Outfit", "Plus Jakarta Sans", sans-serif' }}
              className="text-xs font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              PropRig 3D
            </span>
            <div className="hidden sm:flex items-center gap-1 text-[10px] text-slate-500 tabular-nums truncate">
              <span>
                {config.bodyType === 'woman'
                  ? 'Woman'
                  : config.bodyType === 'man'
                    ? 'Man'
                    : 'Blocky'}{' '}
                · {config.rigType.toUpperCase()}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {config.showChest
                  ? CHEST_PRESETS.find((p) => p.id === config.chestPreset)?.label ?? 'Custom'
                  : 'Chest Off'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-2.5 h-2.5" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={handleSnapshot}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {snapshotSaved ? (
                <Check className="w-2.5 h-2.5" />
              ) : (
                <Camera className="w-2.5 h-2.5" />
              )}
              <span>{snapshotSaved ? 'Saved' : 'Snap'}</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="pointer-events-auto mt-1 mx-auto max-w-sm px-2.5 py-1 bg-white border border-rose-200 rounded text-[10px] text-rose-700 text-center shadow-xs">
            {uploadError}
          </div>
        )}
        <div className="pointer-events-auto mt-1 mx-auto w-full max-w-md">
          <details className="rounded-md border border-slate-200 bg-white/95 shadow-xs">
            <summary className="cursor-pointer px-2.5 py-1 text-[10px] font-medium text-slate-700">Import Roblox clothing / outfit IDs</summary>
            <RobloxClothingImport onImport={handleLoadShirtFile} />
          </details>
        </div>
      </header>

      {/* Hidden File Input for Shirt PNG / 585x559 UV Templates */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLoadShirtFile(file);
          e.target.value = '';
        }}
      />

      {/* Collapsible Bottom Control Dock */}
      <ControlDock
        config={config}
        loadedShirtImage={loadedShirtImage}
        savedPresets={savedPresets}
        activePresetId={activePresetId}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onUpdate={updateConfig}
        onApplyChestPreset={applyChestPreset}
        onSavePreset={handleSavePreset}
        onLoadPreset={handleLoadPreset}
        onOverwritePreset={handleOverwritePreset}
        onDeletePreset={handleDeletePreset}
        onRandomizePose={handleRandomizePose}
        onUploadClick={() => fileInputRef.current?.click()}
        onKickPhysics={() => viewportRef.current?.kickPhysics()}
        onResetDefaults={handleResetDefaults}
      />
    </div>
  );
}
