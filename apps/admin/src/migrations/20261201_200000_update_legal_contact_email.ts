import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "legal"
    SET "contact_email" = 'incrementish@gmail.com'
    WHERE "contact_email" = 'draxxdk@gmail.com';
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "legal"
    SET "contact_email" = 'draxxdk@gmail.com'
    WHERE "contact_email" = 'incrementish@gmail.com';
  `)
}
