import type { ReactNode } from 'react';

import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChangePasswordUserError } from '@/lib/auth-errors';
import type { ChangePasswordFormValues } from '@/shared/auth';

import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

import PasswordSettingsCard from './password-settings-card';

type ChangePasswordResponse =
  { success: false; userError: ChangePasswordUserError } | { success: true };

type MockUser = null | undefined | { id: string; username: null | string };

const mocks = vi.hoisted(() => {
  const api = {
    auth: {
      changePassword: 'auth:changePassword',
    },
    users: {
      current: 'users:current',
    },
  };

  const state: {
    isConvexConfigured: boolean;
    user: MockUser;
  } = {
    isConvexConfigured: true,
    user: { id: 'user-1', username: 'alex' },
  };

  const changePassword =
    vi.fn<
      (args: ChangePasswordFormValues) => Promise<ChangePasswordResponse>
    >();

  return {
    api,
    changePassword,
    state,
  };
});

vi.mock('@convex/_generated/api', () => ({
  api: mocks.api,
}));

vi.mock('@/lib/convex', () => ({
  get isConvexConfigured() {
    return mocks.state.isConvexConfigured;
  },
}));

vi.mock('convex/react', () => ({
  Authenticated: ({ children }: { children: ReactNode }) => children,
  useMutation: (ref: unknown) => {
    if (ref === mocks.api.auth.changePassword) {
      return mocks.changePassword;
    }
    throw new Error(`Unexpected mutation reference: ${String(ref)}`);
  },
  useQuery: (ref: unknown) => {
    if (ref === mocks.api.users.current) {
      return mocks.state.user;
    }
    throw new Error(`Unexpected query reference: ${String(ref)}`);
  },
}));

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
};

describe('PasswordSettingsCard', () => {
  beforeEach(() => {
    mocks.changePassword.mockReset();
    mocks.state.isConvexConfigured = true;
    mocks.state.user = { id: 'user-1', username: 'alex' };

    syncParaglideLocale('en');
    useAppStore.setState({
      count: 0,
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('renders nothing when Convex is unconfigured or user query has no user', () => {
    mocks.state.isConvexConfigured = false;
    const unconfiguredRender = render(<PasswordSettingsCard />);
    expect(unconfiguredRender.container).toBeEmptyDOMElement();
    unconfiguredRender.unmount();

    mocks.state.isConvexConfigured = true;
    mocks.state.user = null;
    const missingUserRender = render(<PasswordSettingsCard />);
    expect(missingUserRender.container).toBeEmptyDOMElement();
    missingUserRender.unmount();

    mocks.state.user = { id: 'user-1', username: null };
    render(<PasswordSettingsCard />);
    expect(screen.getByText('Update your Convex Auth password.')).toBeVisible();
  });

  it('validates required fields, minimum length, and surrounding whitespace before submitting', async () => {
    const user = userEvent.setup();
    render(<PasswordSettingsCard />);

    const currentPasswordInput = screen.getByLabelText('Current password');
    const newPasswordInput = screen.getByLabelText('New password');
    const submitButton = screen.getByRole('button', {
      name: 'Update password',
    });

    await user.click(submitButton);

    expect(screen.getByText('Current password is required.')).toBeVisible();
    expect(screen.getByText('New password is required.')).toBeVisible();
    expect(currentPasswordInput).toHaveAttribute('aria-invalid', 'true');
    expect(currentPasswordInput).toHaveAttribute(
      'aria-describedby',
      'current-password-error',
    );
    expect(newPasswordInput).toHaveAttribute('aria-invalid', 'true');
    expect(newPasswordInput).toHaveAttribute(
      'aria-describedby',
      'new-password-error',
    );
    expect(mocks.changePassword).not.toHaveBeenCalled();

    await user.type(currentPasswordInput, 'old-pass-123');
    await user.type(newPasswordInput, 'short');
    await user.click(submitButton);

    expect(
      screen.getByText(
        `New password must be at least ${String(DEFAULT_MIN_PASSWORD_LENGTH)} characters.`,
      ),
    ).toBeVisible();
    expect(mocks.changePassword).not.toHaveBeenCalled();

    await user.clear(newPasswordInput);
    await user.type(newPasswordInput, '  strong-pass-123  ');
    await user.click(submitButton);

    expect(
      screen.getByText("New password can't start or end with spaces."),
    ).toBeVisible();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it('submits form values, shows pending and success feedback, resets form, and clears status on edit', async () => {
    const user = userEvent.setup();
    const pendingSubmit = createDeferred<ChangePasswordResponse>();
    mocks.changePassword.mockReturnValueOnce(pendingSubmit.promise);

    render(<PasswordSettingsCard />);

    expect(
      screen.getByText('Update the Convex Auth password for @alex.'),
    ).toBeVisible();

    const currentPasswordInput = screen.getByLabelText('Current password');
    const newPasswordInput = screen.getByLabelText('New password');
    const signOutCheckbox = screen.getByRole('checkbox', {
      name: 'Sign out of all other sessions',
    });

    await user.type(currentPasswordInput, 'current-secret-1');
    await user.type(newPasswordInput, 'new-strong-secret-2');
    await user.click(signOutCheckbox);
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(mocks.changePassword).toHaveBeenCalledTimes(1);
    expect(mocks.changePassword).toHaveBeenCalledWith({
      currentPassword: 'current-secret-1',
      newPassword: 'new-strong-secret-2',
      signOutOtherSessions: true,
    });
    expect(
      screen.getByRole('button', { name: /Updating password…/ }),
    ).toBeDisabled();
    expect(currentPasswordInput).toBeDisabled();
    expect(newPasswordInput).toBeDisabled();

    pendingSubmit.resolve({ success: true });

    expect(await screen.findByText('Password updated.')).toBeVisible();
    await waitFor(() => {
      expect(currentPasswordInput).toHaveValue('');
      expect(newPasswordInput).toHaveValue('');
      expect(signOutCheckbox).not.toBeChecked();
    });

    await user.click(signOutCheckbox);
    expect(screen.queryByText('Password updated.')).not.toBeInTheDocument();
  });

  it('maps current-password mismatch, new-password server errors, session/rate-limit errors, and unexpected rejections', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    mocks.changePassword
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'INVALID_CREDENTIALS' },
      })
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'PASSWORD_TOO_COMMON' },
      })
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'PASSWORD_TOO_LONG', maximumLength: 128 },
      })
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'PASSWORD_TOO_SHORT', minimumLength: 12 },
      })
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'PASSWORD_HAS_SURROUNDING_WHITESPACE' },
      })
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'NOT_LOGGED_IN' },
      })
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'RATE_LIMITED', retryAfterMs: 4200 },
      })
      .mockRejectedValueOnce(new Error('network down'));

    render(<PasswordSettingsCard />);

    const currentPasswordInput = screen.getByLabelText('Current password');
    const newPasswordInput = screen.getByLabelText('New password');
    const submitButton = screen.getByRole('button', {
      name: 'Update password',
    });

    await user.type(currentPasswordInput, 'wrong-password');
    await user.type(newPasswordInput, 'valid-new-pass-99');
    await user.click(submitButton);

    expect(
      await screen.findByText('Current password is incorrect.'),
    ).toBeVisible();
    expect(currentPasswordInput).toHaveAttribute('aria-invalid', 'true');
    expect(currentPasswordInput).toHaveAttribute(
      'aria-describedby',
      'password-form-error',
    );
    expect(newPasswordInput).toHaveAttribute('aria-invalid', 'false');
    expect(newPasswordInput).not.toHaveAttribute('aria-describedby');

    await user.click(submitButton);
    expect(
      await screen.findByText(
        'That password is too common. Choose a stronger password.',
      ),
    ).toBeVisible();
    expect(currentPasswordInput).toHaveAttribute('aria-invalid', 'false');
    expect(newPasswordInput).toHaveAttribute('aria-invalid', 'true');
    expect(newPasswordInput).toHaveAttribute(
      'aria-describedby',
      'password-form-error',
    );

    await user.click(submitButton);
    expect(
      await screen.findByText('New password must be at most 128 characters.'),
    ).toBeVisible();

    await user.click(submitButton);
    expect(
      await screen.findByText('New password must be at least 12 characters.'),
    ).toBeVisible();

    await user.click(submitButton);
    expect(
      await screen.findByText("New password can't start or end with spaces."),
    ).toBeVisible();

    await user.click(submitButton);
    expect(
      await screen.findByText(
        'Your session has ended. Sign in again to change your password.',
      ),
    ).toBeVisible();
    expect(currentPasswordInput).not.toHaveAttribute('aria-describedby');
    expect(newPasswordInput).not.toHaveAttribute('aria-describedby');

    await user.click(submitButton);
    expect(
      await screen.findByText('Too many attempts. Try again in 5 seconds.'),
    ).toBeVisible();

    await user.click(submitButton);
    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
    expect(errorSpy).toHaveBeenCalledTimes(1);

    await user.type(currentPasswordInput, 'x');
    expect(
      screen.queryByText('Something went wrong. Please try again.'),
    ).not.toBeInTheDocument();

    errorSpy.mockRestore();
  });

  it('localizes labels, validation, server errors, and success feedback in Simplified Chinese', async () => {
    const user = userEvent.setup();
    mocks.changePassword
      .mockResolvedValueOnce({
        success: false,
        userError: { error: 'INVALID_CREDENTIALS' },
      })
      .mockResolvedValueOnce({ success: true });

    syncParaglideLocale('zh-CN');
    useAppStore.setState((state) => ({
      settings: { ...state.settings, locale: 'zh-CN' },
    }));

    render(<PasswordSettingsCard />);

    expect(screen.getByText('账户密码')).toBeVisible();
    expect(
      screen.getByText('更新 @alex 的 Convex Auth 登录密码。'),
    ).toBeVisible();

    const submitButton = screen.getByRole('button', { name: '更新密码' });
    await user.click(submitButton);
    expect(screen.getByText('请输入当前密码。')).toBeVisible();
    expect(screen.getByText('请输入新密码。')).toBeVisible();

    const currentPasswordInput = screen.getByLabelText('当前密码');
    const newPasswordInput = screen.getByLabelText('新密码');

    await user.type(currentPasswordInput, 'old-pass-1');
    await user.type(newPasswordInput, 'new-strong-pass-2');
    await user.click(submitButton);

    expect(await screen.findByText('当前密码不正确。')).toBeVisible();

    act(() => {
      syncParaglideLocale('en');
      useAppStore.setState((state) => ({
        settings: { ...state.settings, locale: 'en' },
      }));
    });
    expect(screen.getByText('Current password is incorrect.')).toBeVisible();

    act(() => {
      syncParaglideLocale('zh-CN');
      useAppStore.setState((state) => ({
        settings: { ...state.settings, locale: 'zh-CN' },
      }));
    });

    await user.click(screen.getByRole('button', { name: '更新密码' }));
    expect(await screen.findByText('密码已更新。')).toBeVisible();
  });
});
