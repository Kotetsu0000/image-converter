export class AppError extends Error {
  readonly userMessage: string
  readonly stage: string
  readonly details?: Record<string, unknown>

  constructor(
    userMessage: string,
    stage: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'AppError'
    this.userMessage = userMessage
    this.stage = stage
    this.details = details
  }
}

export function toAppError(
  error: unknown,
  fallbackUserMessage: string,
  stage: string,
  details?: Record<string, unknown>,
): AppError {
  if (error instanceof AppError) {
    return error
  }

  if (error instanceof Error) {
    return new AppError(fallbackUserMessage, stage, error.message, details)
  }

  return new AppError(
    fallbackUserMessage,
    stage,
    'Unknown error',
    details,
  )
}

export function logAppError(error: AppError): void {
  console.error('[image-converter]', {
    stage: error.stage,
    message: error.message,
    userMessage: error.userMessage,
    details: error.details,
    stack: error.stack,
  })
}
