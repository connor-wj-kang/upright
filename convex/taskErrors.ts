export const TASK_TEXT_MAX_LENGTH = 200;

export const TASK_ERROR_CODES = {
  notFound: 'TASK_NOT_FOUND',
  textEmpty: 'TASK_TEXT_EMPTY',
  textTooLong: 'TASK_TEXT_TOO_LONG',
  unauthenticatedCreate: 'TASK_UNAUTHENTICATED_CREATE',
  unauthenticatedDelete: 'TASK_UNAUTHENTICATED_DELETE',
  unauthenticatedUpdate: 'TASK_UNAUTHENTICATED_UPDATE',
} as const;
