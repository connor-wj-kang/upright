import type { Id } from '@convex/_generated/dataModel';

import { api } from '@convex/_generated/api';
import { TASK_TEXT_MAX_LENGTH } from '@convex/taskErrors';
import { useMutation, useQuery } from 'convex/react';
import {
  AlertCircleIcon,
  CheckSquareIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/hooks/use-locale';
import { formatTaskError, type TaskErrorState } from '@/lib/task-errors';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages';

const TasksCard = () => {
  const { locale, t } = useLocale();
  const user = useQuery(api.users.current);
  const tasks = useQuery(api.tasks.list);
  const createTask = useMutation(api.tasks.create);
  const toggleTask = useMutation(api.tasks.toggle);
  const removeTask = useMutation(api.tasks.remove);

  const [draft, setDraft] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyTaskIds, setBusyTaskIds] = useState<Set<string>>(() => new Set());
  const [taskError, setTaskError] = useState<null | TaskErrorState>(null);

  const error = taskError ? formatTaskError(taskError, locale) : null;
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
            aria-invalid={taskError?.operation === 'create'}
            disabled={creating}
            id="new-task"
            maxLength={TASK_TEXT_MAX_LENGTH}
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
              <Spinner data-icon="inline-start" />
            ) : (
              <PlusIcon data-icon="inline-start" />
            )}
            {t(m.tasks_add)}
          </Button>
        </form>

        {error ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {tasks === undefined ? (
          <div className="flex items-center justify-center gap-2 rounded-3xl bg-muted/40 px-4 py-8 text-sm text-muted-foreground">
            <Spinner />
            <span>{t(m.tasks_loading)}</span>
          </div>
        ) : tasks.length === 0 ? (
          <Empty className="bg-muted/40 py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CheckSquareIcon />
              </EmptyMedia>
              <EmptyTitle className="text-sm">
                {t(m.tasks_empty_title)}
              </EmptyTitle>
              <EmptyDescription className="text-xs">
                {t(m.tasks_empty_description)}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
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

      <CardFooter className="border-t border-border">
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalCount > 0
            ? t(m.tasks_completed_summary, {
                completed: completedCount,
                total: totalCount,
              })
            : t(m.tasks_subscription_active)}
        </span>
      </CardFooter>
    </Card>
  );
};

export default TasksCard;
