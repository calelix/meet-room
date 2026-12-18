const errors = {
  VALIDATION_ERROR: [400, "Please check the input."],
  INVALID_REQUEST: [400, "The request body is invalid."],
  UNAUTHORIZED: [401, "Authentication is required."],
  FORBIDDEN: [403, "Administrator access is required."],
  ROOM_NOT_FOUND: [404, "Room not found."],
  ROOM_NAME_CONFLICT: [409, "A room with the same name already exists at this location."],
  INTERNAL_ERROR: [500, "A server error occurred while processing the request."],
  SERVICE_UNAVAILABLE: [503, "The service is unavailable."],
} as const

type ErrorCode = keyof typeof errors
export type FieldError = { field: string; message: string }

export class ApiError extends Error {
  readonly status: number

  constructor(
    readonly code: ErrorCode,
    readonly details?: FieldError[],
    message = errors[code][1] as string
  ) {
    super(message)
    this.status = errors[code][0]
  }

  toResponse() {
    const { code, message, details } = this
    return details ? { code, message, details } : { code, message }
  }
}

export function errorSchema(...codes: ErrorCode[]) {
  return {
    type: "object",
    required: ["code", "message"],
    properties: {
      code: { type: "string", enum: codes },
      message: { type: "string" },
      ...(codes.includes("VALIDATION_ERROR") && {
        details: {
          type: "array",
          items: {
            type: "object",
            required: ["field", "message"],
            properties: { field: { type: "string" }, message: { type: "string" } },
          },
        },
      }),
    },
  }
}
