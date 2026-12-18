import { Authenticated, AuthLoading, Unauthenticated } from 'convex/react';
import { ShieldCheckIcon } from 'lucide-react';

import AuthCard from '@/components/auth-card';
import PasswordSettingsCard from '@/components/password-settings-card';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/hooks/use-locale';
import { isConvexConfigured } from '@/lib/convex';
import { m } from '@/paraglide/messages';

const AccountSettingsSection = () => {
  const { t } = useLocale();

  if (!isConvexConfigured) {
    return (
      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheckIcon className="size-4 text-muted-foreground" />
            {t(m.account_offline_title)}
          </CardTitle>
          <CardDescription className="max-w-prose">
            {t(m.account_offline_description)}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <AuthLoading>
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-base">
              {t(m.account_section_title)}
            </CardTitle>
            <CardDescription>{t(m.convex_checking_session)}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner />
              <span>{t(m.convex_connecting)}</span>
            </div>
          </CardContent>
        </Card>
      </AuthLoading>
      <Unauthenticated>
        <AuthCard />
      </Unauthenticated>
      <Authenticated>
        <PasswordSettingsCard />
      </Authenticated>
    </>
  );
};

export default AccountSettingsSection;
