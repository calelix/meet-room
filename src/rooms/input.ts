import { ApiError, type FieldError } from "../routes/errors"

const integerMax = 2147483647
const integerMin = -2147483648
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Field<T> = { read(value: unknown): T | undefined; message: string }
type Fields = Record<string, Field<unknown>>
type Values<F extends Fields> = { [K in keyof F]?: ReturnType<F[K]["read"]> }

function name(value: unknown) {
  if (typeof value !== "string" || value.includes("\0")) return
  const trimmed = value.trim()
  if (trimmed && [...trimmed].length <= 100) return trimmed
}

function optionalText(value: unknown) {
  if (value === null) return null
  if (typeof value !== "string" || value.includes("\0")) return
  const trimmed = value.trim()
  if ([...trimmed].length <= 500) return trimmed || null
}

function numeric(min: number, max: number) {
  return (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : undefined
}

function floor(value: unknown) {
  if (value !== 0) return numeric(integerMin, integerMax)(value)
}

function queryNumber(read: Field<number>["read"]) {
  return (value: unknown) => (typeof value === "string" && /^-?\d+$/.test(value) ? read(Number(value)) : undefined)
}

export const idField = {
  id: {
    read: (value: unknown) => (typeof value === "string" && uuidPattern.test(value) ? value : undefined),
    message: "Must be a valid UUID.",
  },
}

const floorMessage = "Floor must be a nonzero integer."
const capacityMessage = "Capacity must be an integer of at least 1."

export const roomFields = {
  name: { read: name, message: "Room name must be between 1 and 100 characters." },
  buildingName: { read: name, message: "Building name must be between 1 and 100 characters." },
  floor: { read: floor, message: floorMessage },
  capacity: { read: numeric(1, integerMax), message: capacityMessage },
  description: { read: optionalText, message: "Description must be at most 500 characters." },
}
export const deactivationFields = {
  deactivationReason: { read: optionalText, message: "Deactivation reason must be at most 500 characters." },
}
export const paginationFields = {
  page: {
    read: queryNumber(numeric(1, Number.MAX_SAFE_INTEGER)),
    message: "Page must be an integer between 1 and 9007199254740991.",
  },
  size: { read: queryNumber(numeric(1, 100)), message: "Page size must be an integer between 1 and 100." },
}
export const listFields = {
  ...paginationFields,
  buildingName: roomFields.buildingName,
  floor: { read: queryNumber(floor), message: floorMessage },
  minCapacity: { read: queryNumber(numeric(1, integerMax)), message: capacityMessage },
  status: {
    read: (value: unknown) => (value === "ACTIVE" || value === "INACTIVE" ? value : undefined),
    message: "Status must be ACTIVE or INACTIVE.",
  },
}

export function readFields<F extends Fields>(
  fields: F,
  input: Record<string, unknown>,
  details: FieldError[],
  { required = [], isQuery = false }: { required?: readonly (keyof F)[]; isQuery?: boolean } = {}
): Values<F> {
  const values: Record<string, unknown> = {}
  for (const requiredField of required) {
    if (!Object.hasOwn(input, requiredField)) {
      details.push({ field: String(requiredField), message: "This field is required." })
    }
  }
  for (const [field, value] of Object.entries(input)) {
    if (!Object.hasOwn(fields, field)) {
      details.push({ field, message: isQuery ? "This query parameter is not allowed." : "This field is not allowed." })
      continue
    }
    if (isQuery && Array.isArray(value)) {
      details.push({
        field,
        message: field === "floor" ? "Floor may be specified only once." : "May be specified only once.",
      })
      continue
    }
    const parsed = fields[field].read(value)
    if (parsed === undefined) details.push({ field, message: fields[field].message })
    else values[field] = parsed
  }
  return values as Values<F>
}

export function readObject(body: unknown, details: FieldError[]) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    requireValid(details)
    throw new ApiError("INVALID_REQUEST")
  }
  return body as Record<string, unknown>
}

export function requireValid(details: FieldError[]) {
  if (details.length) throw new ApiError("VALIDATION_ERROR", details)
}
