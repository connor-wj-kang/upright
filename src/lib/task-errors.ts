import { TASK_ERROR_CODES, TASK_TEXT_MAX_LENGTH } from '@convex/taskErrors';
import { ConvexError } from 'convex/values';

import { m } from '@/paraglide/messages';
import { type AppLocale } from '@/shared/settings';

export type TaskErrorState = {
  cause: unknown;
  operation: 'create' | 'delete' | 'update';
};

export const formatTaskError = (
  error: TaskErrorState,
  locale: AppLocale,
): string => {
  const options = { locale };
  if (
    error.cause instanceof ConvexError &&
    typeof error.cause.data === 'string'
  ) {
    switch (error.cause.data) {
      case TASK_ERROR_CODES.notFound:
        return m.tasks_error_not_found(undefined, options);
      case TASK_ERROR_CODES.textEmpty:
        return m.tasks_error_text_empty(undefined, options);
      case TASK_ERROR_CODES.textTooLong:
        return m.tasks_error_text_too_long(
          { max: TASK_TEXT_MAX_LENGTH },
          options,
        );
      case TASK_ERROR_CODES.unauthenticatedCreate:
        return m.tasks_error_unauthenticated_create(undefined, options);
      case TASK_ERROR_CODES.unauthenticatedDelete:
        return m.tasks_error_unauthenticated_delete(undefined, options);
      case TASK_ERROR_CODES.unauthenticatedUpdate:
        return m.tasks_error_unauthenticated_update(undefined, options);
    }
  }

  switch (error.operation) {
    case 'create':
      return m.tasks_error_create(undefined, options);
    case 'delete':
      return m.tasks_error_delete(undefined, options);
    case 'update':
      return m.tasks_error_update(undefined, options);
  }
};
