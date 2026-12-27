import type { Metadata, Viewport } from 'next';

import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/anek-devanagari/wdth.css';

import { AppShell } from '../components/layout/app-shell';
import { ToastProvider } from '../components/ui/toast';
import { AuthProvider } from '../lib/auth-context';
import { PRODUCT_NAME } from '../lib/brand';

import './globals.css';

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: 'Find official notices, circulars, deadlines and policies from your institution.',
};

export const viewport: Viewport = { themeColor: '#17493b' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <ToastProvider>
            <AppShell>{children}</AppShell>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
