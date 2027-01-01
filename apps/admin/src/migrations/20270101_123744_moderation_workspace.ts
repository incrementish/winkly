import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "reports" ADD COLUMN "ban_id" numeric;
  ALTER TABLE "reports" ADD COLUMN "visibility_at_report" varchar;
  ALTER TABLE "person_reports" ADD COLUMN "ban_id" numeric;
  ALTER TABLE "member_message_reports" ADD COLUMN "ban_id" numeric;
  ALTER TABLE "member_message_reports" ADD COLUMN "review_status" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "reports" DROP COLUMN "ban_id";
  ALTER TABLE "reports" DROP COLUMN "visibility_at_report";
  ALTER TABLE "person_reports" DROP COLUMN "ban_id";
  ALTER TABLE "member_message_reports" DROP COLUMN "ban_id";
  ALTER TABLE "member_message_reports" DROP COLUMN "review_status";`)
}
