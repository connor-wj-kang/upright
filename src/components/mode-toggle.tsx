import { MoonIcon, SunIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale } from '@/hooks/use-locale';
import { getThemeLabel } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import { SUPPORTED_THEMES, themeSchema } from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';

const ModeToggle = () => {
  const { locale, t } = useLocale();
  const setTheme = useAppStore((state) => state.setTheme);
  const theme = useAppStore((state) => state.settings.theme);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="icon-sm" variant="outline" />}>
        <SunIcon className="scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
        <MoonIcon className="absolute scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
        <span className="sr-only">{t(m.theme_toggle_label)}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top">
        <DropdownMenuRadioGroup
          onValueChange={(value) => {
            const parsed = themeSchema.safeParse(value);
            if (parsed.success) {
              void setTheme(parsed.data).catch((error) => {
                console.error('Failed to persist theme:', error);
              });
            }
          }}
          value={theme}
        >
          {SUPPORTED_THEMES.map((option) => (
            <DropdownMenuRadioItem closeOnClick key={option} value={option}>
              {getThemeLabel(option, locale)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ModeToggle;
