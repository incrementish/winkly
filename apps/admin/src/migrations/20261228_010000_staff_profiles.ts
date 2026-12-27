import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE "staff_profiles" (
      "id" serial PRIMARY KEY NOT NULL,
      "staff_id" integer NOT NULL,
      "bio" varchar,
      "city_region" varchar,
      "country" varchar,
      "gallery_revision" varchar,
      "gallery" jsonb,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE TABLE "staff_profiles_texts" (
      "id" serial PRIMARY KEY NOT NULL,
      "order" integer NOT NULL,
      "parent_id" integer NOT NULL,
      "path" varchar NOT NULL,
      "text" varchar
    );
    ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_staff_id_admins_id_fk"
      FOREIGN KEY ("staff_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "staff_profiles_texts" ADD CONSTRAINT "staff_profiles_texts_parent_fk"
      FOREIGN KEY ("parent_id") REFERENCES "public"."staff_profiles"("id") ON DELETE cascade ON UPDATE no action;
    CREATE UNIQUE INDEX "staff_profiles_staff_idx" ON "staff_profiles" USING btree ("staff_id");
    CREATE INDEX "staff_profiles_updated_at_idx" ON "staff_profiles" USING btree ("updated_at");
    CREATE INDEX "staff_profiles_created_at_idx" ON "staff_profiles" USING btree ("created_at");
    CREATE INDEX "staff_profiles_texts_order_idx" ON "staff_profiles_texts" USING btree ("order");
    CREATE INDEX "staff_profiles_texts_parent_idx" ON "staff_profiles_texts" USING btree ("parent_id");
    CREATE INDEX "staff_profiles_texts_path_idx" ON "staff_profiles_texts" USING btree ("path");
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "staff_profiles_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_staff_profiles_fk"
      FOREIGN KEY ("staff_profiles_id") REFERENCES "public"."staff_profiles"("id") ON DELETE cascade ON UPDATE no action;
    CREATE INDEX "payload_locked_documents_rels_staff_profiles_id_idx"
      ON "payload_locked_documents_rels" USING btree ("staff_profiles_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "staff_profiles_id";
    DROP TABLE "staff_profiles_texts";
    DROP TABLE "staff_profiles";
  `)
}
