import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

import AccountMenu from './account-menu';

const signOutMock = vi.fn();

vi.mock('@/lib/convex', () => ({
  isConvexConfigured: true,
}));

vi.mock('convex/react', () => ({
  Authenticated: ({ children }: { children: ReactNode }) => children,
  useQuery: () => ({ id: 'user-1', username: 'alex' }),
}));

vi.mock('@convex-dev/auth/react', () => ({
  useAuthActions: () => ({
    signOut: signOutMock,
  }),
}));

describe('AccountMenu', () => {
  beforeEach(() => {
    signOutMock.mockReset();
    syncParaglideLocale('en');
    useAppStore.setState({
      count: 0,
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('catches sign-out failures and re-enables the account trigger', async () => {
    const user = userEvent.setup();
    const error = new Error('network down');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    signOutMock.mockRejectedValueOnce(error);

    render(<AccountMenu />);

    const trigger = screen.getByRole('button', { name: '@alex' });
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));

    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith('Failed to sign out:', error);
    expect(trigger).toBeEnabled();

    errorSpy.mockRestore();
  });
});
