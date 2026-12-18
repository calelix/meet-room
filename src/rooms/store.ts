import { QueryFailedError, type DataSource } from "typeorm"

export type RoomStatus = "ACTIVE" | "INACTIVE"

export type NewRoom = {
  name: string
  buildingName: string
  floor: number
  capacity: number
  description?: string | null
}

export type RoomFilters = {
  buildingName?: string
  floor?: number
  minCapacity?: number
  status?: RoomStatus
}

export type Room = Required<NewRoom> & {
  id: string
  status: RoomStatus
  deactivationReason: string | null
  createdAt: string
  updatedAt: string
}

export type DeletedRoom = Room & { deletedAt: string }

export type RoomPage<Item> = {
  items: Item[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export class RoomNameConflictError extends Error {}

type RoomRow = Omit<Room, "createdAt" | "updatedAt"> & {
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

type RoomChanges = Partial<Pick<RoomRow, keyof NewRoom | "status" | "deactivationReason" | "deletedAt">>

const roomColumns = `
  id, name, building_name AS "buildingName", floor, capacity, description, status,
  deactivation_reason AS "deactivationReason", created_at AS "createdAt",
  updated_at AS "updatedAt", deleted_at AS "deletedAt"
`

const changeColumns = {
  name: "name",
  buildingName: "building_name",
  floor: "floor",
  capacity: "capacity",
  description: "description",
  status: "status",
  deactivationReason: "deactivation_reason",
  deletedAt: "deleted_at",
} satisfies Record<keyof RoomChanges, string>

function toRoom({ createdAt, updatedAt, deletedAt, ...room }: RoomRow): Room {
  return { ...room, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() }
}

function toDeletedRoom(row: RoomRow & { deletedAt: Date }): DeletedRoom {
  return { ...toRoom(row), deletedAt: row.deletedAt.toISOString() }
}

function isNameConflict(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false
  const driverError = error.driverError as { code?: string; constraint?: string }
  return driverError.code === "23505" && driverError.constraint === "rooms_live_name_unique"
}

export function createRoomStore(dataSource: DataSource) {
  async function mutate(
    id: string,
    includeDeleted: boolean,
    getChanges: (row: RoomRow) => RoomChanges
  ): Promise<RoomRow | null> {
    try {
      return await dataSource.transaction("READ COMMITTED", async (manager) => {
        const [room] = await manager.query<RoomRow[]>(
          `SELECT ${roomColumns} FROM rooms WHERE id = $1 ${includeDeleted ? "" : "AND deleted_at IS NULL"} FOR UPDATE`,
          [id]
        )
        if (!room) return null

        const changes = getChanges(room)
        const keys = Object.keys(changes) as (keyof RoomChanges)[]
        const changedKeys = keys.filter((key) => changes[key] !== undefined && changes[key] !== room[key])
        if (changedKeys.length === 0) return room

        const assignments = changedKeys.map((key, i) => `${changeColumns[key]} = $${i + 2}`)
        const [updated] = await manager.query<RoomRow[]>(
          `WITH changed AS (
            UPDATE rooms SET ${assignments.join(", ")}, updated_at = clock_timestamp()
            WHERE id = $1 RETURNING *
          )
          SELECT ${roomColumns} FROM changed`,
          [id, ...changedKeys.map((key) => changes[key])]
        )
        return updated
      })
    } catch (error) {
      if (isNameConflict(error)) throw new RoomNameConflictError()
      throw error
    }
  }

  async function listRows<Row extends RoomRow>(
    where: string[],
    values: unknown[],
    order: string,
    page: number,
    size: number
  ): Promise<RoomPage<Row>> {
    return dataSource.transaction("REPEATABLE READ", async (manager) => {
      const criteria = where.join(" AND ")
      const [{ count }] = await manager.query<{ count: string }[]>(
        `SELECT count(*) FROM rooms WHERE ${criteria}`,
        values
      )
      const totalElements = Number(count)
      const totalPages = Math.ceil(totalElements / size)
      const items =
        page > totalPages
          ? []
          : await manager.query<Row[]>(
              `SELECT ${roomColumns} FROM rooms WHERE ${criteria}
                ORDER BY ${order} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
              [...values, size, ((BigInt(page) - 1n) * BigInt(size)).toString()]
            )
      return { items, page, size, totalElements, totalPages }
    })
  }

  return {
    async list(filters: RoomFilters, page: number, size: number): Promise<RoomPage<Room>> {
      const where = ["deleted_at IS NULL"]
      const values: unknown[] = []
      if (filters.buildingName !== undefined) {
        const parameter = `$${values.push(filters.buildingName)}`
        where.push(`
          translate(building_name, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz') COLLATE "C"
          = translate(${parameter}, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz') COLLATE "C"
        `)
      }
      if (filters.floor !== undefined) where.push(`floor = $${values.push(filters.floor)}`)
      if (filters.minCapacity !== undefined) where.push(`capacity >= $${values.push(filters.minCapacity)}`)
      if (filters.status !== undefined) where.push(`status = $${values.push(filters.status)}`)

      const result = await listRows(where, values, "building_name, floor, name", page, size)
      return { ...result, items: result.items.map(toRoom) }
    },

    async listDeleted(page: number, size: number): Promise<RoomPage<DeletedRoom>> {
      const result = await listRows<RoomRow & { deletedAt: Date }>(
        ["deleted_at IS NOT NULL"],
        [],
        "deleted_at DESC, id",
        page,
        size
      )
      return { ...result, items: result.items.map(toDeletedRoom) }
    },

    async find(id: string): Promise<Room | null> {
      const [row] = await dataSource.query<RoomRow[]>(
        `SELECT ${roomColumns} FROM rooms WHERE id = $1 AND deleted_at IS NULL`,
        [id]
      )
      return row ? toRoom(row) : null
    },

    async create({ name, buildingName, floor, capacity, description }: NewRoom): Promise<Room> {
      try {
        const [row] = await dataSource.query<RoomRow[]>(
          `INSERT INTO rooms (name, building_name, floor, capacity, description)
           VALUES ($1, $2, $3, $4, $5) RETURNING ${roomColumns}`,
          [name, buildingName, floor, capacity, description ?? null]
        )
        return toRoom(row)
      } catch (error) {
        if (isNameConflict(error)) throw new RoomNameConflictError()
        throw error
      }
    },

    async patch(id: string, input: Partial<NewRoom>): Promise<Room | null> {
      const row = await mutate(id, false, () => input)
      return row ? toRoom(row) : null
    },

    async activate(id: string): Promise<Room | null> {
      const row = await mutate(id, false, () => ({ status: "ACTIVE", deactivationReason: null }))
      return row ? toRoom(row) : null
    },

    async deactivate(id: string, deactivationReason?: string | null): Promise<Room | null> {
      const row = await mutate(id, false, () => ({ status: "INACTIVE", deactivationReason }))
      return row ? toRoom(row) : null
    },

    async remove(id: string): Promise<boolean> {
      const row = await mutate(id, true, (current) => (current.deletedAt ? {} : { deletedAt: new Date() }))
      return row !== null
    },

    async restore(id: string): Promise<Room | null> {
      const row = await mutate(id, true, (current) =>
        current.deletedAt ? { status: "INACTIVE", deactivationReason: null, deletedAt: null } : {}
      )
      return row ? toRoom(row) : null
    },

    async isAdmin(userId: string): Promise<boolean> {
      const [row] = await dataSource.query<{ role: string }[]>('SELECT role FROM "user" WHERE id = $1', [userId])
      return row?.role === "ADMIN"
    },
  }
}
