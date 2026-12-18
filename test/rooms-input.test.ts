import { expect, test } from "vitest"
import { listFields, readFields, roomFields } from "../src/rooms/input"
import type { FieldError } from "../src/routes/errors"

test("room inputs trim edges while preserving display spelling and interior spacing", () => {
  const details: FieldError[] = []
  const normalized = readFields(roomFields, { name: " A  Room ", buildingName: " Main ", description: " \t " }, details)

  expect(details).toEqual([])
  expect(normalized).toEqual({ name: "A  Room", buildingName: "Main", description: null })
})

test("body and query room numbers enforce the same PostgreSQL integer boundaries", () => {
  const details: FieldError[] = []
  expect(readFields(roomFields, { floor: -2_147_483_648, capacity: 2_147_483_647 }, details)).toEqual({
    floor: -2_147_483_648,
    capacity: 2_147_483_647,
  })
  expect(
    readFields(listFields, { floor: "2147483647", minCapacity: "2147483647" }, details, { isQuery: true })
  ).toEqual({ floor: 2_147_483_647, minCapacity: 2_147_483_647 })
  expect(details).toEqual([])

  const bodyErrors: FieldError[] = []
  const queryErrors: FieldError[] = []
  expect(readFields(roomFields, { floor: -2_147_483_649, capacity: 2_147_483_648 }, bodyErrors)).toEqual({})
  expect(
    readFields(listFields, { floor: "-2147483649", minCapacity: "2147483648" }, queryErrors, { isQuery: true })
  ).toEqual({})
  expect(bodyErrors.map(({ field }) => field)).toEqual(["floor", "capacity"])
  expect(queryErrors.map(({ field }) => field)).toEqual(["floor", "minCapacity"])
})

test("query validation accumulates unknown, repeated and invalid scalar field errors", () => {
  const details: FieldError[] = []
  const normalized = readFields(
    listFields,
    { floor: ["2", "2"], minCapcity: "8", size: "101", status: "ACTIVE" },
    details,
    { isQuery: true }
  )

  expect(normalized).toEqual({ status: "ACTIVE" })
  expect(details.map(({ field }) => field)).toEqual(["floor", "minCapcity", "size"])
})
