import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { Button } from '@/components/ui/button';
import { useLocale } from '@/hooks/use-locale';
import { m } from '@/paraglide/messages';
import { defaultSettings } from '@/shared/settings';
import {
  LOCALE_STORAGE_KEY,
  syncParaglideLocale,
  useAppStore,
} from '@/stores/use-app-store';

import LocaleProvider from './locale-provider';

const LocaleHarness = () => {
  const { locale, setLocale, t } = useLocale();
  return (
    <div>
      <span data-testid="current-locale">{locale}</span>
      <span data-testid="nav-label">{t(m.nav_reminders)}</span>
      <span data-testid="greeting">
        {t(m.account_signed_in_as, { username: 'Ada' })}
      </span>
      <Button onClick={() => void setLocale('zh-CN')} type="button">
        Switch to zh-CN
      </Button>
      <Button onClick={() => void setLocale('en')} type="button">
        Switch to en
      </Button>
    </div>
  );
};

describe('LocaleProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
    syncParaglideLocale('en');
    document.documentElement.lang = 'en';
    delete window.electronAPI;
    useAppStore.setState({
      settings: defaultSettings,
      settingsLoaded: false,
    });
  });

  it('updates rendered Paraglide messages, document lang, and localStorage reactively', async () => {
    const user = userEvent.setup();

    render(
      <LocaleProvider>
        <LocaleHarness />
      </LocaleProvider>,
    );

    expect(screen.getByTestId('current-locale')).toHaveTextContent('en');
    expect(screen.getByTestId('nav-label')).toHaveTextContent('Reminders');
    expect(screen.getByTestId('greeting')).toHaveTextContent(
      'Signed in as @Ada',
    );
    expect(document.documentElement.lang).toBe('en');

    await user.click(screen.getByRole('button', { name: 'Switch to zh-CN' }));

    expect(screen.getByTestId('current-locale')).toHaveTextContent('zh-CN');
    expect(screen.getByTestId('nav-label')).toHaveTextContent('提醒');
    expect(screen.getByTestId('greeting')).toHaveTextContent('当前登录：@Ada');
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('zh-CN');

    await user.click(screen.getByRole('button', { name: 'Switch to en' }));

    expect(screen.getByTestId('current-locale')).toHaveTextContent('en');
    expect(screen.getByTestId('nav-label')).toHaveTextContent('Reminders');
    expect(screen.getByTestId('greeting')).toHaveTextContent(
      'Signed in as @Ada',
    );
    expect(document.documentElement.lang).toBe('en');
  });
});
