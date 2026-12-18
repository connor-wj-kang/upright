import { useAuthActions } from '@convex-dev/auth/react';
import { api } from '@convex/_generated/api';
import { Authenticated, useQuery } from 'convex/react';
import { LogOutIcon, UserIcon } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale } from '@/hooks/use-locale';
import { isConvexConfigured } from '@/lib/convex';
import { m } from '@/paraglide/messages';

const SignedInAccountMenu = () => {
  const { t } = useLocale();
  const user = useQuery(api.users.current);
  const { signOut } = useAuthActions();
  const [signingOut, setSigningOut] = useState(false);

  const label = user?.username
    ? `@${user.username}`
    : t(m.account_fallback_label);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } catch (cause) {
      console.error('Failed to sign out:', cause);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button disabled={signingOut} size="sm" variant="outline">
            <UserIcon data-icon="inline-start" />
            <span className="max-w-28 truncate">{label}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="start" side="top">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {user?.username
              ? t(m.account_signed_in_as, { username: user.username })
              : t(m.account_signed_in)}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            variant="destructive"
          >
            <LogOutIcon />
            {signingOut ? t(m.account_signing_out) : t(m.account_sign_out)}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const AccountMenu = () => {
  if (!isConvexConfigured) {
    return null;
  }

  return (
    <Authenticated>
      <SignedInAccountMenu />
    </Authenticated>
  );
};

export default AccountMenu;
