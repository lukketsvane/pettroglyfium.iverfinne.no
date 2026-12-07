import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="safe-top-inset fixed left-3 z-40 border border-white/25 bg-black/85 px-3 py-1.5 text-xs font-medium tracking-wide text-white/85 backdrop-blur-sm"
    >
      Offline · Cached stage ready
    </div>
  );
};
