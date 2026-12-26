import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "member_messages" ALTER COLUMN "expires_at" DROP NOT NULL;
    ALTER TABLE "users" ADD COLUMN "message_retention" varchar DEFAULT 'never';
    ALTER TABLE "admins" ADD COLUMN "message_retention" varchar DEFAULT 'never';
    UPDATE "member_messages" SET "expires_at" = NULL WHERE "expires_at" > clock_timestamp();
    UPDATE "member_contacts" SET "introduction_expires_at" = NULL
      WHERE "introduction_expires_at" > clock_timestamp();
  `)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  throw new Error('Message retention cannot be rolled back without discarding permanent messages.')
}
