import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, CloudUpload } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { storage } from '../services/storage.ts';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [syncMeta, setSyncMeta] = useState(() => storage.getOfflineSyncStatus());

  useEffect(() => {
    return storage.subscribeOfflineSync(() => {
      setSyncMeta(storage.getOfflineSyncStatus());
    });
  }, []);

  if (isOnline && syncMeta.pendingCount === 0 && !syncMeta.syncing) {
    return null;
  }

  if (!isOnline) {
    return (
      <div className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg border border-amber-300/60 no-print font-khmer">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span>
          ក្រៅបណ្ដាញ (Offline) — រក្សាទុកក្នុងម៉ាស៊ីន
          {syncMeta.pendingCount > 0 ? ` · រង់ចាំ Sync ${syncMeta.pendingCount} ការកែប្រែ` : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-lg border border-emerald-400/50 no-print font-khmer">
      {syncMeta.syncing ? (
        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        <CloudUpload className="w-4 h-4 shrink-0" />
      )}
      <span>
        {syncMeta.syncing
          ? 'កំពុងបញ្ជូនទិន្នន័យ Offline ចូល Cloud...'
          : `មានទិន្នន័យ Offline ចំនួន ${syncMeta.pendingCount} កំពុងរង់ចាំ Sync`}
      </span>
      {!syncMeta.syncing && (
        <button
          type="button"
          onClick={() => storage.flushOfflineSyncQueue()}
          className="px-2.5 py-0.5 rounded-lg bg-white text-emerald-900 hover:bg-emerald-50 text-[11px] font-bold cursor-pointer"
        >
          Sync ឥឡូវ
        </button>
      )}
    </div>
  );
};

