import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// [slug, English name, English description, German name, German description]
type Room = [string, string, string, string, string]

const regions = [
  ['sjaelland', 'Sjælland', 'Seeland'],
  ['fyn', 'Fyn', 'Fünen'],
  ['jylland', 'Jylland', 'Jütland'],
  ['bornholm', 'Bornholm', 'Bornholm'],
]

const ageGroups = [
  ['all-ages', 'All ages', 'Alle Altersgruppen'],
  ['18-25', '18–25', '18–25'],
  ['26-35', '26–35', '26–35'],
  ['36-49', '36–49', '36–49'],
  ['50-64', '50–64', '50–64'],
  ['65-plus', '65+', '65+'],
]

const seeking = [
  ['men', 'For men seeking men.', 'Für Männer, die Männer suchen.'],
  ['women', 'For women seeking women.', 'Für Frauen, die Frauen suchen.'],
]

const transEn = 'For trans and non-binary people and those interested in meeting them.'
const transDe = 'Für trans und nichtbinäre Menschen und alle, die sie kennenlernen möchten.'

export const GERMAN_ROOMS: Room[] = [
  ...seeking.flatMap(([category, en, de]) =>
    [...ageGroups, ...regions].map(([id, enName, deName]): Room => [
      `${category}-${id}`,
      enName,
      en,
      deName,
      de,
    ]),
  ),
  [
    'trans-men',
    'Trans men',
    'For trans men and people interested in meeting them.',
    'Trans Männer',
    'Für trans Männer und alle, die sie kennenlernen möchten.',
  ],
  [
    'trans-women',
    'Trans women',
    'For trans women and people interested in meeting them.',
    'Trans Frauen',
    'Für trans Frauen und alle, die sie kennenlernen möchten.',
  ],
  [
    'non-binary',
    'Non-binary',
    'For non-binary people and people interested in meeting them.',
    'Nichtbinär',
    'Für nichtbinäre Menschen und alle, die sie kennenlernen möchten.',
  ],
  [
    'trans-dating',
    'Dating',
    'For trans and non-binary people and those interested in dating them.',
    'Dating',
    'Für trans und nichtbinäre Menschen und alle, die sie daten möchten.',
  ],
  ['trans-lounge', 'Lounge', transEn, 'Lounge', transDe],
  ['trans-support', 'Support', transEn, 'Unterstützung', transDe],
  ...regions.map(([id, name, deName]): Room => [`trans-${id}`, name, transEn, deName, transDe]),

  ['lounge', 'Lounge', 'Say hello and meet people.', 'Lounge', 'Sag Hallo und lerne Leute kennen.'],
  [
    'casual-connections',
    'Meet People',
    'Chat without expectations.',
    'Leute treffen',
    'Chatte ganz ohne Erwartungen.',
  ],
  ['creative', 'Creative', "Share what you're making.", 'Kreativ', 'Zeig, woran du arbeitest.'],
  ['coffee-chat', 'Coffee Chat', 'Relax and chat.', 'Kaffeeklatsch', 'Entspann dich und chatte.'],
  ['friendship', 'Friendship', 'Make new friends.', 'Freundschaft', 'Finde neue Freunde.'],
  ['music', 'Music', "Share what you're listening to.", 'Musik', 'Teile, was du gerade hörst.'],
  [
    'movies',
    'Movies & TV',
    "Talk about what you're watching.",
    'Filme & Serien',
    'Sprich darüber, was du gerade schaust.',
  ],
  ['gaming', 'Gaming', 'Chat about games.', 'Gaming', 'Chatte über Spiele.'],
  [
    'food',
    'Food',
    'Share food and cooking ideas.',
    'Essen',
    'Teile Ideen rund ums Essen und Kochen.',
  ],
  [
    'night-owls',
    'Night Owls',
    'Chat late into the night.',
    'Nachteulen',
    'Chatte bis tief in die Nacht.',
  ],

  [
    'singles',
    'Singles',
    'Meet other singles and chat.',
    'Singles',
    'Lerne andere Singles kennen und chatte.',
  ],
  [
    'flirting',
    'Flirting',
    'Flirt and get to know people.',
    'Flirten',
    'Flirte und lerne Leute kennen.',
  ],
  [
    'casual-dating',
    'Casual Dating',
    'Meet people for casual dating.',
    'Lockeres Dating',
    'Lerne Leute für lockere Dates kennen.',
  ],
  [
    'serious-dating',
    'Serious Dating',
    'Meet people looking for a relationship.',
    'Ernsthaftes Dating',
    'Lerne Leute kennen, die eine Beziehung suchen.',
  ],
  [
    'dating-over-30',
    '30+',
    'Dating and chat for adults 30 and over.',
    '30+',
    'Dating und Chat für Erwachsene ab 30.',
  ],
  [
    'dating-over-50',
    '50+',
    'Dating and chat for adults 50 and over.',
    '50+',
    'Dating und Chat für Erwachsene ab 50.',
  ],
  ...regions.map(([id, name, deName]): Room => [
    `dating-${id}`,
    name,
    `Meet people in ${name}.`,
    deName,
    `Lerne Leute aus ${deName} kennen.`,
  ]),

  [
    'sex-and-intimacy',
    'Naughty Chat',
    'Chat about sex and intimacy.',
    'Frecher Chat',
    'Chatte über Sex und Intimität.',
  ],
  ['desires', 'Fantasy', 'Talk about fantasies.', 'Fantasien', 'Sprich über Fantasien.'],
  ['kink', 'BDSM', 'Talk about BDSM and boundaries.', 'BDSM', 'Sprich über BDSM und Grenzen.'],
  [
    'swingers',
    'Swingers',
    'Chat about the swinger lifestyle.',
    'Swinger',
    'Chatte über das Swingerleben.',
  ],
  [
    'after-dark',
    'Extreme',
    'Talk about adventurous interests.',
    'Extrem',
    'Sprich über ausgefallene Vorlieben.',
  ],
  ['desire', 'Desire', 'Talk about desires.', 'Verlangen', 'Sprich über Sehnsüchte.'],
  ['fetishes', 'Fetishes', 'Talk about fetishes.', 'Fetische', 'Sprich über Fetische.'],
  ['roleplay', 'Roleplay', 'Talk about roleplay.', 'Rollenspiel', 'Sprich über Rollenspiele.'],
  ['toys', 'Toys', 'Chat about adult toys.', 'Spielzeug', 'Chatte über Sexspielzeug.'],
  ['dirty-talk', 'Dirty Talk', 'Chat about dirty talk.', 'Dirty Talk', 'Chatte über Dirty Talk.'],
]

// Fills only what is empty, and only for a room whose English text is still as it was seeded.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  const rooms = GERMAN_ROOMS.map(([slug, en_name, en_description, name, description]) => ({
    slug,
    en_name,
    en_description,
    name,
    description,
  }))

  await db.execute(sql`
    INSERT INTO "public_rooms_locales" AS target ("name", "description", "_locale", "_parent_id")
      SELECT seeded.name, seeded.description, 'de', room.id
      FROM json_to_recordset(${JSON.stringify(rooms)}::json)
        AS seeded(slug text, en_name text, en_description text, name text, description text)
      JOIN "public_rooms" AS room ON room.slug = seeded.slug
      JOIN "public_rooms_locales" AS english
        ON english._parent_id = room.id AND english._locale = 'en'
        AND english.name = seeded.en_name AND english.description = seeded.en_description
    ON CONFLICT ("_locale", "_parent_id") DO UPDATE
      SET "description" = excluded."description"
      WHERE coalesce(target."description", '') = '';
  `)
}

// The text cannot be told apart from what an admin has written since, so it stays.
export async function down(_args: MigrateDownArgs): Promise<void> {}
