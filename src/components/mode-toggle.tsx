import { Moon, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { getThemeLabel } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import { type Theme, themeSchema } from '@/shared/settings';

const THEME_OPTIONS: readonly Theme[] = ['light', 'dark', 'system'];

const ModeToggle = () => {
  const { locale, t } = useLocale();
  const { setTheme, theme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="icon-sm" variant="outline" />}>
        <Sun className="size-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
        <Moon className="absolute size-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
        <span className="sr-only">{t(m.theme_toggle_label)}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          onValueChange={(value) => {
            const parsed = themeSchema.safeParse(value);
            if (parsed.success) {
              setTheme(parsed.data);
            }
          }}
          value={theme}
        >
          {THEME_OPTIONS.map((option) => (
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
