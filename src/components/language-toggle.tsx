import { LanguagesIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LOCALE_LABELS, useLocale } from '@/hooks/use-locale';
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
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          onValueChange={(value) => {
            const parsed = localeSchema.safeParse(value);
            if (parsed.success) {
              setLocale(parsed.data);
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
