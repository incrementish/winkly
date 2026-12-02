import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_follows_fk";
  
  DROP INDEX "payload_locked_documents_rels_member_follows_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "member_follows_id";
  DROP TABLE "member_follows";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "member_follows" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"owner_id" integer NOT NULL,
  	"target_id" integer NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "member_follows_id" integer;
  ALTER TABLE "member_follows" ADD CONSTRAINT "member_follows_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_follows" ADD CONSTRAINT "member_follows_target_id_users_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "member_follows_key_idx" ON "member_follows" USING btree ("key");
  CREATE INDEX "member_follows_owner_idx" ON "member_follows" USING btree ("owner_id");
  CREATE INDEX "member_follows_target_idx" ON "member_follows" USING btree ("target_id");
  CREATE INDEX "member_follows_updated_at_idx" ON "member_follows" USING btree ("updated_at");
  CREATE INDEX "member_follows_created_at_idx" ON "member_follows" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_follows_fk" FOREIGN KEY ("member_follows_id") REFERENCES "public"."member_follows"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_member_follows_id_idx" ON "payload_locked_documents_rels" USING btree ("member_follows_id");`)
}
