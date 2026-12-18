import type { MigrationInterface, QueryRunner } from "typeorm"

export class CreateRooms1797091201000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const whitespace = String.raw`U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'`

    await queryRunner.query(`
      ALTER TABLE "user" ADD COLUMN role varchar(20) NOT NULL DEFAULT 'MEMBER'
        CONSTRAINT user_role_check CHECK (role IN ('MEMBER', 'ADMIN'));

      CREATE TABLE rooms (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(100) NOT NULL,
        building_name varchar(100) NOT NULL,
        floor integer NOT NULL CONSTRAINT rooms_floor_check CHECK (floor <> 0),
        capacity integer NOT NULL CONSTRAINT rooms_capacity_check CHECK (capacity >= 1),
        description varchar(500),
        status varchar(20) NOT NULL DEFAULT 'INACTIVE',
        deactivation_reason varchar(500),
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        deleted_at timestamptz,
        CONSTRAINT rooms_name_check CHECK (name <> '' AND name = btrim(name, ${whitespace})),
        CONSTRAINT rooms_building_name_check CHECK (
          building_name <> '' AND building_name = btrim(building_name, ${whitespace})
        ),
        CONSTRAINT rooms_status_check CHECK (status IN ('ACTIVE', 'INACTIVE')),
        CONSTRAINT rooms_active_reason_check CHECK (status <> 'ACTIVE' OR deactivation_reason IS NULL)
      );

      CREATE UNIQUE INDEX rooms_live_name_unique ON rooms (
        translate(building_name, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz') COLLATE "C",
        floor,
        translate(name, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz') COLLATE "C"
      ) WHERE deleted_at IS NULL;

      CREATE INDEX rooms_live_order ON rooms (building_name, floor, name) WHERE deleted_at IS NULL;
      CREATE INDEX rooms_deleted_order ON rooms (deleted_at DESC, id) WHERE deleted_at IS NOT NULL;
    `)
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE rooms; ALTER TABLE "user" DROP COLUMN role')
  }
}
