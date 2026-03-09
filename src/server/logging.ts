export interface DiscoLogContext {
  request_id?: string;
  delivery_id?: string;
  job_id?: string;
  workspace_slug?: string;
  project_slug?: string;
  route?: string;
  method?: string;
  status?: number;
  duration_ms?: number;
  [key: string]: string | number | boolean | undefined;
}

export function logInfo(message: string, context: DiscoLogContext = {}) {
  writeLog('info', message, context);
}

export function logError(
  message: string,
  error: unknown,
  context: DiscoLogContext = {},
) {
  writeLog('error', message, {
    ...context,
    error_name: error instanceof Error ? error.name : 'UnknownError',
    error_message:
      error instanceof Error ? error.message : 'Unknown server error',
  });
}

export function createRequestId() {
  return crypto.randomUUID();
}

function writeLog(
  level: 'info' | 'error',
  message: string,
  context: DiscoLogContext,
) {
  console[level](
    JSON.stringify({
      level,
      message,
      timestamp: new Date().toISOString(),
      ...context,
    }),
  );
}
