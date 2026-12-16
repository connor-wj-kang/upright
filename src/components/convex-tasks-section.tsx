import { Authenticated, AuthLoading, Unauthenticated } from 'convex/react';
import { Loader2Icon, TerminalIcon } from 'lucide-react';

import AuthCard from '@/components/auth-card';
import TasksCard from '@/components/tasks-card';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { isConvexConfigured } from '@/lib/convex';

const ConvexTasksSection = () => {
  if (!isConvexConfigured) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Connect Convex</CardTitle>
          <CardDescription>
            Set <code className="font-mono text-xs">VITE_CONVEX_URL</code> by
            starting a local or cloud Convex deployment.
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
            <CardTitle className="text-xl">Tasks</CardTitle>
            <CardDescription>
              Checking your Convex Auth session…
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-center gap-2 rounded-3xl bg-muted/40 px-4 py-8 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" />
              <span>Connecting to Convex…</span>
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
