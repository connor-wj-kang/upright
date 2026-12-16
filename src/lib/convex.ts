import { ConvexReactClient } from 'convex/react';

const convexUrl = import.meta.env.VITE_CONVEX_URL?.trim();

export const isConvexConfigured = Boolean(convexUrl);

export const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;
