# Meeting Room Schema Design

Meeting rooms are stored in the `rooms` table. Building name and floor are stored directly in each room row.

| Column                | Type           | Nullable | Default             | Purpose and constraints                                                  |
| --------------------- | -------------- | -------- | ------------------- | ------------------------------------------------------------------------ |
| `id`                  | `UUID`         | No       | `gen_random_uuid()` | Meeting room identifier. Primary key                                     |
| `name`                | `VARCHAR(100)` | No       | None                | Meeting room name. Cannot be empty after trimming surrounding whitespace |
| `building_name`       | `VARCHAR(100)` | No       | None                | Building name. Cannot be empty after trimming surrounding whitespace     |
| `floor`               | `INTEGER`      | No       | None                | Floor number. `floor <> 0`                                               |
| `capacity`            | `INTEGER`      | No       | None                | Capacity. `capacity >= 1`                                                |
| `description`         | `VARCHAR(500)` | Yes      | None                | Meeting room description                                                 |
| `status`              | `VARCHAR(20)`  | No       | `'INACTIVE'`        | Operating status. `ACTIVE` or `INACTIVE`                                 |
| `deactivation_reason` | `VARCHAR(500)` | Yes      | None                | Deactivation reason                                                      |
| `created_at`          | `TIMESTAMPTZ`  | No       | `NOW()`             | Creation time                                                            |
| `updated_at`          | `TIMESTAMPTZ`  | No       | `NOW()`             | Modification time                                                        |
| `deleted_at`          | `TIMESTAMPTZ`  | Yes      | None                | Deletion time                                                            |

`INTEGER` stores values from `-2147483648` through `2147483647`. `floor` excludes `0` within that range and `capacity` ranges from `1` through `2147483647`. No separate business upper limit applies to floors or capacity.

A `CHECK` applies to `status` and `deactivation_reason`. Only `ACTIVE` and `INACTIVE` are allowed, and `deactivation_reason` must be `NULL` when the status is `ACTIVE`.

## Meeting room name uniqueness

A partial unique index on building name, floor, and name applies to active and inactive rooms where `deleted_at IS NULL`. Building names and room names are stored with surrounding whitespace removed, preserving internal whitespace and English letter case. The index compares entire strings while ignoring only ASCII English letter case. Once a room is deleted, its name can be reused at the same location.

Creation, update, and restoration are attempted without a separate duplicate-name lookup. Only a uniqueness violation of this index is translated to `409` and `ROOM_NAME_CONFLICT`.

## List indexes

Partial B-tree indexes support each list's default ordering.

| List                      | Index columns and order        | Rows                     |
| ------------------------- | ------------------------------ | ------------------------ |
| Meeting room list         | `(building_name, floor, name)` | `deleted_at IS NULL`     |
| Deleted meeting room list | `(deleted_at DESC, id)`        | `deleted_at IS NOT NULL` |

When deletion times match, `id` fixes the order. There are four indexes in total, including the primary key and name uniqueness indexes. Additional indexes for status and capacity filters will be considered after measuring query costs.

## User role

Add a `role` column to the existing Better Auth `user` table.

| Column | Type          | Nullable | Default    | Constraint                            |
| ------ | ------------- | -------- | ---------- | ------------------------------------- |
| `role` | `VARCHAR(20)` | No       | `'MEMBER'` | `CHECK (role IN ('MEMBER', 'ADMIN'))` |

Existing and new users default to `MEMBER`. Signup requests cannot specify `role`. Operations staff grant or revoke administrator privileges through the database or an operations script.

See the [meeting room API design](rooms-api.md) for API input and output contracts.
