import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "bans" ALTER COLUMN "identifier_hash" DROP NOT NULL;
  ALTER TABLE "bans" ADD COLUMN "member_id" numeric;
  CREATE UNIQUE INDEX "bans_member_id_idx" ON "bans" USING btree ("member_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "bans_member_id_idx";
  ALTER TABLE "bans" ALTER COLUMN "identifier_hash" SET NOT NULL;
  ALTER TABLE "bans" DROP COLUMN "member_id";`)
}
