import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "users" ADD COLUMN "country" varchar;
    CREATE TABLE "profile_galleries" (
      "id" serial PRIMARY KEY NOT NULL,
      "owner_id" integer NOT NULL,
      "revision" varchar NOT NULL,
      "images" jsonb NOT NULL,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    ALTER TABLE "profile_galleries" ADD CONSTRAINT "profile_galleries_owner_id_users_id_fk"
      FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
    CREATE UNIQUE INDEX "profile_galleries_owner_idx" ON "profile_galleries" USING btree ("owner_id");
    CREATE INDEX "profile_galleries_updated_at_idx" ON "profile_galleries" USING btree ("updated_at");
    CREATE INDEX "profile_galleries_created_at_idx" ON "profile_galleries" USING btree ("created_at");
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "profile_galleries_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_profile_galleries_fk"
      FOREIGN KEY ("profile_galleries_id") REFERENCES "public"."profile_galleries"("id") ON DELETE cascade ON UPDATE no action;
    CREATE INDEX "payload_locked_documents_rels_profile_galleries_id_idx"
      ON "payload_locked_documents_rels" USING btree ("profile_galleries_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "profile_galleries_id";
    DROP TABLE "profile_galleries";
    ALTER TABLE "users" DROP COLUMN "country";
  `)
}
