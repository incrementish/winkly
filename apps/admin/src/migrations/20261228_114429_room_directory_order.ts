import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

const regions = ['sjaelland', 'fyn', 'jylland', 'bornholm']
const ages = ['all-ages', '18-25', '26-35', '36-49', '50-64', '65-plus']
const rooms: Record<string, string[]> = {
  men: [...ages.map((id) => `men-${id}`), ...regions.map((id) => `men-${id}`)],
  women: [...ages.map((id) => `women-${id}`), ...regions.map((id) => `women-${id}`)],
  trans: [
    'trans-men',
    'trans-women',
    'non-binary',
    'trans-dating',
    'trans-lounge',
    'trans-support',
    ...regions.map((id) => `trans-${id}`),
  ],
  dating: [
    'singles',
    'flirting',
    'casual-dating',
    'serious-dating',
    'dating-over-30',
    'dating-over-50',
    ...regions.map((id) => `dating-${id}`),
  ],
  casual: [
    'lounge',
    'casual-connections',
    'creative',
    'coffee-chat',
    'friendship',
    'music',
    'movies',
    'gaming',
    'food',
    'night-owls',
  ],
  naughty: [
    'sex-and-intimacy',
    'desires',
    'kink',
    'swingers',
    'after-dark',
    'desire',
    'fetishes',
    'roleplay',
    'toys',
    'dirty-talk',
  ],
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "public_rooms" ADD COLUMN "is_region" boolean DEFAULT false;
    ALTER TABLE "public_rooms" ADD COLUMN "display_order" numeric;
  `)
  const defaults = Object.entries(rooms).flatMap(([category, slugs]) =>
    slugs.map((slug, index) => ({
      slug,
      category,
      position: index + 1,
      is_region: ['men', 'women', 'trans', 'dating'].includes(category) && index >= 6,
    })),
  )
  await db.execute(sql`
    UPDATE "public_rooms" AS room
    SET "display_order" = defaults.position, "is_region" = defaults.is_region
    FROM json_to_recordset(${JSON.stringify(defaults)}::json)
      AS defaults(slug text, category text, position integer, is_region boolean)
    WHERE room.slug = defaults.slug AND room.category::text = defaults.category;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "public_rooms" DROP COLUMN "is_region";
    ALTER TABLE "public_rooms" DROP COLUMN "display_order";
  `)
}
