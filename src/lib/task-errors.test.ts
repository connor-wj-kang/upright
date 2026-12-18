// @vitest-environment node
import { TASK_ERROR_CODES } from '@convex/taskErrors';
import { ConvexError } from 'convex/values';
import { describe, expect, it } from 'vitest';

import { formatTaskError } from './task-errors';

describe('formatTaskError', () => {
  it('formats known ConvexError codes in the requested locale', () => {
    expect(
      formatTaskError(
        {
          cause: new ConvexError(TASK_ERROR_CODES.notFound),
          operation: 'delete',
        },
        'zh-CN',
      ),
    ).toBe('未找到该任务。');
    expect(
      formatTaskError(
        {
          cause: new ConvexError(TASK_ERROR_CODES.textTooLong),
          operation: 'create',
        },
        'en',
      ),
    ).toBe('Task title must be at most 200 characters.');
  });

  it('falls back to the operation error message for unknown failures', () => {
    expect(
      formatTaskError(
        { cause: new Error('network down'), operation: 'create' },
        'en',
      ),
    ).toBe('Could not add task. Try again.');
    expect(
      formatTaskError(
        { cause: new Error('network down'), operation: 'update' },
        'zh-CN',
      ),
    ).toBe('无法更新任务，请重试。');
    expect(
      formatTaskError(
        { cause: new Error('network down'), operation: 'delete' },
        'en',
      ),
    ).toBe('Could not delete task. Try again.');
  });
});
