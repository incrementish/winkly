import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "member_message_reports" ADD COLUMN "reporter_tag" varchar;
  CREATE INDEX "member_message_reports_reporter_tag_idx" ON "member_message_reports" USING btree ("reporter_tag");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "member_message_reports_reporter_tag_idx";
  ALTER TABLE "member_message_reports" DROP COLUMN "reporter_tag";`)
}
