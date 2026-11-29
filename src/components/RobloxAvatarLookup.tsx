import { FormEvent, useState } from 'react';

type AvatarAsset = { id?: number; name?: string; assetType?: { id?: number; name?: string } };
type AvatarResult = {
  user: { id: number; username: string; displayName: string };
  avatar: { assets?: AvatarAsset[]; bodyColors?: Record<string, number>; scales?: Record<string, number>; playerAvatarType?: string };
  thumbnail: string | null;
};

export function RobloxAvatarLookup() {
  const [username, setUsername] = useState('');
  const [result, setResult] = useState<AvatarResult | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function lookup(event: FormEvent) {
    event.preventDefault();
    const value = username.trim();
    if (!value) return;
    setBusy(true);
    setStatus('Looking up Roblox avatar…');
    setResult(null);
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

  const assets = result?.avatar.assets ?? [];
  return (
    <details className="pointer-events-auto mt-1 rounded-md border border-slate-200 bg-white/95 shadow-xs">
      <summary className="cursor-pointer px-2.5 py-1 text-[10px] font-medium text-slate-700">
        Import Roblox avatar by username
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
            {busy ? 'Loading…' : 'Find avatar'}
          </button>
        </form>
        {status && <p role="status" className="text-[10px] text-slate-600">{status}</p>}
        {result && (
          <div className="flex gap-2">
            {result.thumbnail && <img src={result.thumbnail} alt={`${result.user.username}'s Roblox avatar`} className="h-16 w-16 rounded border border-slate-200 object-contain" />}
            <div className="min-w-0 text-[10px] text-slate-700">
              <div className="font-semibold">{result.user.displayName} (@{result.user.username})</div>
              <div className="text-slate-500">User ID: {result.user.id}</div>
              <div className="mt-1 font-medium">{assets.length} equipped avatar assets found</div>
              <div className="max-h-24 overflow-auto">
                {assets.map((asset, index) => (
                  <div key={asset.id ?? index} className="truncate">{asset.assetType?.name || 'Asset'}: {asset.name || asset.id}</div>
                ))}
              </div>
            </div>
          </div>
        )}
        <p className="text-[9px] text-slate-500">This lookup confirms the account and equipped assets. Fitting Roblox clothing and accessories onto the current model is still being built.</p>
      </div>
    </details>
  );
}
