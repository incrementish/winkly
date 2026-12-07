import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "person_reports" ALTER COLUMN "expires_at" DROP NOT NULL;
    CREATE INDEX "person_reports_reporter_idx" ON "person_reports" USING btree ("reporter");
    UPDATE "legal_privacy_sections" SET "items" = replace("items",
      'Authorized moderators can review them for 30 days. Reporting also blocks the person.',
      'Authorized moderators can review them until the reporter withdraws them. Reporting also blocks the person until withdrawal.')
      WHERE "_locale" = 'en';
    UPDATE "legal_privacy_sections" SET "items" = replace("items",
      'Autoriserede moderatorer kan gennemgå dem i 30 dage. Anmeldelsen blokerer også personen.',
      'Autoriserede moderatorer kan gennemgå dem, indtil anmelderen trækker dem tilbage. Anmeldelsen blokerer også personen indtil tilbagetrækningen.')
      WHERE "_locale" = 'da';
    UPDATE "legal_privacy_sections" SET "items" = replace("items",
      'Berechtigte Moderatoren können sie 30 Tage lang prüfen. Die Meldung blockiert auch die Person.',
      'Berechtigte Moderatoren können sie prüfen, bis die meldende Person sie zurückzieht. Die Meldung blockiert die Person bis zur Rücknahme.')
      WHERE "_locale" = 'de';
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "person_reports" SET "expires_at" = "created_at" + interval '30 days'
    WHERE "expires_at" IS NULL;
    ALTER TABLE "person_reports" ALTER COLUMN "expires_at" SET NOT NULL;
    DROP INDEX "person_reports_reporter_idx";
    UPDATE "legal_privacy_sections" SET "items" = replace("items",
      'Authorized moderators can review them until the reporter withdraws them. Reporting also blocks the person until withdrawal.',
      'Authorized moderators can review them for 30 days. Reporting also blocks the person.')
      WHERE "_locale" = 'en';
    UPDATE "legal_privacy_sections" SET "items" = replace("items",
      'Autoriserede moderatorer kan gennemgå dem, indtil anmelderen trækker dem tilbage. Anmeldelsen blokerer også personen indtil tilbagetrækningen.',
      'Autoriserede moderatorer kan gennemgå dem i 30 dage. Anmeldelsen blokerer også personen.')
      WHERE "_locale" = 'da';
    UPDATE "legal_privacy_sections" SET "items" = replace("items",
      'Berechtigte Moderatoren können sie prüfen, bis die meldende Person sie zurückzieht. Die Meldung blockiert die Person bis zur Rücknahme.',
      'Berechtigte Moderatoren können sie 30 Tage lang prüfen. Die Meldung blockiert auch die Person.')
      WHERE "_locale" = 'de';
  `)
}
