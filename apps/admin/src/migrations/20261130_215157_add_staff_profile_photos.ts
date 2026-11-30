import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "profile_photos" ALTER COLUMN "owner_id" DROP NOT NULL;
  ALTER TABLE "profile_photos" ADD COLUMN "staff_owner_id" integer;
  ALTER TABLE "profile_photos" ADD CONSTRAINT "profile_photos_staff_owner_id_admins_id_fk" FOREIGN KEY ("staff_owner_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "profile_photos_staff_owner_idx" ON "profile_photos" USING btree ("staff_owner_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "profile_photos" DROP CONSTRAINT "profile_photos_staff_owner_id_admins_id_fk";
  DROP INDEX "profile_photos_staff_owner_idx";
  ALTER TABLE "profile_photos" ALTER COLUMN "owner_id" SET NOT NULL;
  ALTER TABLE "profile_photos" DROP COLUMN "staff_owner_id";`)
}
