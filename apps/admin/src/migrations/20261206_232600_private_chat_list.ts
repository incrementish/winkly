import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "member_contacts" ADD COLUMN "hidden_from" jsonb;
    ALTER TABLE "member_contacts" ADD COLUMN "message_activity_at" timestamp(3) with time zone;
    UPDATE "member_contacts" SET "message_activity_at" = "updated_at" WHERE "introduced_at" IS NOT NULL;
    CREATE INDEX "member_contacts_message_activity_at_idx" ON "member_contacts" USING btree ("message_activity_at");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX "member_contacts_message_activity_at_idx";
    ALTER TABLE "member_contacts" DROP COLUMN "hidden_from";
    ALTER TABLE "member_contacts" DROP COLUMN "message_activity_at";`)
}
