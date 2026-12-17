import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import { TASK_ERROR_CODES, TASK_TEXT_MAX_LENGTH } from './taskErrors';
import { createConvexTest, signUpTestUser } from './test.setup';

describe('tasks', () => {
  it('returns an empty list and rejects writes when unauthenticated', async () => {
    const t = createConvexTest();
    const { asUser } = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'owner',
    });
    const existingTaskId = await asUser.mutation(api.tasks.create, {
      text: 'Existing task',
    });

    expect(await t.query(api.tasks.list)).toEqual([]);
    await expect(
      t.mutation(api.tasks.create, { text: 'Buy milk' }),
    ).rejects.toThrow(TASK_ERROR_CODES.unauthenticatedCreate);
    await expect(
      t.mutation(api.tasks.toggle, { id: existingTaskId }),
    ).rejects.toThrow(TASK_ERROR_CODES.unauthenticatedUpdate);
    await expect(
      t.mutation(api.tasks.remove, { id: existingTaskId }),
    ).rejects.toThrow(TASK_ERROR_CODES.unauthenticatedDelete);
  });

  it('creates, lists, toggles, and removes tasks for the signed-in user', async () => {
    const t = createConvexTest();
    const { asUser } = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'alice',
    });

    const firstId = await asUser.mutation(api.tasks.create, {
      text: '  Write backend tests  ',
    });
    const secondId = await asUser.mutation(api.tasks.create, {
      text: 'Wire up Playwright',
    });

    const initialTasks = await asUser.query(api.tasks.list);
    expect(initialTasks).toHaveLength(2);
    expect(initialTasks[0]).toMatchObject({
      _id: secondId,
      isCompleted: false,
      text: 'Wire up Playwright',
    });
    expect(initialTasks[1]).toMatchObject({
      _id: firstId,
      isCompleted: false,
      text: 'Write backend tests',
    });

    await asUser.mutation(api.tasks.toggle, { id: firstId });
    const afterToggle = await asUser.query(api.tasks.list);
    expect(afterToggle.find((task) => task._id === firstId)?.isCompleted).toBe(
      true,
    );

    await asUser.mutation(api.tasks.remove, { id: secondId });
    const afterRemove = await asUser.query(api.tasks.list);
    expect(afterRemove).toHaveLength(1);
    expect(afterRemove[0]._id).toBe(firstId);

    await expect(
      asUser.mutation(api.tasks.toggle, { id: secondId }),
    ).rejects.toThrow(TASK_ERROR_CODES.notFound);
    await expect(
      asUser.mutation(api.tasks.remove, { id: secondId }),
    ).rejects.toThrow(TASK_ERROR_CODES.notFound);
  });

  it('validates task title length', async () => {
    const t = createConvexTest();
    const { asUser } = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'validator',
    });

    await expect(
      asUser.mutation(api.tasks.create, { text: '   ' }),
    ).rejects.toThrow(TASK_ERROR_CODES.textEmpty);

    await expect(
      asUser.mutation(api.tasks.create, {
        text: 'a'.repeat(TASK_TEXT_MAX_LENGTH + 1),
      }),
    ).rejects.toThrow(TASK_ERROR_CODES.textTooLong);
  });

  it('isolates tasks between users', async () => {
    const t = createConvexTest();
    const alice = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'alice',
    });
    const bob = await signUpTestUser(t, {
      password: 'another-strong-passphrase-42',
      username: 'bob',
    });

    const aliceTaskId = await alice.asUser.mutation(api.tasks.create, {
      text: 'Alice private task',
    });

    expect(await bob.asUser.query(api.tasks.list)).toEqual([]);
    await expect(
      bob.asUser.mutation(api.tasks.toggle, { id: aliceTaskId }),
    ).rejects.toThrow(TASK_ERROR_CODES.notFound);
    await expect(
      bob.asUser.mutation(api.tasks.remove, { id: aliceTaskId }),
    ).rejects.toThrow(TASK_ERROR_CODES.notFound);
  });
});
