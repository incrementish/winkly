import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_public_rooms_category" AS ENUM('casual', 'dating', 'naughty', 'men', 'women', 'trans');
  ALTER TABLE "public_rooms" ADD COLUMN "category" "enum_public_rooms_category" DEFAULT 'casual' NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "public_rooms" DROP COLUMN "category";
  DROP TYPE "public"."enum_public_rooms_category";`)
}
