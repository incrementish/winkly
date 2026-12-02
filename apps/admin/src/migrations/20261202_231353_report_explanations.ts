import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_reports_notes_reason" AS ENUM('spam', 'harassment', 'sexual', 'illegal', 'other');
  CREATE TABLE "reports_notes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"reason" "enum_reports_notes_reason" NOT NULL,
  	"note" varchar NOT NULL
  );
  
  ALTER TABLE "member_message_reports" ADD COLUMN "note" varchar;
  ALTER TABLE "reports_notes" ADD CONSTRAINT "reports_notes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "reports_notes_order_idx" ON "reports_notes" USING btree ("_order");
  CREATE INDEX "reports_notes_parent_id_idx" ON "reports_notes" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "reports_notes" CASCADE;
  ALTER TABLE "member_message_reports" DROP COLUMN "note";
  DROP TYPE "public"."enum_reports_notes_reason";`)
}
