import { getAuthUserId } from '@convex-dev/auth/server';
import { v } from 'convex/values';

import { components } from './_generated/api';
import { internalMutation, query } from './_generated/server';

export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal('usernamePassword'),
      profile: v.object({}),
    }),
  },
  handler: async (ctx) => {
    return await ctx.db.insert('users', {});
  },
  returns: v.id('users'),
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return null;
    }
    const user = await ctx.db.get('users', userId);
    if (user === null) {
      return null;
    }
    const username = await ctx.runQuery(
      components.authUsername.public.getUsername,
      { userId },
    );
    return {
      id: user._id,
      username,
    };
  },
  returns: v.union(
    v.null(),
    v.object({
      id: v.id('users'),
      username: v.union(v.null(), v.string()),
    }),
  ),
});
