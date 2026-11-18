import type { Metadata, Viewport } from 'next';
import './globals.css';
import { I18nProvider } from '@/lib/i18n';
import { PwaProvider } from '@/components/pwa/PwaProvider';
import { ConfirmationBadgeProvider } from '@/context/ConfirmationBadgeContext';
import { DesktopNavbar } from '@/components/layout/DesktopNavbar';
import { MobileTabBar } from '@/components/layout/MobileTabBar';

export const metadata: Metadata = {
  title: 'NagrikOne | Explainable & Verified Civic Issue Platform',
  description:
    'NagrikOne decides what civic issues to fix first, shows transparent reasoning, and proves resolutions on the ground.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#1E3A8A',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
        <PwaProvider>
          <I18nProvider>
            <ConfirmationBadgeProvider>
              {/* Desktop Top Navbar (>=768px) */}
              <DesktopNavbar />

              {/* Main View Area with Mobile Bottom Padding */}
              <main className="flex-1 pb-20 md:pb-0 flex flex-col">
                {children}
              </main>

              {/* Mobile Bottom Tab Bar (<768px) */}
              <MobileTabBar />
            </ConfirmationBadgeProvider>
          </I18nProvider>
        </PwaProvider>
      </body>
    </html>
  );
}
