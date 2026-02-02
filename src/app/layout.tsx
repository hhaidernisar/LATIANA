import type { Metadata } from 'next';
import { Poppins } from 'next/font/google';
import './globals.css';

import { WorkspaceProvider } from '@/contexts/WorkspaceContext';
import { Toaster as RadixToaster } from '@/components/ui/toaster';
import { Toaster as SonnerToaster } from 'sonner';
import QueryProvider from '@/components/providers/QueryProvider';
import NextAuthProvider from '@/components/providers/NextAuthProvider';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-poppins',
});

export const metadata: Metadata = {
  title: 'EmailFlow - Cold Email Outreach Platform',
  description: 'Powerful email outreach platform for sales teams. Manage campaigns, warm up accounts, and track performance.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel='stylesheet' href='https://cdn-uicons.flaticon.com/2.1.0/uicons-regular-rounded/css/uicons-regular-rounded.css' />
      </head>
      <body className={`${poppins.className} bg-gray-50 antialiased`} suppressHydrationWarning>
        <QueryProvider>
          <NextAuthProvider>

            <WorkspaceProvider>
              {children}
              <RadixToaster />
              <SonnerToaster position="top-center" richColors />
            </WorkspaceProvider>

          </NextAuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
