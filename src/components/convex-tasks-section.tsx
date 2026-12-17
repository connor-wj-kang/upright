import { ParaglideMessage } from '@inlang/paraglide-js-react';
import { Authenticated, AuthLoading, Unauthenticated } from 'convex/react';
import { TerminalIcon } from 'lucide-react';

import AuthCard from '@/components/auth-card';
import TasksCard from '@/components/tasks-card';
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

const ConvexTasksSection = () => {
  const { locale, t } = useLocale();

  if (!isConvexConfigured) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t(m.convex_connect_title)}</CardTitle>
          <CardDescription>
            <ParaglideMessage
              markup={{
                code: ({ children }) => (
                  <code className="font-mono text-xs">{children}</code>
                ),
              }}
              message={m.convex_connect_description}
              options={{ locale }}
            />
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2.5 rounded-3xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
            <TerminalIcon className="size-4 shrink-0" />
            <code className="font-mono text-xs text-foreground">
              npm run convex:dev
            </code>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <AuthLoading>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{t(m.tasks_title)}</CardTitle>
            <CardDescription>{t(m.convex_checking_session)}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-center gap-2 rounded-3xl bg-muted/40 px-4 py-8 text-sm text-muted-foreground">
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
        <TasksCard />
      </Authenticated>
    </>
  );
};

export default ConvexTasksSection;
