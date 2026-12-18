import { LanguagesIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale } from '@/hooks/use-locale';
import { LOCALE_LABELS } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import { localeSchema } from '@/shared/settings';

const LanguageToggle = () => {
  const { locale, locales, setLocale, t } = useLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="icon-sm" variant="outline" />}>
        <LanguagesIcon />
        <span className="sr-only">{t(m.language_toggle_label)}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top">
        <DropdownMenuRadioGroup
          onValueChange={(value) => {
            const parsed = localeSchema.safeParse(value);
            if (parsed.success) {
              void setLocale(parsed.data).catch((error) => {
                console.error('Failed to persist locale:', error);
              });
            }
          }}
          value={locale}
        >
          {locales.map((option) => (
            <DropdownMenuRadioItem closeOnClick key={option} value={option}>
              {LOCALE_LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default LanguageToggle;
