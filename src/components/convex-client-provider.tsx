import type { ReactNode } from 'react';

import { ConvexAuthProvider } from '@convex-dev/auth/react';
import { api } from '@convex/_generated/api';

import { convex } from '@/lib/convex';

interface ConvexClientProviderProps {
  children: ReactNode;
}

const ConvexClientProvider = ({ children }: ConvexClientProviderProps) => {
  if (!convex) {
    return <>{children}</>;
  }

  return (
    <ConvexAuthProvider
      api={{
        isAuthenticated: api.auth.isAuthenticated,
        refreshSession: api.auth.refreshSession,
        signOut: api.auth.signOut,
      }}
      client={convex}
    >
      {children}
    </ConvexAuthProvider>
  );
};

export default ConvexClientProvider;
