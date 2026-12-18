import { errorSchema } from "../routes/errors"

const uuid = { type: "string", format: "uuid" }
const date = { type: "string", format: "date-time" }
const status = { type: "string", enum: ["ACTIVE", "INACTIVE"] }
const name = { type: "string", minLength: 1, maxLength: 100 }
const optionalText = { type: ["string", "null"], maxLength: 500 }
const floor = { type: "integer", minimum: -2147483648, maximum: 2147483647, not: { const: 0 } }
const capacity = { type: "integer", minimum: 1, maximum: 2147483647 }

export function objectSchema<T extends Record<string, unknown>>(
  properties: T,
  required: readonly (keyof T)[] = Object.keys(properties)
) {
  return { type: "object", additionalProperties: false, required: [...required], properties }
}

export const createRequired = ["name", "buildingName", "floor", "capacity"] as const
const writeProperties = { name, buildingName: name, floor, capacity, description: optionalText }
export const createRoomBody = objectSchema(writeProperties, createRequired)
export const patchRoomBody = { ...objectSchema(writeProperties, []), minProperties: 1 }
export const deactivateBody = objectSchema({ deactivationReason: optionalText }, [])
const roomProperties = {
  id: uuid,
  ...writeProperties,
  status,
  deactivationReason: optionalText,
  createdAt: date,
  updatedAt: date,
}
export const roomSchema = objectSchema(roomProperties)
const deletedRoomSchema = objectSchema({ ...roomProperties, deletedAt: date })
const paginated = (item: object) =>
  objectSchema({
    items: { type: "array", items: item },
    page: { type: "integer" },
    size: { type: "integer" },
    totalElements: { type: "integer" },
    totalPages: { type: "integer" },
  })

export const roomList = paginated(roomSchema)
export const deletedRoomList = paginated(deletedRoomSchema)
const pagination = {
  page: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER, default: 1 },
  size: { type: "integer", minimum: 1, maximum: 100, default: 20 },
}
export const deletedRoomQuery = objectSchema(pagination, [])
export const roomQuery = objectSchema({ ...pagination, buildingName: name, floor, minCapacity: capacity, status }, [])

export function roomRouteSchema(
  summary: string,
  response: Record<number, object>,
  { admin = false, id = false, conflict = false } = {}
) {
  return {
    tags: ["Rooms"],
    summary,
    security: [{ sessionCookie: [] }],
    ...(id && { params: objectSchema({ id: uuid }) }),
    response: {
      ...response,
      400: errorSchema("INVALID_REQUEST", "VALIDATION_ERROR"),
      401: errorSchema("UNAUTHORIZED"),
      ...(admin && { 403: errorSchema("FORBIDDEN") }),
      ...(id && { 404: errorSchema("ROOM_NOT_FOUND") }),
      ...(conflict && { 409: errorSchema("ROOM_NAME_CONFLICT") }),
      500: errorSchema("INTERNAL_ERROR"),
    },
  }
}
