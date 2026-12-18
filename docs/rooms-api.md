# Meeting Room API Design

This document describes the meeting room API contract agreed before implementation. See the [glossary](../GLOSSARY.md) for domain terms.

## Scope of common rules

Common naming, error response, input validation, and pagination rules apply where relevant to APIs developed in this project, including health, meeting room, and future reservation APIs. Authentication APIs provided by Better Auth follow its own contract.

### Health check target contract

A successful `GET /health` retains a `200` response and the following body.

```json
{
  "status": "ok"
}
```

A failed check returns `503` with only `code` and `message` in the body.

```json
{
  "code": "SERVICE_UNAVAILABLE",
  "message": "The service is unavailable."
}
```

Update the `GET /health` OpenAPI specification and tests when implementing the error response.

## Implementation order

Implement the nine meeting room APIs first. In this phase deletion uses only meeting room data and records the deletion time through soft deletion. Add reservation tables and reservation checks when introducing the reservation domain.

The same change that introduces the reservation domain must reject deletion of a room with an ongoing or scheduled reservation with `409` and `ROOM_HAS_RESERVATIONS`. It must also include a PostgreSQL integration test for concurrent reservation creation and deletion of the same room.

Scheduled reservations display the current room name and location and indicate when either differs from its value at reservation creation.

## Routes and permissions

| Operation          | Method and route                  | Permission     | Success status |
| ------------------ | --------------------------------- | -------------- | -------------- |
| List rooms         | `GET /api/rooms`                  | Signed-in user | `200`          |
| Room details       | `GET /api/rooms/{id}`             | Signed-in user | `200`          |
| Create room        | `POST /api/rooms`                 | Administrator  | `201`          |
| Update room        | `PATCH /api/rooms/{id}`           | Administrator  | `200`          |
| Activate room      | `POST /api/rooms/{id}/activate`   | Administrator  | `200`          |
| Deactivate room    | `POST /api/rooms/{id}/deactivate` | Administrator  | `200`          |
| Delete room        | `DELETE /api/rooms/{id}`          | Administrator  | `204`          |
| List deleted rooms | `GET /api/rooms/deleted`          | Administrator  | `200`          |
| Restore room       | `POST /api/rooms/{id}/restore`    | Administrator  | `200`          |

All room APIs authenticate using the existing session. On every administrator-only request, use the session user ID to read the current `user.role` from the database and verify that it is `ADMIN`. Role changes apply starting with the next request after the database commit.

A request without a valid session returns `401` and `UNAUTHORIZED`. A signed-in user without administrator privileges calling an administrator-only API receives `403` and `FORBIDDEN`.

On all routes containing `{id}`, the ID must be a UUID. Invalid format returns `400` and `VALIDATION_ERROR` with `id` as the `details` item's `field`. A valid UUID with no matching room returns `404` and `ROOM_NOT_FOUND`.

## Meeting room response object

Each item in the regular list and the detail, create, update, activate, deactivate, and restore responses use the same room object.

| Field                | Value                                             |
| -------------------- | ------------------------------------------------- |
| `id`                 | UUID string                                       |
| `name`               | Meeting room name                                 |
| `buildingName`       | Building name                                     |
| `floor`              | Integer floor number                              |
| `capacity`           | Integer capacity                                  |
| `description`        | Description string, or `null` when absent         |
| `status`             | `ACTIVE` or `INACTIVE`                            |
| `deactivationReason` | Deactivation reason string, or `null` when absent |
| `createdAt`          | Creation time                                     |
| `updatedAt`          | Modification time                                 |

Only items in the deleted room list include `deletedAt`, the deletion time. All timestamps are ISO 8601 UTC strings.

The following is an example of an inactive room.

```json
{
  "id": "458839bc-a749-4e81-8d71-0c6445528630",
  "name": "Room A",
  "buildingName": "Main building",
  "floor": 2,
  "capacity": 8,
  "description": null,
  "status": "INACTIVE",
  "deactivationReason": null,
  "createdAt": "2026-12-15T01:00:00Z",
  "updatedAt": "2026-12-15T01:00:00Z"
}
```

## Retrieval

The regular list and detail endpoint cover non-deleted rooms. Both active and inactive rooms can be viewed with their status and any deactivation reason.

Detail, update, activation, and deactivation requests for a deleted room return `404` and `ROOM_NOT_FOUND`. Administrators can view it in the deleted list. Repeated deletion and restoration follow their respective operation rules.

- The regular list sorts building name, floor number, and room name in ascending order. It returns rooms matching all specified building name (`buildingName`), floor (`floor`), minimum capacity (`minCapacity`), and status filters. Without filters, all non-deleted rooms are included.
- Administrators can view deleted rooms in a separate list ordered by most recently deleted first.
- Both lists default `page` to 1 and accept positive integers safely representable in JavaScript, from 1 through 9,007,199,254,740,991, so the requested number can be returned accurately. `size` is an integer from 1 through 100, defaulting to 20. The response includes `items`, `page`, `size`, `totalElements`, and `totalPages`. A request beyond the last page returns `200`, an empty `items` array, the requested page, and the actual totals.

## Creation and update

- Creation requires `name`, `buildingName`, `floor`, and `capacity`. `description` is optional. A new room starts inactive (`INACTIVE`) and accepts new reservations after activation.
- Room and building names must contain 1–100 characters after trimming surrounding whitespace. Internal whitespace and English letter case are preserved in storage and responses.
- Duplicate-name checks for creation, update, and restoration and the `buildingName` filter use the same comparison rule. Trim surrounding whitespace and compare the full strings while ignoring only ASCII English letter case. A non-deleted room cannot have the same name at the same building and floor as another non-deleted room.
- `floor` in creation and update bodies and list filters must be an integer from `-2147483648` through `2147483647`, excluding `0`. Underground floors are negative and above-ground floors are positive. Body `capacity` and filter `minCapacity` must be integers from `1` through `2147483647`.
- Floor and capacity ranges follow the database storage type. Non-integers or out-of-range values return `400` and `VALIDATION_ERROR`, with the field error in `details`. `page` and `size` follow the pagination rules above.
- Description and deactivation reason allow up to 500 characters each. An empty string for either becomes `null`. Exceeding the length limit returns `400`.
- Room name, building name, description, deactivation reason, and the building name filter reject NUL (U+0000), which PostgreSQL strings cannot store.
- A `PATCH` must include at least one of `name`, `buildingName`, `floor`, `capacity`, and `description`. Omitted fields are preserved, and `description: null` clears the existing description.
- `PATCH` compares normalized inputs with actual stored values. If all values match, it returns `200` and the current room without updating the row or `updatedAt`. `updatedAt` changes only when a value actually changes.
- For a stored name `Room A`, sending `"room A"` changes the stored case and updates the value. Sending `" Room A "` yields the same trimmed value and preserves the object and `updatedAt`.
- When concurrent `PATCH` requests modify the same field of a room, the last value applied to the database wins. Each request updates only its specified fields, preserving other fields changed by concurrent requests.
- Unknown fields in creation or update bodies return `400`. An empty `PATCH` object also returns `400`.

Example `POST /api/rooms` body

```json
{
  "name": "Room A",
  "buildingName": "Main building",
  "floor": 2,
  "capacity": 8,
  "description": "Room for eight people"
}
```

The following `PATCH /api/rooms/{id}` changes the capacity and clears the existing description.

```json
{
  "capacity": 10,
  "description": null
}
```

## Status changes and restoration

Activation, deactivation, deletion, and restoration check the room's conditions and update associated values as one atomic operation.

- Activation allows new reservations and clears the previous deactivation reason. Deactivation preserves existing reservations and blocks new ones.
- `deactivationReason` is optional in a deactivation request. Supplying a different reason for an already inactive room changes the reason while preserving the status. Omitting it preserves the existing value. `null` or a string empty after trimming surrounding whitespace clears it.
- Repeating an identical activation or deactivation request returns `200` and preserves status, reason, and modification time.
- Deletion removes a room from the list while retaining its record. Once the reservation domain is introduced, deletion is rejected if any reservation is ongoing or scheduled. Past reservations and the room name and location at reservation creation remain available.
- A deleted room's name can be reused at the same location. Restoration is rejected if a non-deleted room with the same name exists at that location. Restoration returns the room to `INACTIVE` and clears its previous deactivation reason.
- Repeated deletion of a deleted room returns `204`. Restoring a non-deleted room returns `200` and the current object regardless of deletion history. Both preserve existing records, including status, reason, and modification time. A nonexistent deletion or restoration target returns `404`.

## Error responses

Meeting room API errors contain string fields `code` and `message`. All detectable field errors from path parameters, query parameters, and request bodies are included in one `details` array. Each item contains string fields `field` and `message`. For a whole-body error such as an empty `PATCH` object, malformed JSON, or a missing required body, detectable path and query field errors are returned first as `VALIDATION_ERROR`. If there are no such field errors, return only `INVALID_REQUEST` and `message`.

An unknown query parameter returns `400` and `VALIDATION_ERROR`. Its `details` item uses the actual supplied key as `field`.

Repeating a scalar query parameter returns `400` and `VALIDATION_ERROR`, even if the values are identical. Its `details` item uses the repeated key as `field`.

Requests matching a meeting room route are checked in the following order. Authentication and route authorization are checked before malformed JSON is handled.

1. Return `401` if there is no valid session.
2. Return `403` if the requester lacks administrator privileges for an administrator-only API.
3. Return `400` if JSON parsing or input validation fails.
4. Return `404` if the room cannot be found.
5. Return `409` for a business rule conflict such as a duplicate name.

| HTTP status | `code`                  | Condition                                                                                               |
| ----------- | ----------------------- | ------------------------------------------------------------------------------------------------------- |
| `400`       | `VALIDATION_ERROR`      | An input field failed validation.                                                                       |
| `400`       | `INVALID_REQUEST`       | The whole body is invalid, such as an empty update, malformed JSON, or missing required body.           |
| `401`       | `UNAUTHORIZED`          | Authentication is required.                                                                             |
| `403`       | `FORBIDDEN`             | The operation requires administrator privileges.                                                        |
| `404`       | `ROOM_NOT_FOUND`        | The requested room was not found.                                                                       |
| `409`       | `ROOM_NAME_CONFLICT`    | Another non-deleted room has the same name at the same location.                                        |
| `409`       | `ROOM_HAS_RESERVATIONS` | After the reservation domain is introduced, deletion is blocked by an ongoing or scheduled reservation. |
| `500`       | `INTERNAL_ERROR`        | A server error occurred while processing the request.                                                   |

Example response when both floor and capacity fail validation

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Please check the input.",
  "details": [
    { "field": "floor", "message": "Floor must be a nonzero integer." },
    { "field": "capacity", "message": "Capacity must be an integer of at least 1." }
  ]
}
```

Example `400` response to `GET /api/rooms?floor=0&minCapcity=8`

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Please check the input.",
  "details": [
    { "field": "floor", "message": "Floor must be a nonzero integer." },
    { "field": "minCapcity", "message": "This query parameter is not allowed." }
  ]
}
```

Both `GET /api/rooms?floor=2&floor=3` and `GET /api/rooms?floor=2&floor=2` return the following `400` response.

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Please check the input.",
  "details": [{ "field": "floor", "message": "Floor may be specified only once." }]
}
```

Example response to an empty `PATCH` object

```json
{
  "code": "INVALID_REQUEST",
  "message": "Provide at least one field to update."
}
```

Example response when a room to delete cannot be found

```json
{
  "code": "ROOM_NOT_FOUND",
  "message": "Room not found."
}
```
