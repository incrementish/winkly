import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_member_contacts_state" AS ENUM('pending', 'accepted', 'declined');
  CREATE TYPE "public"."enum_member_message_reports_reason" AS ENUM('spam', 'harassment', 'sexual', 'illegal', 'other');
  CREATE TABLE "users_texts" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer NOT NULL,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "text" varchar
  );

  CREATE TABLE "member_follows" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "owner_id" integer NOT NULL,
    "target_id" integer NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "member_introductions" (
    "id" serial PRIMARY KEY NOT NULL,
    "sender_id" integer NOT NULL,
    "sent_at" timestamp(3) with time zone NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "member_contacts" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "first_id" integer NOT NULL,
    "second_id" integer NOT NULL,
    "initiator_id" integer NOT NULL,
    "state" "enum_member_contacts_state" NOT NULL,
    "introduction" varchar,
    "introduced_at" timestamp(3) with time zone,
    "accepted_at" timestamp(3) with time zone,
    "introduction_expires_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "member_contacts_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "users_id" integer
  );

  CREATE TABLE "member_messages" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "contact_id" integer NOT NULL,
    "sender_id" integer NOT NULL,
    "recipient_id" integer NOT NULL,
    "text" varchar NOT NULL,
    "sent_at" timestamp(3) with time zone NOT NULL,
    "expires_at" timestamp(3) with time zone NOT NULL,
    "read_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "member_message_reports" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "reporter" numeric NOT NULL,
    "sender" numeric NOT NULL,
    "text" varchar NOT NULL,
    "sent_at" timestamp(3) with time zone NOT NULL,
    "reason" "enum_member_message_reports_reason" NOT NULL,
    "expires_at" timestamp(3) with time zone NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "users" ADD COLUMN "bio" varchar;
  ALTER TABLE "users" ADD COLUMN "city_region" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "member_follows_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "member_introductions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "member_contacts_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "member_messages_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "member_message_reports_id" integer;
  ALTER TABLE "users_texts" ADD CONSTRAINT "users_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "member_follows" ADD CONSTRAINT "member_follows_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_follows" ADD CONSTRAINT "member_follows_target_id_users_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_introductions" ADD CONSTRAINT "member_introductions_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_contacts" ADD CONSTRAINT "member_contacts_first_id_users_id_fk" FOREIGN KEY ("first_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_contacts" ADD CONSTRAINT "member_contacts_second_id_users_id_fk" FOREIGN KEY ("second_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_contacts" ADD CONSTRAINT "member_contacts_initiator_id_users_id_fk" FOREIGN KEY ("initiator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_contacts_rels" ADD CONSTRAINT "member_contacts_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."member_contacts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "member_contacts_rels" ADD CONSTRAINT "member_contacts_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "member_messages" ADD CONSTRAINT "member_messages_contact_id_member_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."member_contacts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_messages" ADD CONSTRAINT "member_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "member_messages" ADD CONSTRAINT "member_messages_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "users_texts_order_parent" ON "users_texts" USING btree ("order","parent_id");
  CREATE UNIQUE INDEX "member_follows_key_idx" ON "member_follows" USING btree ("key");
  CREATE INDEX "member_follows_owner_idx" ON "member_follows" USING btree ("owner_id");
  CREATE INDEX "member_follows_target_idx" ON "member_follows" USING btree ("target_id");
  CREATE INDEX "member_follows_updated_at_idx" ON "member_follows" USING btree ("updated_at");
  CREATE INDEX "member_follows_created_at_idx" ON "member_follows" USING btree ("created_at");
  CREATE INDEX "member_introductions_sender_idx" ON "member_introductions" USING btree ("sender_id");
  CREATE INDEX "member_introductions_sent_at_idx" ON "member_introductions" USING btree ("sent_at");
  CREATE INDEX "member_introductions_updated_at_idx" ON "member_introductions" USING btree ("updated_at");
  CREATE INDEX "member_introductions_created_at_idx" ON "member_introductions" USING btree ("created_at");
  CREATE UNIQUE INDEX "member_contacts_key_idx" ON "member_contacts" USING btree ("key");
  CREATE INDEX "member_contacts_first_idx" ON "member_contacts" USING btree ("first_id");
  CREATE INDEX "member_contacts_second_idx" ON "member_contacts" USING btree ("second_id");
  CREATE INDEX "member_contacts_initiator_idx" ON "member_contacts" USING btree ("initiator_id");
  CREATE INDEX "member_contacts_introduced_at_idx" ON "member_contacts" USING btree ("introduced_at");
  CREATE INDEX "member_contacts_introduction_expires_at_idx" ON "member_contacts" USING btree ("introduction_expires_at");
  CREATE INDEX "member_contacts_updated_at_idx" ON "member_contacts" USING btree ("updated_at");
  CREATE INDEX "member_contacts_created_at_idx" ON "member_contacts" USING btree ("created_at");
  CREATE INDEX "member_contacts_rels_order_idx" ON "member_contacts_rels" USING btree ("order");
  CREATE INDEX "member_contacts_rels_parent_idx" ON "member_contacts_rels" USING btree ("parent_id");
  CREATE INDEX "member_contacts_rels_path_idx" ON "member_contacts_rels" USING btree ("path");
  CREATE INDEX "member_contacts_rels_users_id_idx" ON "member_contacts_rels" USING btree ("users_id");
  CREATE UNIQUE INDEX "member_messages_key_idx" ON "member_messages" USING btree ("key");
  CREATE INDEX "member_messages_contact_idx" ON "member_messages" USING btree ("contact_id");
  CREATE INDEX "member_messages_sender_idx" ON "member_messages" USING btree ("sender_id");
  CREATE INDEX "member_messages_recipient_idx" ON "member_messages" USING btree ("recipient_id");
  CREATE INDEX "member_messages_expires_at_idx" ON "member_messages" USING btree ("expires_at");
  CREATE INDEX "member_messages_updated_at_idx" ON "member_messages" USING btree ("updated_at");
  CREATE INDEX "member_messages_created_at_idx" ON "member_messages" USING btree ("created_at");
  CREATE UNIQUE INDEX "member_message_reports_key_idx" ON "member_message_reports" USING btree ("key");
  CREATE INDEX "member_message_reports_expires_at_idx" ON "member_message_reports" USING btree ("expires_at");
  CREATE INDEX "member_message_reports_updated_at_idx" ON "member_message_reports" USING btree ("updated_at");
  CREATE INDEX "member_message_reports_created_at_idx" ON "member_message_reports" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_follows_fk" FOREIGN KEY ("member_follows_id") REFERENCES "public"."member_follows"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_introductions_fk" FOREIGN KEY ("member_introductions_id") REFERENCES "public"."member_introductions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_contacts_fk" FOREIGN KEY ("member_contacts_id") REFERENCES "public"."member_contacts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_messages_fk" FOREIGN KEY ("member_messages_id") REFERENCES "public"."member_messages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_message_reports_fk" FOREIGN KEY ("member_message_reports_id") REFERENCES "public"."member_message_reports"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_member_follows_id_idx" ON "payload_locked_documents_rels" USING btree ("member_follows_id");
  CREATE INDEX "payload_locked_documents_rels_member_introductions_id_idx" ON "payload_locked_documents_rels" USING btree ("member_introductions_id");
  CREATE INDEX "payload_locked_documents_rels_member_contacts_id_idx" ON "payload_locked_documents_rels" USING btree ("member_contacts_id");
  CREATE INDEX "payload_locked_documents_rels_member_messages_id_idx" ON "payload_locked_documents_rels" USING btree ("member_messages_id");
  CREATE INDEX "payload_locked_documents_rels_member_message_reports_id_idx" ON "payload_locked_documents_rels" USING btree ("member_message_reports_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "member_follows" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "member_introductions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "member_contacts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "member_contacts_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "member_messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "member_message_reports" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "users_texts" CASCADE;
  DROP TABLE "member_follows" CASCADE;
  DROP TABLE "member_introductions" CASCADE;
  DROP TABLE "member_contacts" CASCADE;
  DROP TABLE "member_contacts_rels" CASCADE;
  DROP TABLE "member_messages" CASCADE;
  DROP TABLE "member_message_reports" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_follows_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_introductions_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_contacts_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_messages_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_message_reports_fk";

  DROP INDEX "payload_locked_documents_rels_member_follows_id_idx";
  DROP INDEX "payload_locked_documents_rels_member_introductions_id_idx";
  DROP INDEX "payload_locked_documents_rels_member_contacts_id_idx";
  DROP INDEX "payload_locked_documents_rels_member_messages_id_idx";
  DROP INDEX "payload_locked_documents_rels_member_message_reports_id_idx";
  ALTER TABLE "users" DROP COLUMN "bio";
  ALTER TABLE "users" DROP COLUMN "city_region";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "member_follows_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "member_introductions_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "member_contacts_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "member_messages_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "member_message_reports_id";
  DROP TYPE "public"."enum_member_contacts_state";
  DROP TYPE "public"."enum_member_message_reports_reason";`)
}
