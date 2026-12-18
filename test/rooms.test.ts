import { randomUUID } from "node:crypto"
import { expect } from "vitest"
import { test as appTest } from "./fixtures/app"

const roomPath = "/api/rooms"
const routes = [
  ["GET", roomPath, "200", false],
  ["POST", roomPath, "201", true],
  ["GET", `${roomPath}/{id}`, "200", false],
  ["PATCH", `${roomPath}/{id}`, "200", true],
  ["DELETE", `${roomPath}/{id}`, "204", true],
  ["GET", `${roomPath}/deleted`, "200", true],
  ["POST", `${roomPath}/{id}/activate`, "200", true],
  ["POST", `${roomPath}/{id}/deactivate`, "200", true],
  ["POST", `${roomPath}/{id}/restore`, "200", true],
] as const

type Room = {
  id: string
  name: string
  buildingName: string
  floor: number
  capacity: number
  description: string | null
  status: "ACTIVE" | "INACTIVE"
  deactivationReason: string | null
  createdAt: string
  updatedAt: string
}

const test = appTest
  .extend("member", ({ signup }) => signup())
  .extend("manager", async ({ database, member }) => {
    await database.query('UPDATE "user" SET "role" = $1 WHERE "id" = $2', ["ADMIN", member.userId])
    return member
  })
  .extend("input", async ({ database }, { onCleanup }) => {
    const buildingName = `Test-${randomUUID()}`
    onCleanup(async () => {
      await database.query("DELETE FROM rooms WHERE lower(building_name) = lower($1)", [buildingName])
    })
    return { name: "Alpha", buildingName, floor: 2, capacity: 8 }
  })
  .extend("createRoom", ({ app, manager, input }) => async (overrides: Partial<Room> = {}) => {
    const response = await app.inject({
      method: "POST",
      url: roomPath,
      headers: { cookie: manager.cookie },
      payload: { ...input, ...overrides },
    })
    expect(response.statusCode, response.body).toBe(201)
    return response.json<Room>()
  })

test("room routes authenticate before parsing input and read the current role for every request", async ({
  app,
  database,
  member,
  input,
}) => {
  const invalid = {
    method: "PATCH" as const,
    url: `${roomPath}/invalid-id`,
    payload: "{",
    headers: { "content-type": "application/json" },
  }
  const unauthenticated = await app.inject(invalid)
  expect(unauthenticated.statusCode).toBe(401)
  expect(unauthenticated.json()).toEqual({ code: "UNAUTHORIZED", message: expect.any(String) })

  const malformed = { ...invalid, headers: { ...invalid.headers, cookie: member.cookie } }
  const forbidden = await app.inject(malformed)
  expect(forbidden.statusCode).toBe(403)
  expect(forbidden.json()).toEqual({ code: "FORBIDDEN", message: expect.any(String) })
  expect((await app.inject({ url: roomPath, headers: { cookie: member.cookie } })).statusCode).toBe(200)

  await database.query('UPDATE "user" SET "role" = $1 WHERE "id" = $2', ["ADMIN", member.userId])
  const badRequest = await app.inject({ ...malformed, url: `${roomPath}/${randomUUID()}` })
  expect(badRequest.statusCode).toBe(400)
  expect(badRequest.json()).toEqual({ code: "INVALID_REQUEST", message: expect.any(String) })
  const created = await app.inject({
    method: "POST",
    url: roomPath,
    headers: { cookie: member.cookie },
    payload: input,
  })
  expect(created.statusCode).toBe(201)

  await database.query('UPDATE "user" SET "role" = $1 WHERE "id" = $2', ["MEMBER", member.userId])
  expect((await app.inject({ url: `${roomPath}/deleted`, headers: { cookie: member.cookie } })).statusCode).toBe(403)
})

test("every room route requires a session and every management route requires an administrator", async ({
  app,
  member,
}) => {
  const id = randomUUID()
  for (const [method, path, , administratorOnly] of routes) {
    const url = path.replace("{id}", id)
    const unauthenticated = await app.inject({ method, url })
    expect(unauthenticated.statusCode, `${method} ${path}`).toBe(401)
    expect(unauthenticated.json()).toEqual({ code: "UNAUTHORIZED", message: expect.any(String) })
    if (administratorOnly) {
      const forbidden = await app.inject({ method, url, headers: { cookie: member.cookie } })
      expect(forbidden.statusCode, `${method} ${path}`).toBe(403)
      expect(forbidden.json()).toEqual({ code: "FORBIDDEN", message: expect.any(String) })
    }
  }
})

test("creating, listing and reading rooms use the documented fields, filters and pagination", async ({
  app,
  manager,
  input,
  createRoom,
}) => {
  const top = await createRoom({ name: " First ", floor: 4, capacity: 16 })
  const lower = await createRoom({ name: "Second", floor: -1, capacity: 16, description: "" })
  await createRoom()
  const headers = { cookie: manager.cookie }
  expect(top).toEqual({
    id: expect.any(String),
    name: "First",
    buildingName: input.buildingName,
    floor: 4,
    capacity: 16,
    description: null,
    status: "INACTIVE",
    deactivationReason: null,
    createdAt: expect.stringMatching(/Z$/),
    updatedAt: expect.stringMatching(/Z$/),
  })
  const detail = await app.inject({ url: `${roomPath}/${top.id}`, headers })
  expect(detail.statusCode).toBe(200)
  expect(detail.json()).toEqual(top)

  const query = new URLSearchParams({
    buildingName: ` ${input.buildingName.toLowerCase()} `,
    minCapacity: "12",
    status: "INACTIVE",
  })
  const list = await app.inject({ url: `${roomPath}?${query}`, headers })
  expect(list.statusCode).toBe(200)
  expect(list.json()).toEqual({ items: [lower, top], page: 1, size: 20, totalElements: 2, totalPages: 1 })

  query.set("floor", "4")
  query.set("page", "2")
  query.set("size", "1")
  const beyond = await app.inject({ url: `${roomPath}?${query}`, headers })
  expect(beyond.statusCode).toBe(200)
  expect(beyond.json()).toEqual({ items: [], page: 2, size: 1, totalElements: 1, totalPages: 1 })

  query.set("page", "9007199254740991")
  query.set("size", "100")
  const lastSafePage = await app.inject({ url: `${roomPath}?${query}`, headers })
  expect(lastSafePage.statusCode).toBe(200)
  expect(lastSafePage.json()).toEqual({
    items: [],
    page: Number.MAX_SAFE_INTEGER,
    size: 100,
    totalElements: 1,
    totalPages: 1,
  })

  query.set("page", "9007199254740992")
  const unsafePage = await app.inject({ url: `${roomPath}?${query}`, headers })
  expect(unsafePage.statusCode).toBe(400)
  expect(unsafePage.json()).toMatchObject({
    code: "VALIDATION_ERROR",
    details: [{ field: "page", message: expect.any(String) }],
  })
})

test("field validation aggregates errors across fields and preserves submitted query keys", async ({
  app,
  manager,
  input,
}) => {
  const headers = { cookie: manager.cookie }
  const invalid = await app.inject({
    method: "POST",
    url: roomPath,
    headers,
    payload: { ...input, name: "  ", floor: 0, capacity: 2_147_483_648, role: "ADMIN" },
  })
  expect(invalid.statusCode).toBe(400)
  expect(invalid.json()).toMatchObject({
    code: "VALIDATION_ERROR",
    details: expect.arrayContaining(
      ["name", "floor", "capacity", "role"].map((field) => ({ field, message: expect.any(String) }))
    ),
  })
  for (const repeated of ["floor=2&floor=2", "floor=2&floor=3"]) {
    const response = await app.inject({ url: `${roomPath}?${repeated}&minCapcity=8`, headers })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      code: "VALIDATION_ERROR",
      details: expect.arrayContaining([
        { field: "floor", message: expect.any(String) },
        { field: "minCapcity", message: expect.any(String) },
      ]),
    })
  }

  const invalidId = await app.inject({ url: `${roomPath}/not-a-uuid`, headers })
  expect(invalidId.statusCode).toBe(400)
  expect(invalidId.json()).toMatchObject({
    code: "VALIDATION_ERROR",
    details: [{ field: "id", message: expect.any(String) }],
  })
  const missing = await app.inject({ url: `${roomPath}/${randomUUID()}`, headers })
  expect(missing.statusCode).toBe(404)
  expect(missing.json()).toEqual({ code: "ROOM_NOT_FOUND", message: expect.any(String) })

  for (const payload of ["{}", "{"]) {
    const mixed = await app.inject({
      method: "PATCH",
      url: `${roomPath}/not-a-uuid?unexpected=1`,
      headers: { ...headers, "content-type": "application/json" },
      payload,
    })
    expect(mixed.statusCode).toBe(400)
    expect(mixed.json()).toMatchObject({
      code: "VALIDATION_ERROR",
      details: expect.arrayContaining([
        { field: "id", message: expect.any(String) },
        { field: "unexpected", message: expect.any(String) },
      ]),
    })
  }
})

test("updates preserve omissions and no-op timestamps, and compare room names without ASCII case", async ({
  app,
  manager,
  createRoom,
}) => {
  const original = await createRoom({ description: "Description" })
  const other = await createRoom({ name: "Beta" })
  const headers = { cookie: manager.cookie }
  const url = `${roomPath}/${original.id}`
  const send = (payload: object) => app.inject({ method: "PATCH", url, headers, payload })

  const same = await send({ name: " Alpha ", capacity: 8 })
  expect(same.statusCode).toBe(200)
  expect(same.json()).toEqual(original)

  const empty = await send({})
  expect(empty.statusCode).toBe(400)
  expect(empty.json()).toEqual({ code: "INVALID_REQUEST", message: expect.any(String) })

  const conflict = await send({ name: other.name.toLowerCase() })
  expect(conflict.statusCode).toBe(409)
  expect(conflict.json()).toEqual({ code: "ROOM_NAME_CONFLICT", message: expect.any(String) })

  const changed = await send({ name: "alpha", description: null, capacity: 2_147_483_647 })
  expect(changed.statusCode).toBe(200)
  expect(changed.json()).toMatchObject({ name: "alpha", description: null, capacity: 2_147_483_647, floor: 2 })
})

test("activation and deactivation update reasons and preserve identical responses on retries", async ({
  app,
  manager,
  createRoom,
}) => {
  const room = await createRoom()
  const headers = { cookie: manager.cookie }
  const send = (action: string, payload?: object) =>
    app.inject({ method: "POST", url: `${roomPath}/${room.id}/${action}`, headers, payload })

  const deactivated = await send("deactivate", { deactivationReason: " Maintenance " })
  expect(deactivated.statusCode).toBe(200)
  expect(deactivated.json()).toMatchObject({ status: "INACTIVE", deactivationReason: "Maintenance" })

  const retained = await send("deactivate", {})
  expect(retained.statusCode).toBe(200)
  expect(retained.json()).toEqual(deactivated.json())
  const cleared = await send("deactivate", { deactivationReason: " " })
  expect(cleared.statusCode).toBe(200)
  expect(cleared.json()).toMatchObject({ status: "INACTIVE", deactivationReason: null })

  await send("deactivate", { deactivationReason: "Renovation" })
  const active = await send("activate")
  expect(active.statusCode).toBe(200)
  expect(active.json()).toMatchObject({ status: "ACTIVE", deactivationReason: null })
  const retry = await send("activate")
  expect(retry.statusCode).toBe(200)
  expect(retry.json()).toEqual(active.json())
})

test("logical deletion hides rooms, permits name reuse and checks conflict when restoring", async ({
  app,
  manager,
  createRoom,
}) => {
  const room = await createRoom()
  const headers = { cookie: manager.cookie }
  const url = `${roomPath}/${room.id}`
  const restore = () => app.inject({ method: "POST", url: `${url}/restore`, headers })
  const alreadyLive = await restore()
  expect(alreadyLive.statusCode).toBe(200)
  expect(alreadyLive.json()).toEqual(room)
  expect(
    (await app.inject({ method: "POST", url: `${url}/deactivate`, headers, payload: { deactivationReason: "Repair" } }))
      .statusCode
  ).toBe(200)

  for (let attempt = 0; attempt < 2; attempt++) {
    const removed = await app.inject({ method: "DELETE", url, headers })
    expect(removed.statusCode).toBe(204)
    expect(removed.body).toBe("")
  }
  const hidden = await Promise.all([
    app.inject({ url, headers }),
    app.inject({ method: "PATCH", url, headers, payload: { capacity: 10 } }),
    app.inject({ method: "POST", url: `${url}/activate`, headers }),
    app.inject({ method: "POST", url: `${url}/deactivate`, headers, payload: {} }),
  ])
  for (const response of hidden) {
    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({ code: "ROOM_NOT_FOUND" })
  }
  const deleted = await app.inject({ url: `${roomPath}/deleted`, headers })
  expect(deleted.statusCode).toBe(200)
  expect(deleted.json()).toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ id: room.id, deletedAt: expect.stringMatching(/Z$/) })]),
    page: 1,
    size: 20,
  })
  const replacement = await createRoom({ name: "alpha" })
  const conflict = await restore()
  expect(conflict.statusCode).toBe(409)
  expect(conflict.json()).toMatchObject({ code: "ROOM_NAME_CONFLICT" })

  await app.inject({ method: "DELETE", url: `${roomPath}/${replacement.id}`, headers })
  const restored = await restore()
  expect(restored.statusCode).toBe(200)
  expect(restored.json()).toMatchObject({ id: room.id, status: "INACTIVE", deactivationReason: null })
  expect(restored.json()).not.toHaveProperty("deletedAt")
  const retry = await restore()
  expect(retry.statusCode).toBe(200)
  expect(retry.json()).toEqual(restored.json())
})

test("concurrent writes preserve disjoint changes and deduplicate room names and state transitions", async ({
  app,
  database,
  manager,
  input,
  createRoom,
}) => {
  const headers = { cookie: manager.cookie }
  const [create, duplicate] = (
    await Promise.all([
      app.inject({ method: "POST", url: roomPath, headers, payload: input }),
      app.inject({
        method: "POST",
        url: roomPath,
        headers,
        payload: { ...input, name: input.name.toLowerCase(), buildingName: input.buildingName.toLowerCase() },
      }),
    ])
  ).sort((left, right) => left.statusCode - right.statusCode)
  expect(create.statusCode).toBe(201)
  expect(duplicate.statusCode).toBe(409)
  expect(duplicate.json()).toMatchObject({ code: "ROOM_NAME_CONFLICT" })

  const room = await createRoom({ name: "Concurrent" })
  const url = `${roomPath}/${room.id}`
  const [capacity, floor] = await Promise.all([
    app.inject({ method: "PATCH", url, headers, payload: { capacity: 32 } }),
    app.inject({ method: "PATCH", url, headers, payload: { floor: 7 } }),
  ])
  expect([capacity.statusCode, floor.statusCode]).toEqual([200, 200])
  expect((await app.inject({ url, headers })).json()).toMatchObject({ capacity: 32, floor: 7 })

  const concurrent = (action: "activate" | "restore") =>
    Promise.all([
      app.inject({ method: "POST", url: `${url}/${action}`, headers }),
      app.inject({ method: "POST", url: `${url}/${action}`, headers }),
    ])
  const [active, activeRetry] = await concurrent("activate")
  expect([active.statusCode, activeRetry.statusCode]).toEqual([200, 200])
  expect(active.json()).toMatchObject({ status: "ACTIVE" })
  expect(activeRetry.json()).toEqual(active.json())

  const [deleted, deletedRetry] = await Promise.all([
    app.inject({ method: "DELETE", url, headers }),
    app.inject({ method: "DELETE", url, headers }),
  ])
  expect([deleted.statusCode, deletedRetry.statusCode]).toEqual([204, 204])
  const readDeletion = () => database.query("SELECT deleted_at, updated_at FROM rooms WHERE id = $1", [room.id])
  const deletion = await readDeletion()
  expect(deletion).toEqual([{ deleted_at: expect.any(Date), updated_at: expect.any(Date) }])
  expect((await app.inject({ method: "DELETE", url, headers })).statusCode).toBe(204)
  expect(await readDeletion()).toEqual(deletion)

  const [restored, restoredRetry] = await concurrent("restore")
  expect([restored.statusCode, restoredRetry.statusCode]).toEqual([200, 200])
  expect(restored.json()).toMatchObject({ status: "INACTIVE" })
  expect(restoredRetry.json()).toEqual(restored.json())
})

test("OpenAPI documents every room operation, its success response and authentication", async ({
  uninitializedApp,
}) => {
  const response = await uninitializedApp.inject("/docs/json")
  expect(response.statusCode).toBe(200)
  type Operation = {
    responses: Record<string, unknown>
    security?: Record<string, unknown>[]
    parameters?: { name: string; in: string }[]
  }
  const spec = response.json<{ paths: Record<string, Record<string, Operation>> }>()
  for (const [method, path, status, administratorOnly] of routes) {
    const operation = spec.paths[path]?.[method.toLowerCase()]
    expect(operation, `${method} ${path}`).toBeDefined()
    expect(operation.responses[status]).toBeDefined()
    expect(operation.responses["401"]).toBeDefined()
    if (administratorOnly) expect(operation.responses["403"]).toBeDefined()
  }
  const filters = spec.paths[roomPath].get.parameters
  for (const name of ["buildingName", "floor", "minCapacity", "status", "page", "size"]) {
    expect(filters).toContainEqual(expect.objectContaining({ name, in: "query" }))
  }
})
