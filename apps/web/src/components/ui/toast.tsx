'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface Toast {
  id: number;
  message: string;
  failed: boolean;
}

type ShowToast = (message: string, options?: { failed?: boolean }) => void;

const ToastContext = createContext<ShowToast>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);

  const show = useCallback<ShowToast>((message, options) => {
    setToast({ id: Date.now(), message, failed: options?.failed ?? false });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.failed ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center lg:bottom-8"
      >
        {toast && (
          <p
            key={toast.id}
            className={`rounded px-4 py-3 text-white ${toast.failed ? 'bg-stamp' : 'bg-ink'}`}
          >
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
