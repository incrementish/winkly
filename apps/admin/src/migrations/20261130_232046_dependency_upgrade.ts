import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE INDEX "public_rooms_locales_parent_id_idx" ON "public_rooms_locales" USING btree ("_parent_id");
  CREATE INDEX "legal_locales_parent_id_idx" ON "legal_locales" USING btree ("_parent_id");
  CREATE INDEX "_legal_v_locales_parent_id_idx" ON "_legal_v_locales" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "public_rooms_locales_parent_id_idx";
  DROP INDEX "legal_locales_parent_id_idx";
  DROP INDEX "_legal_v_locales_parent_id_idx";`)
}
