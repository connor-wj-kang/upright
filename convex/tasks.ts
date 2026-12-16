import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';

import { mutation, query } from './_generated/server';

const taskValidator = v.object({
  _creationTime: v.number(),
  _id: v.id('tasks'),
  isCompleted: v.boolean(),
  text: v.string(),
  userId: v.id('users'),
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return [];
    }
    return await ctx.db
      .query('tasks')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .order('desc')
      .collect();
  },
  returns: v.array(taskValidator),
});

export const create = mutation({
  args: {
    text: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError('Sign in to create tasks.');
    }

    const text = args.text.trim();
    if (text.length === 0) {
      throw new ConvexError('Task title cannot be empty.');
    }
    if (text.length > 200) {
      throw new ConvexError('Task title must be at most 200 characters.');
    }

    return await ctx.db.insert('tasks', {
      isCompleted: false,
      text,
      userId,
    });
  },
  returns: v.id('tasks'),
});

export const toggle = mutation({
  args: {
    id: v.id('tasks'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError('Sign in to update tasks.');
    }

    const task = await ctx.db.get('tasks', args.id);
    if (task === null || task.userId !== userId) {
      throw new ConvexError('Task not found.');
    }

    await ctx.db.patch('tasks', args.id, {
      isCompleted: !task.isCompleted,
    });
    return null;
  },
  returns: v.null(),
});

export const remove = mutation({
  args: {
    id: v.id('tasks'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError('Sign in to delete tasks.');
    }

    const task = await ctx.db.get('tasks', args.id);
    if (task === null || task.userId !== userId) {
      throw new ConvexError('Task not found.');
    }

    await ctx.db.delete('tasks', args.id);
    return null;
  },
  returns: v.null(),
});
