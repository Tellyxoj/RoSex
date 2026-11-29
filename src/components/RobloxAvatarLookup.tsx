import { FormEvent, useMemo, useState } from 'react';

type AvatarAsset = { id?: number; name?: string; assetType?: { id?: number; name?: string } };
type AvatarResult = {
  user: { id: number; username: string; displayName: string };
  avatar: {
    assets?: AvatarAsset[];
    bodyColors?: Record<string, number>;
    scales?: Record<string, number>;
    playerAvatarType?: string;
  };
  thumbnail: string | null;
};

export function RobloxAvatarLookup() {
  const [username, setUsername] = useState('');
  const [result, setResult] = useState<AvatarResult | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedAssetId, setCopiedAssetId] = useState<number | null>(null);

  const assets = result?.avatar.assets ?? [];
  const groupedAssets = useMemo(() => {
    const groups = new Map<string, AvatarAsset[]>();
    for (const asset of assets) {
      const type = asset.assetType?.name || 'Other';
      groups.set(type, [...(groups.get(type) ?? []), asset]);
    }
    return [...groups.entries()];
  }, [assets]);

  async function lookup(event: FormEvent) {
    event.preventDefault();
    const value = username.trim();
    if (!value || busy) return;
    setBusy(true);
    setStatus('Looking up Roblox avatar…');
    setResult(null);
    setCopiedAssetId(null);
    try {
      const response = await fetch(`/api/roblox-avatar?username=${encodeURIComponent(value)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load this Roblox avatar.');
      setResult(data as AvatarResult);
      setStatus('');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Roblox avatar lookup failed.');
    } finally {
      setBusy(false);
    }
  }

  async function copyAssetId(id: number) {
    try {
      await navigator.clipboard.writeText(String(id));
      setCopiedAssetId(id);
      window.setTimeout(() => setCopiedAssetId((current) => current === id ? null : current), 1500);
    } catch {
      setStatus('Clipboard access is unavailable. You can select and copy the asset ID.');
    }
  }

  return (
    <details className="pointer-events-auto mt-1 rounded-md border border-slate-200 bg-white/95 shadow-xs">
      <summary className="cursor-pointer px-2.5 py-1 text-[10px] font-medium text-slate-700">
        Roblox avatar importer
      </summary>
      <div className="space-y-2 p-2">
        <form onSubmit={lookup} className="flex gap-1">
          <input
            aria-label="Roblox username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Roblox username"
            autoCapitalize="none"
            autoComplete="off"
            className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10px]"
          />
          <button type="submit" disabled={busy || !username.trim()} className="rounded bg-slate-800 px-2 py-1 text-[10px] text-white disabled:opacity-50">
            {busy ? 'Loading…' : 'Import'}
          </button>
        </form>
        {status && <p role="status" className="text-[10px] text-slate-600">{status}</p>}
        {result && (
          <section aria-label="Imported Roblox avatar" className="space-y-2">
            <div className="flex gap-2">
              {result.thumbnail && (
                <img
                  src={result.thumbnail}
                  alt={`${result.user.username}'s Roblox avatar thumbnail`}
                  className="h-20 w-20 shrink-0 rounded border border-slate-200 bg-slate-50 object-contain"
                />
              )}
              <div className="min-w-0 text-[10px] text-slate-700">
                <div className="font-semibold">{result.user.displayName} (@{result.user.username})</div>
                <div className="text-slate-500">User ID: {result.user.id}</div>
                <div className="mt-1 font-medium">{assets.length} equipped assets</div>
                <div className="text-slate-500">Rig: {result.avatar.playerAvatarType || 'Unknown'}</div>
                <button type="button" onClick={() => setResult(null)} className="mt-1 rounded border border-slate-200 px-2 py-0.5 text-[10px] hover:bg-slate-50">
                  Clear import
                </button>
              </div>
            </div>
            <div className="max-h-48 space-y-2 overflow-auto rounded border border-slate-100 p-2">
              {groupedAssets.length ? groupedAssets.map(([type, typeAssets]) => (
                <div key={type}>
                  <div className="mb-1 text-[10px] font-semibold text-slate-600">{type}</div>
                  <ul className="space-y-1">
                    {typeAssets.map((asset, index) => (
                      <li key={asset.id ?? `${type}-${index}`} className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="min-w-0 truncate">{asset.name || `Asset ${asset.id ?? 'unknown'}`}</span>
                        {typeof asset.id === 'number' && (
                          <button
                            type="button"
                            onClick={() => copyAssetId(asset.id!)}
                            className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-slate-600 hover:bg-slate-50"
                            aria-label={`Copy asset ID ${asset.id}`}
                          >
                            {copiedAssetId === asset.id ? 'Copied' : `ID ${asset.id}`}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )) : <p className="text-[10px] text-slate-500">No equipped assets were returned for this avatar.</p>}
            </div>
            <p className="text-[9px] text-slate-500">
              The account, thumbnail, and equipped asset IDs are imported here. This is not yet a 3D clothing/accessory fitting system—the current preview uses a custom rig.
            </p>
          </section>
        )}
      </div>
    </details>
  );
}
