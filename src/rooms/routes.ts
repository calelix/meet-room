import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify"
import type { DataSource } from "typeorm"
import { ApiError, type FieldError } from "../routes/errors"
import {
  deactivationFields,
  idField,
  listFields,
  paginationFields,
  readFields,
  readObject,
  requireValid,
  roomFields,
} from "./input"
import {
  createRequired,
  createRoomBody,
  deactivateBody,
  deletedRoomList,
  deletedRoomQuery,
  patchRoomBody,
  roomList,
  roomQuery,
  roomRouteSchema,
  roomSchema,
} from "./openapi"
import { createRoomStore, RoomNameConflictError, type NewRoom } from "./store"

function existing<T>(result: T | null) {
  if (result === null) throw new ApiError("ROOM_NOT_FOUND")
  return result
}

function requestInput(request: FastifyRequest) {
  const details: FieldError[] = []
  const { id } = readFields(idField, (request.params ?? {}) as Record<string, unknown>, details)
  const query = (request.query ?? {}) as Record<string, unknown>
  return { details, id: id!, query }
}

export async function registerRooms(app: FastifyInstance, database: DataSource) {
  const store = createRoomStore(database)

  await app.register(async (rooms) => {
    // Fastify's default validation can coerce query values and remove unknown keys.
    rooms.setValidatorCompiler(() => () => true)
    rooms.addHook("onRequest", async (request, reply) => {
      const session = await rooms.readSession(request, reply)
      if (!session) throw new ApiError("UNAUTHORIZED")
      request.session = session
    })
    async function requireAdmin(request: FastifyRequest) {
      if (!(await store.isAdmin(request.session!.user.id))) throw new ApiError("FORBIDDEN")
    }

    rooms.setErrorHandler((error: Error & { code?: string }, request, reply) => {
      let response: ApiError
      if (error instanceof ApiError) response = error
      else if (error instanceof RoomNameConflictError) response = new ApiError("ROOM_NAME_CONFLICT")
      else if (error.code?.startsWith("FST_ERR_CTP_")) {
        const input = requestInput(request)
        noQuery(input)
        response = input.details.length
          ? new ApiError("VALIDATION_ERROR", input.details)
          : new ApiError("INVALID_REQUEST")
      } else {
        request.log.error({ err: error }, "Room request failed")
        response = new ApiError("INTERNAL_ERROR")
      }
      return reply.code(response.status).send(response.toResponse())
    })

    rooms.get(
      "/api/rooms",
      { schema: { ...roomRouteSchema("List rooms", { 200: roomList }), querystring: roomQuery } },
      async (request) => {
        const { query, details } = requestInput(request)
        const { page = 1, size = 20, ...filters } = readFields(listFields, query, details, { isQuery: true })
        requireValid(details)
        return store.list(filters, page, size)
      }
    )

    const admin = { admin: true }
    const adminId = { admin: true, id: true }
    const idRoute = { id: true }
    rooms.get(
      "/api/rooms/deleted",
      {
        onRequest: requireAdmin,
        schema: {
          ...roomRouteSchema("List deleted rooms", { 200: deletedRoomList }, admin),
          querystring: deletedRoomQuery,
        },
      },
      async (request) => {
        const { query, details } = requestInput(request)
        const { page = 1, size = 20 } = readFields(paginationFields, query, details, { isQuery: true })
        requireValid(details)
        return store.listDeleted(page, size)
      }
    )

    function noQuery({ query, details }: ReturnType<typeof requestInput>) {
      readFields({}, query, details, { isQuery: true })
    }

    rooms.get(
      "/api/rooms/:id",
      { schema: roomRouteSchema("Get room details", { 200: roomSchema }, idRoute) },
      async (request) => {
        const input = requestInput(request)
        noQuery(input)
        requireValid(input.details)
        return existing(await store.find(input.id))
      }
    )

    rooms.post(
      "/api/rooms",
      {
        onRequest: requireAdmin,
        schema: {
          ...roomRouteSchema("Create a room", { 201: roomSchema }, { ...admin, conflict: true }),
          body: createRoomBody,
        },
      },
      async (request, reply) => {
        const input = requestInput(request)
        noQuery(input)
        const values = readFields(roomFields, readObject(request.body, input.details), input.details, {
          required: createRequired,
        })
        requireValid(input.details)
        return reply.code(201).send(await store.create(values as NewRoom))
      }
    )

    rooms.patch(
      "/api/rooms/:id",
      {
        onRequest: requireAdmin,
        schema: {
          ...roomRouteSchema("Update room details", { 200: roomSchema }, { ...adminId, conflict: true }),
          body: patchRoomBody,
        },
      },
      async (request) => {
        const input = requestInput(request)
        noQuery(input)
        const body = readObject(request.body, input.details)
        if (!Object.keys(body).length) {
          requireValid(input.details)
          throw new ApiError("INVALID_REQUEST", undefined, "Provide at least one field to update.")
        }
        const values = readFields(roomFields, body, input.details)
        requireValid(input.details)
        return existing(await store.patch(input.id, values))
      }
    )

    rooms.post(
      "/api/rooms/:id/deactivate",
      {
        onRequest: requireAdmin,
        schema: {
          ...roomRouteSchema("Deactivate a room", { 200: roomSchema }, adminId),
          body: deactivateBody,
        },
      },
      async (request) => {
        const input = requestInput(request)
        noQuery(input)
        const body = request.body === undefined ? {} : readObject(request.body, input.details)
        const { deactivationReason } = readFields(deactivationFields, body, input.details)
        requireValid(input.details)
        return existing(await store.deactivate(input.id, deactivationReason))
      }
    )

    function parseId(request: FastifyRequest) {
      const input = requestInput(request)
      noQuery(input)
      requireValid(input.details)
      return input.id
    }

    rooms.post(
      "/api/rooms/:id/activate",
      {
        onRequest: requireAdmin,
        schema: roomRouteSchema("Activate a room", { 200: roomSchema }, adminId),
      },
      async (request) => existing(await store.activate(parseId(request)))
    )

    rooms.post(
      "/api/rooms/:id/restore",
      {
        onRequest: requireAdmin,
        schema: roomRouteSchema("Restore a room", { 200: roomSchema }, { ...adminId, conflict: true }),
      },
      async (request) => existing(await store.restore(parseId(request)))
    )

    rooms.delete(
      "/api/rooms/:id",
      {
        onRequest: requireAdmin,
        schema: roomRouteSchema("Delete a room", { 204: { type: "null", description: "Deleted" } }, adminId),
      },
      async (request, reply: FastifyReply) => {
        if (!(await store.remove(parseId(request)))) throw new ApiError("ROOM_NOT_FOUND")
        return reply.code(204).send()
      }
    )
  })
}
