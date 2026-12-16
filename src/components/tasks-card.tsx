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
import { cn } from '@/lib/utils';

const getMutationErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof ConvexError && typeof error.data === 'string') {
    return error.data;
  }
  return fallback;
};

const TasksCard = () => {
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
  const [error, setError] = useState<null | string>(null);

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

    setError(null);
    setCreating(true);
    try {
      await createTask({ text: trimmed });
      setDraft('');
    } catch (cause) {
      setError(
        getMutationErrorMessage(cause, 'Could not add task. Try again.'),
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (taskId: Id<'tasks'>) => {
    setError(null);
    setTaskBusy(taskId, true);
    try {
      await toggleTask({ id: taskId });
    } catch (cause) {
      setError(
        getMutationErrorMessage(cause, 'Could not update task. Try again.'),
      );
    } finally {
      setTaskBusy(taskId, false);
    }
  };

  const handleRemove = async (taskId: Id<'tasks'>) => {
    setError(null);
    setTaskBusy(taskId, true);
    try {
      await removeTask({ id: taskId });
    } catch (cause) {
      setError(
        getMutationErrorMessage(cause, 'Could not delete task. Try again.'),
      );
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
        <CardTitle className="text-xl">Tasks</CardTitle>
        <CardDescription>
          {user?.username
            ? `Synced live with Convex for @${user.username}.`
            : 'Synced live with your Convex deployment.'}
        </CardDescription>
        {tasks !== undefined ? (
          <CardAction>
            <span className="text-xs text-muted-foreground tabular-nums">
              {remainingCount} left · {totalCount} total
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
            New task
          </Label>
          <Input
            aria-invalid={error !== null}
            disabled={creating}
            id="new-task"
            maxLength={200}
            name="task"
            onChange={(event) => {
              setError(null);
              setDraft(event.target.value);
            }}
            placeholder="Add a task..."
            value={draft}
          />
          <Button disabled={creating || !draft.trim()} type="submit">
            {creating ? (
              <Loader2Icon className="animate-spin" data-icon="inline-start" />
            ) : (
              <PlusIcon data-icon="inline-start" />
            )}
            Add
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
            <span>Loading tasks…</span>
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl bg-muted/40 px-6 py-8 text-center">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <CheckSquareIcon className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">No tasks yet</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Add your first task above to test real-time Convex queries and
              mutations.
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
                    aria-label={`Delete "${task.text}"`}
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
            ? `${completedCount} of ${totalCount} completed`
            : 'Real-time subscription active'}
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
          {signingOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default TasksCard;
