import { api } from '@convex/_generated/api';
import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useQuery,
} from 'convex/react';
import { UserIcon } from 'lucide-react';
import { useState } from 'react';

import AccountSheet from '@/components/account-sheet';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/hooks/use-locale';
import { isConvexConfigured } from '@/lib/convex';
import { m } from '@/paraglide/messages';
import { useAppStore } from '@/stores/use-app-store';

type AccountMenuProps = {
  compact?: boolean;
};

type AccountTriggerButtonProps = {
  compact: boolean;
  label: string;
  onOpen: () => void;
};

const AccountTriggerButton = ({
  compact,
  label,
  onOpen,
}: AccountTriggerButtonProps) => {
  const { t } = useLocale();

  if (compact) {
    return (
      <Button
        onClick={onOpen}
        size="icon-sm"
        title={t(m.account_menu_trigger_label)}
        type="button"
        variant="outline"
      >
        <UserIcon />
        <span className="sr-only">
          {label} ({t(m.account_menu_trigger_label)})
        </span>
      </Button>
    );
  }

  return (
    <Button
      className="max-w-full justify-start"
      onClick={onOpen}
      size="sm"
      title={t(m.account_menu_trigger_label)}
      type="button"
      variant="outline"
    >
      <UserIcon className="shrink-0" data-icon="inline-start" />
      <span className="max-w-24 truncate">{label}</span>
      <span className="sr-only"> ({t(m.account_menu_trigger_label)})</span>
    </Button>
  );
};

const AuthenticatedAccountTrigger = ({
  compact,
  fallbackLabel,
  onOpen,
}: {
  compact: boolean;
  fallbackLabel: string;
  onOpen: () => void;
}) => {
  const user = useQuery(api.users.current);
  const label = user?.username ? `@${user.username}` : fallbackLabel;
  return (
    <AccountTriggerButton compact={compact} label={label} onOpen={onOpen} />
  );
};

const AccountMenu = ({ compact = false }: AccountMenuProps) => {
  const { t } = useLocale();
  const displayName = useAppStore((state) => state.settings.displayName);
  const [open, setOpen] = useState(false);

  const fallbackLabel =
    displayName.trim().length > 0 ? displayName : t(m.account_fallback_label);

  return (
    <>
      {isConvexConfigured ? (
        <>
          <Authenticated>
            <AuthenticatedAccountTrigger
              compact={compact}
              fallbackLabel={fallbackLabel}
              onOpen={() => setOpen(true)}
            />
          </Authenticated>
          <Unauthenticated>
            <AccountTriggerButton
              compact={compact}
              label={fallbackLabel}
              onOpen={() => setOpen(true)}
            />
          </Unauthenticated>
          <AuthLoading>
            <AccountTriggerButton
              compact={compact}
              label={fallbackLabel}
              onOpen={() => setOpen(true)}
            />
          </AuthLoading>
        </>
      ) : (
        <AccountTriggerButton
          compact={compact}
          label={fallbackLabel}
          onOpen={() => setOpen(true)}
        />
      )}
      <AccountSheet onOpenChange={setOpen} open={open} />
    </>
  );
};

export default AccountMenu;
