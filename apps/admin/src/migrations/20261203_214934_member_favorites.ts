import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "member_favorites" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"owner_id" integer NOT NULL,
  	"target_id" integer NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "member_favorites_id" integer;
  ALTER TABLE "member_favorites" ADD CONSTRAINT "member_favorites_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_favorites" ADD CONSTRAINT "member_favorites_target_id_users_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "member_favorites_key_idx" ON "member_favorites" USING btree ("key");
  CREATE INDEX "member_favorites_owner_idx" ON "member_favorites" USING btree ("owner_id");
  CREATE INDEX "member_favorites_target_idx" ON "member_favorites" USING btree ("target_id");
  CREATE INDEX "member_favorites_updated_at_idx" ON "member_favorites" USING btree ("updated_at");
  CREATE INDEX "member_favorites_created_at_idx" ON "member_favorites" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_favorites_fk" FOREIGN KEY ("member_favorites_id") REFERENCES "public"."member_favorites"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_member_favorites_id_idx" ON "payload_locked_documents_rels" USING btree ("member_favorites_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_favorites_fk";
  
  DROP INDEX "payload_locked_documents_rels_member_favorites_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "member_favorites_id";
  DROP TABLE "member_favorites";`)
}
