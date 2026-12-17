import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

import AuthCard from './auth-card';

const signInMock = vi.fn();
const signUpMock = vi.fn();

vi.mock('@convex-dev/auth/methods/username-password/react', () => ({
  useSignInWithUsernamePassword: () => ({
    pending: false,
    signIn: signInMock,
  }),
  useSignUpWithUsernamePassword: () => ({
    pending: false,
    signUp: signUpMock,
  }),
}));

describe('AuthCard', () => {
  beforeEach(() => {
    signInMock.mockReset();
    signUpMock.mockReset();
    syncParaglideLocale('en');
    useAppStore.setState({
      count: 0,
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('validates empty sign-in submission and preserves username when switching to sign-up', async () => {
    const user = userEvent.setup();
    render(<AuthCard />);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByText('Username is required.')).toBeVisible();
    expect(screen.getByText('Password is required.')).toBeVisible();
    expect(signInMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Username'), 'alex');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByLabelText('Username')).toHaveValue('alex');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(
      screen.getByRole('button', { name: 'Create account' }),
    ).toBeVisible();
  });

  it('routes server field errors and logs OTHER_ERROR once on submit rather than on re-render', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    signInMock.mockResolvedValueOnce({
      status: 'error',
      userError: { error: 'USER_NOT_FOUND' },
    });

    render(<AuthCard />);

    await user.type(screen.getByLabelText('Username'), 'ghost');
    await user.type(screen.getByLabelText('Password'), 'password1234');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByText('No account exists with that username.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Username')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByLabelText('Username')).toHaveAttribute(
      'aria-describedby',
      'auth-form-error',
    );
    expect(screen.getByLabelText('Password')).toHaveAttribute(
      'aria-invalid',
      'false',
    );
    expect(screen.getByLabelText('Password')).not.toHaveAttribute(
      'aria-describedby',
    );

    const networkCause = new Error('offline');
    signInMock.mockResolvedValueOnce({
      status: 'error',
      userError: { cause: networkCause, error: 'OTHER_ERROR' },
    });

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(
      await screen.findByText(
        'Unable to sign in right now. Make sure the Convex backend is running and try again.',
      ),
    ).toBeVisible();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith('Sign-in failed:', networkCause);

    act(() => {
      useAppStore.setState((state) => ({
        settings: { ...state.settings, locale: 'zh-CN' },
      }));
    });

    expect(
      screen.getByText('当前无法登录，请确认 Convex 后端正在运行后重试。'),
    ).toBeVisible();
    expect(errorSpy).toHaveBeenCalledTimes(1);

    errorSpy.mockRestore();
  });
});
