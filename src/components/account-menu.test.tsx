import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type AppSettings, defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

import AccountMenu from './account-menu';

const signOutMock = vi.fn();

vi.mock('@/lib/convex', () => ({
  isConvexConfigured: true,
}));

vi.mock('convex/react', () => ({
  Authenticated: ({ children }: { children: ReactNode }) => children,
  AuthLoading: () => null,
  Unauthenticated: () => null,
  useQuery: () => ({ id: 'user-1', username: 'alex' }),
}));

vi.mock('@convex-dev/auth/react', () => ({
  useAuthActions: () => ({
    signOut: signOutMock,
  }),
}));

vi.mock('@/components/account-settings-section', () => ({
  default: () => <div>Account settings section</div>,
}));

describe('AccountMenu & AccountSheet', () => {
  const saveSettingsMock = vi.fn(
    async (next: AppSettings): Promise<AppSettings> => next,
  );

  beforeEach(() => {
    signOutMock.mockReset();
    saveSettingsMock.mockClear();
    syncParaglideLocale('en');
    useAppStore.setState({
      saveSettings: async (next) => {
        const persisted = await saveSettingsMock(next);
        useAppStore.setState({ settings: persisted, settingsLoaded: true });
        return persisted;
      },
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('opens the Account Sheet, validates and persists displayName, and renders cloud account section', async () => {
    const user = userEvent.setup();

    render(<AccountMenu />);

    const trigger = screen.getByRole('button', { name: /@alex/i });
    await user.click(trigger);

    expect(
      await screen.findByRole('heading', { name: 'Account & Preferences' }),
    ).toBeVisible();
    expect(screen.getByText('Account settings section')).toBeVisible();

    const displayNameInput = screen.getByLabelText('Display name');
    await user.clear(displayNameInput);
    await user.type(displayNameInput, '   ');
    await user.tab();

    expect(await screen.findByText('Display name is required')).toBeVisible();

    await user.clear(displayNameInput);
    await user.type(displayNameInput, 'Taylor');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledTimes(1);
    });
    expect(saveSettingsMock).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'Taylor' }),
    );
    expect(await screen.findByText('Settings saved.')).toBeVisible();
  });

  it('catches sign-out failures inside AccountSheet and re-enables sign out', async () => {
    const user = userEvent.setup();
    const error = new Error('network down');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    signOutMock.mockRejectedValueOnce(error);

    render(<AccountMenu />);

    await user.click(screen.getByRole('button', { name: /@alex/i }));
    const signOutButton = await screen.findByRole('button', {
      name: 'Sign out',
    });
    await user.click(signOutButton);

    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith('Failed to sign out:', error);
    expect(
      await screen.findByText(
        'Unable to sign out right now. Please try again.',
      ),
    ).toBeVisible();
    expect(signOutButton).toBeEnabled();

    errorSpy.mockRestore();
  });

  it('renders an icon-sm trigger without inline-start icon padding in compact mode and opens AccountSheet', async () => {
    const user = userEvent.setup();

    render(<AccountMenu compact />);

    const trigger = screen.getByRole('button', {
      name: /@alex \(Account & preferences\)/i,
    });
    expect(trigger).toHaveAttribute('data-slot', 'button');
    expect(trigger).toHaveClass('size-8');
    expect(trigger).not.toHaveClass('has-data-[icon=inline-start]:pl-2');
    expect(trigger.querySelector('svg')).not.toBeNull();
    expect(trigger.querySelector('[data-icon="inline-start"]')).toBeNull();

    await user.click(trigger);

    expect(
      await screen.findByRole('heading', { name: 'Account & Preferences' }),
    ).toBeVisible();
  });
});
