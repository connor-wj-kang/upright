import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  tasks: defineTable({
    isCompleted: v.boolean(),
    text: v.string(),
    userId: v.id('users'),
  }).index('by_user', ['userId']),
  users: defineTable({}),
});
