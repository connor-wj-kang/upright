import {
  createHashHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import ConvexClientProvider from '@/components/convex-client-provider';
import ThemeProvider from '@/components/theme-provider';
import { THEME_STORAGE_KEY } from '@/hooks/use-theme';

import './index.css';
import { routeTree } from './routeTree.gen';

const hashHistory = createHashHistory();

const router = createRouter({
  routeTree,
  history: hashHistory,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <ThemeProvider defaultTheme="system" storageKey={THEME_STORAGE_KEY}>
      <ConvexClientProvider>
        <RouterProvider router={router} />
      </ConvexClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
