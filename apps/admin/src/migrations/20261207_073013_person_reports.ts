import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_person_reports_reason" AS ENUM('spam', 'harassment', 'sexual', 'illegal', 'other');
  CREATE TYPE "public"."enum_person_reports_status" AS ENUM('open', 'dismissed', 'actioned');
  CREATE TABLE "person_reports" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"reporter" varchar NOT NULL,
  	"target" varchar NOT NULL,
  	"target_member" numeric,
  	"nickname" varchar NOT NULL,
  	"reason" "enum_person_reports_reason" NOT NULL,
  	"note" varchar,
  	"status" "enum_person_reports_status" DEFAULT 'open' NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "person_reports_id" integer;
  CREATE UNIQUE INDEX "person_reports_key_idx" ON "person_reports" USING btree ("key");
  CREATE INDEX "person_reports_expires_at_idx" ON "person_reports" USING btree ("expires_at");
  CREATE INDEX "person_reports_updated_at_idx" ON "person_reports" USING btree ("updated_at");
  CREATE INDEX "person_reports_created_at_idx" ON "person_reports" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_person_reports_fk" FOREIGN KEY ("person_reports_id") REFERENCES "public"."person_reports"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_person_reports_id_idx" ON "payload_locked_documents_rels" USING btree ("person_reports_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_person_reports_fk";
  DROP INDEX "payload_locked_documents_rels_person_reports_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "person_reports_id";
  DROP TABLE "person_reports";
  DROP TYPE "public"."enum_person_reports_reason";
  DROP TYPE "public"."enum_person_reports_status";`)
}
