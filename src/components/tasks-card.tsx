import type { Id } from '@convex/_generated/dataModel';

import { useAuthActions } from '@convex-dev/auth/react';
import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import {
  AlertCircleIcon,
  CheckSquareIcon,
  Loader2Icon,
  LogOutIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type AppLocale, useLocale } from '@/hooks/use-locale';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages';

type TaskErrorState = {
  cause: unknown;
  operation: 'create' | 'delete' | 'update';
};

const getMutationErrorMessage = (
  error: TaskErrorState,
  locale: AppLocale,
): string => {
  if (
    error.cause instanceof ConvexError &&
    typeof error.cause.data === 'string'
  ) {
    return error.cause.data;
  }
  const options = { locale };
  switch (error.operation) {
    case 'create':
      return m.tasks_error_create(undefined, options);
    case 'delete':
      return m.tasks_error_delete(undefined, options);
    case 'update':
      return m.tasks_error_update(undefined, options);
  }
};

const TasksCard = () => {
  const { locale, t } = useLocale();
  const user = useQuery(api.users.current);
  const tasks = useQuery(api.tasks.list);
  const createTask = useMutation(api.tasks.create);
  const toggleTask = useMutation(api.tasks.toggle);
  const removeTask = useMutation(api.tasks.remove);
  const { signOut } = useAuthActions();

  const [draft, setDraft] = useState('');
  const [creating, setCreating] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [busyTaskIds, setBusyTaskIds] = useState<Set<string>>(() => new Set());
  const [taskError, setTaskError] = useState<null | TaskErrorState>(null);

  const error = taskError ? getMutationErrorMessage(taskError, locale) : null;
  const totalCount = tasks?.length ?? 0;
  const completedCount = tasks
    ? tasks.filter((task) => task.isCompleted).length
    : 0;
  const remainingCount = totalCount - completedCount;

  const setTaskBusy = (taskId: Id<'tasks'>, busy: boolean) => {
    setBusyTaskIds((previous) => {
      const next = new Set(previous);
      if (busy) {
        next.add(taskId);
      } else {
        next.delete(taskId);
      }
      return next;
    });
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }

    setTaskError(null);
    setCreating(true);
    try {
      await createTask({ text: trimmed });
      setDraft('');
    } catch (cause) {
      setTaskError({ cause, operation: 'create' });
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (taskId: Id<'tasks'>) => {
    setTaskError(null);
    setTaskBusy(taskId, true);
    try {
      await toggleTask({ id: taskId });
    } catch (cause) {
      setTaskError({ cause, operation: 'update' });
    } finally {
      setTaskBusy(taskId, false);
    }
  };

  const handleRemove = async (taskId: Id<'tasks'>) => {
    setTaskError(null);
    setTaskBusy(taskId, true);
    try {
      await removeTask({ id: taskId });
    } catch (cause) {
      setTaskError({ cause, operation: 'delete' });
    } finally {
      setTaskBusy(taskId, false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t(m.tasks_title)}</CardTitle>
        <CardDescription>
          {user?.username
            ? t(m.tasks_description_user, { username: user.username })
            : t(m.tasks_description_default)}
        </CardDescription>
        {tasks !== undefined ? (
          <CardAction>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t(m.tasks_counts, {
                remaining: remainingCount,
                total: totalCount,
              })}
            </span>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => void handleCreate(event)}
        >
          <Label className="sr-only" htmlFor="new-task">
            {t(m.tasks_new_label)}
          </Label>
          <Input
            aria-invalid={error !== null}
            disabled={creating}
            id="new-task"
            maxLength={200}
            name="task"
            onChange={(event) => {
              setTaskError(null);
              setDraft(event.target.value);
            }}
            placeholder={t(m.tasks_new_placeholder)}
            value={draft}
          />
          <Button disabled={creating || !draft.trim()} type="submit">
            {creating ? (
              <Loader2Icon className="animate-spin" data-icon="inline-start" />
            ) : (
              <PlusIcon data-icon="inline-start" />
            )}
            {t(m.tasks_add)}
          </Button>
        </form>

        {error ? (
          <div
            className="flex items-start gap-2 rounded-2xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
            role="alert"
          >
            <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {tasks === undefined ? (
          <div className="flex items-center justify-center gap-2 rounded-3xl bg-muted/40 px-4 py-8 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            <span>{t(m.tasks_loading)}</span>
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl bg-muted/40 px-6 py-8 text-center">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <CheckSquareIcon className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              {t(m.tasks_empty_title)}
            </p>
            <p className="max-w-xs text-xs text-muted-foreground">
              {t(m.tasks_empty_description)}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {tasks.map((task) => {
              const isBusy = busyTaskIds.has(task._id);
              const checkboxId = `task-${task._id}`;
              return (
                <li
                  className="flex items-center justify-between gap-3 rounded-3xl border border-border/60 bg-muted/35 px-4 py-3 transition-colors hover:bg-muted/60"
                  key={task._id}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Checkbox
                      checked={task.isCompleted}
                      disabled={isBusy}
                      id={checkboxId}
                      onCheckedChange={() => void handleToggle(task._id)}
                    />
                    <Label
                      className={cn(
                        'min-w-0 flex-1 cursor-pointer leading-snug font-normal wrap-break-word',
                        task.isCompleted &&
                          'text-muted-foreground line-through',
                      )}
                      htmlFor={checkboxId}
                    >
                      {task.text}
                    </Label>
                  </div>
                  <Button
                    aria-label={t(m.tasks_delete_aria, { text: task.text })}
                    className="text-muted-foreground hover:text-destructive"
                    disabled={isBusy}
                    onClick={() => void handleRemove(task._id)}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <CardFooter className="justify-between border-t border-border">
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalCount > 0
            ? t(m.tasks_completed_summary, {
                completed: completedCount,
                total: totalCount,
              })
            : t(m.tasks_subscription_active)}
        </span>
        <Button
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          size="sm"
          type="button"
          variant="outline"
        >
          {signingOut ? (
            <Loader2Icon className="animate-spin" data-icon="inline-start" />
          ) : (
            <LogOutIcon data-icon="inline-start" />
          )}
          {signingOut ? t(m.account_signing_out) : t(m.account_sign_out)}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default TasksCard;
