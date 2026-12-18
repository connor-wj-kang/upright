import type { Id } from '@convex/_generated/dataModel';

import { TASK_ERROR_CODES, TASK_TEXT_MAX_LENGTH } from '@convex/taskErrors';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConvexError } from 'convex/values';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

import TasksCard from './tasks-card';

type MockTask = {
  _creationTime: number;
  _id: Id<'tasks'>;
  isCompleted: boolean;
  text: string;
  userId: Id<'users'>;
};

type MockUser = null | undefined | { id: string; username: null | string };

const convexMocks = vi.hoisted(() => {
  const api = {
    tasks: {
      create: 'tasks:create',
      list: 'tasks:list',
      remove: 'tasks:remove',
      toggle: 'tasks:toggle',
    },
    users: {
      current: 'users:current',
    },
  };

  const state: {
    tasks: MockTask[] | undefined;
    user: MockUser;
  } = {
    tasks: [],
    user: { id: 'user-1', username: 'alex' },
  };

  const createTask = vi.fn<(args: { text: string }) => Promise<string>>();
  const toggleTask = vi.fn<(args: { id: string }) => Promise<null>>();
  const removeTask = vi.fn<(args: { id: string }) => Promise<null>>();

  return {
    api,
    createTask,
    removeTask,
    state,
    toggleTask,
  };
});

vi.mock('@convex/_generated/api', () => ({
  api: convexMocks.api,
}));

vi.mock('convex/react', () => ({
  useMutation: (ref: unknown) => {
    if (ref === convexMocks.api.tasks.create) {
      return convexMocks.createTask;
    }
    if (ref === convexMocks.api.tasks.toggle) {
      return convexMocks.toggleTask;
    }
    if (ref === convexMocks.api.tasks.remove) {
      return convexMocks.removeTask;
    }
    throw new Error(`Unexpected mutation reference: ${String(ref)}`);
  },
  useQuery: (ref: unknown) => {
    if (ref === convexMocks.api.users.current) {
      return convexMocks.state.user;
    }
    if (ref === convexMocks.api.tasks.list) {
      return convexMocks.state.tasks;
    }
    throw new Error(`Unexpected query reference: ${String(ref)}`);
  },
}));

const makeTask = (id: string, text: string, isCompleted = false): MockTask => ({
  _creationTime: 1_700_000_000_000,
  _id: id as Id<'tasks'>,
  isCompleted,
  text,
  userId: 'user-1' as Id<'users'>,
});

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
};

describe('TasksCard', () => {
  beforeEach(() => {
    convexMocks.createTask.mockReset();
    convexMocks.toggleTask.mockReset();
    convexMocks.removeTask.mockReset();
    convexMocks.state.tasks = [];
    convexMocks.state.user = { id: 'user-1', username: 'alex' };

    syncParaglideLocale('en');
    useAppStore.setState({
      count: 0,
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('renders loading state when tasks query is pending and falls back when username is absent', () => {
    convexMocks.state.tasks = undefined;
    convexMocks.state.user = { id: 'user-1', username: null };

    render(<TasksCard />);

    expect(screen.getByText('Tasks')).toBeVisible();
    expect(
      screen.getByText('Synced live with your Convex deployment.'),
    ).toBeVisible();
    expect(screen.getByText('Loading tasks…')).toBeVisible();
    expect(screen.queryByText(/left ·/)).not.toBeInTheDocument();
    expect(screen.getByText('Real-time subscription active')).toBeVisible();
  });

  it('renders empty state with zero counts and user-scoped description', () => {
    convexMocks.state.tasks = [];

    render(<TasksCard />);

    expect(
      screen.getByText('Synced live with Convex for @alex.'),
    ).toBeVisible();
    expect(screen.getByText('0 left · 0 total')).toBeVisible();
    expect(screen.getByText('No tasks yet')).toBeVisible();
    expect(
      screen.getByText(
        'Add your first task above to test real-time Convex queries and mutations.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Real-time subscription active')).toBeVisible();
  });

  it('renders task list counts, completion styling, and footer summary', () => {
    convexMocks.state.tasks = [
      makeTask('task-1', 'Write unit tests', false),
      makeTask('task-2', 'Review coverage report', true),
    ];

    render(<TasksCard />);

    expect(screen.getByText('1 left · 2 total')).toBeVisible();
    expect(screen.getByText('1 of 2 completed')).toBeVisible();

    const activeCheckbox = screen.getByRole('checkbox', {
      name: 'Write unit tests',
    });
    const completedCheckbox = screen.getByRole('checkbox', {
      name: 'Review coverage report',
    });

    expect(activeCheckbox).not.toBeChecked();
    expect(completedCheckbox).toBeChecked();
    expect(screen.getByText('Review coverage report')).toHaveClass(
      'line-through',
    );
    expect(screen.getByText('Write unit tests')).not.toHaveClass(
      'line-through',
    );
  });

  it('validates whitespace-only drafts and trims task text on create', async () => {
    const user = userEvent.setup();
    const pendingCreate = createDeferred<string>();
    convexMocks.createTask.mockReturnValueOnce(pendingCreate.promise);

    render(<TasksCard />);

    const input = screen.getByLabelText('New task');
    const addButton = screen.getByRole('button', { name: 'Add' });

    expect(input).toHaveAttribute('maxLength', String(TASK_TEXT_MAX_LENGTH));
    expect(addButton).toBeDisabled();

    await user.type(input, '   ');
    expect(addButton).toBeDisabled();

    const form = input.closest('form');
    if (!form) {
      throw new Error('Expected task input inside a form');
    }
    fireEvent.submit(form);
    expect(convexMocks.createTask).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, '  Ship release checks  ');
    expect(addButton).toBeEnabled();

    await user.click(addButton);

    expect(convexMocks.createTask).toHaveBeenCalledTimes(1);
    expect(convexMocks.createTask).toHaveBeenCalledWith({
      text: 'Ship release checks',
    });
    expect(input).toBeDisabled();
    expect(addButton).toBeDisabled();

    pendingCreate.resolve('task-new');

    await waitFor(() => {
      expect(input).toBeEnabled();
      expect(input).toHaveValue('');
    });
    expect(addButton).toBeDisabled();
  });

  it('toggles and deletes tasks while disabling only the busy task row', async () => {
    const user = userEvent.setup();
    const pendingToggle = createDeferred<null>();
    const pendingRemove = createDeferred<null>();
    convexMocks.toggleTask.mockReturnValueOnce(pendingToggle.promise);
    convexMocks.removeTask.mockReturnValueOnce(pendingRemove.promise);
    convexMocks.state.tasks = [
      makeTask('task-1', 'First task', false),
      makeTask('task-2', 'Second task', false),
    ];

    render(<TasksCard />);

    const firstCheckbox = screen.getByRole('checkbox', { name: 'First task' });
    const firstDelete = screen.getByRole('button', {
      name: 'Delete "First task"',
    });
    const secondCheckbox = screen.getByRole('checkbox', {
      name: 'Second task',
    });
    const secondDelete = screen.getByRole('button', {
      name: 'Delete "Second task"',
    });

    await user.click(firstCheckbox);

    expect(convexMocks.toggleTask).toHaveBeenCalledWith({ id: 'task-1' });
    expect(firstCheckbox).toHaveAttribute('aria-disabled', 'true');
    expect(firstDelete).toBeDisabled();
    expect(secondCheckbox).not.toHaveAttribute('aria-disabled', 'true');
    expect(secondDelete).toBeEnabled();

    pendingToggle.resolve(null);

    await waitFor(() => {
      expect(firstDelete).toBeEnabled();
    });

    await user.click(secondDelete);

    expect(convexMocks.removeTask).toHaveBeenCalledWith({ id: 'task-2' });
    expect(secondDelete).toBeDisabled();
    expect(secondCheckbox).toHaveAttribute('aria-disabled', 'true');
    expect(firstDelete).toBeEnabled();

    pendingRemove.resolve(null);

    await waitFor(() => {
      expect(secondDelete).toBeEnabled();
    });
  });

  it('displays localized errors for create, toggle, and delete failures and clears errors on input change', async () => {
    const user = userEvent.setup();
    convexMocks.state.tasks = [makeTask('task-1', 'Fix lint', false)];

    convexMocks.createTask
      .mockRejectedValueOnce(new ConvexError(TASK_ERROR_CODES.textEmpty))
      .mockRejectedValueOnce(new Error('network failure'));
    convexMocks.toggleTask
      .mockRejectedValueOnce(
        new ConvexError(TASK_ERROR_CODES.unauthenticatedUpdate),
      )
      .mockRejectedValueOnce(new Error('toggle failed'));
    convexMocks.removeTask
      .mockRejectedValueOnce(
        new ConvexError(TASK_ERROR_CODES.unauthenticatedDelete),
      )
      .mockRejectedValueOnce(new Error('delete failed'));

    render(<TasksCard />);

    const input = screen.getByLabelText('New task');
    await user.type(input, 'Draft');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText('Task title cannot be empty.'),
    ).toBeVisible();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveValue('Draft');

    await user.type(input, '!');
    expect(
      screen.queryByText('Task title cannot be empty.'),
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'false');

    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(
      await screen.findByText('Could not add task. Try again.'),
    ).toBeVisible();

    await user.click(screen.getByRole('checkbox', { name: 'Fix lint' }));
    expect(await screen.findByText('Sign in to update tasks.')).toBeVisible();
    expect(input).toHaveAttribute('aria-invalid', 'false');

    await user.click(screen.getByRole('checkbox', { name: 'Fix lint' }));
    expect(
      await screen.findByText('Could not update task. Try again.'),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Delete "Fix lint"' }));
    expect(await screen.findByText('Sign in to delete tasks.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Delete "Fix lint"' }));
    expect(
      await screen.findByText('Could not delete task. Try again.'),
    ).toBeVisible();
  });

  it('renders and reactively updates Simplified Chinese copy across list, empty, loading, and error states', async () => {
    const user = userEvent.setup();
    convexMocks.state.tasks = [
      makeTask('task-1', '编写测试', false),
      makeTask('task-2', '检查覆盖率', true),
    ];
    convexMocks.createTask.mockRejectedValueOnce(
      new ConvexError(TASK_ERROR_CODES.unauthenticatedCreate),
    );

    const { rerender } = render(<TasksCard />);

    await user.type(screen.getByLabelText('New task'), '新任务项');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Sign in to create tasks.')).toBeVisible();

    act(() => {
      syncParaglideLocale('zh-CN');
      useAppStore.setState((state) => ({
        settings: { ...state.settings, locale: 'zh-CN' },
      }));
    });

    expect(screen.getByText('任务')).toBeVisible();
    expect(screen.getByText('已为 @alex 开启 Convex 实时同步。')).toBeVisible();
    expect(screen.getByText('剩余 1 项 · 共 2 项')).toBeVisible();
    expect(screen.getByText('已完成 1 / 2 项')).toBeVisible();
    expect(screen.getByRole('button', { name: '添加' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: '删除“编写测试”' }),
    ).toBeVisible();
    expect(screen.getByText('请先登录后再创建任务。')).toBeVisible();

    convexMocks.state.tasks = [];
    rerender(<TasksCard />);
    expect(screen.getByText('暂无任务')).toBeVisible();
    expect(screen.getByText('实时订阅已连接')).toBeVisible();

    convexMocks.state.tasks = undefined;
    rerender(<TasksCard />);
    expect(screen.getByText('正在加载任务…')).toBeVisible();
  });
});
