import type { Payload } from 'payload'
import type { RoomCategory } from '../../../../shared/roomCategories.mjs'
import { GERMAN_ROOMS } from '../migrations/20261229_220000_german_room_text'

type RoomText = { name: string; description: string }
type SeedRoom = { slug: string; category: RoomCategory; en: RoomText; da: RoomText }

const regions = [
  ['sjaelland', 'Sjælland'],
  ['fyn', 'Fyn'],
  ['jylland', 'Jylland'],
  ['bornholm', 'Bornholm'],
] as const

const ageGroups = [
  ['all-ages', 'All ages', 'Alle aldre'],
  ['18-25', '18–25', '18–25'],
  ['26-35', '26–35', '26–35'],
  ['36-49', '36–49', '36–49'],
  ['50-64', '50–64', '50–64'],
  ['65-plus', '65+', '65+'],
] as const

const prototypeRooms: SeedRoom[] = [
  ...(['men', 'women'] as const).flatMap((category) =>
    [...ageGroups, ...regions.map(([id, name]) => [id, name, name] as const)].map(
      ([id, enName, daName]) => ({
        slug: `${category}-${id}`,
        category,
        en: {
          name: enName,
          description: category === 'men' ? 'For men seeking men.' : 'For women seeking women.',
        },
        da: {
          name: daName,
          description:
            category === 'men' ? 'For mænd, der søger mænd.' : 'For kvinder, der søger kvinder.',
        },
      }),
    ),
  ),
  ...(
    [
      [
        'trans-men',
        'Trans men',
        'Transmænd',
        'For trans men and people interested in meeting them.',
        'For transmænd og personer, der gerne vil møde dem.',
      ],
      [
        'trans-women',
        'Trans women',
        'Transkvinder',
        'For trans women and people interested in meeting them.',
        'For transkvinder og personer, der gerne vil møde dem.',
      ],
      [
        'non-binary',
        'Non-binary',
        'Nonbinær',
        'For non-binary people and people interested in meeting them.',
        'For nonbinære og personer, der gerne vil møde dem.',
      ],
      [
        'trans-dating',
        'Dating',
        'Dating',
        'For trans and non-binary people and those interested in dating them.',
        'For transpersoner, nonbinære og personer, der gerne vil date dem.',
      ],
      ...[
        ['lounge', 'Lounge', 'Lounge'],
        ['support', 'Support', 'Støtte'],
        ...regions.map(([id, name]) => [id, name, name]),
      ].map(([id, name, daName]) => [
        `trans-${id}`,
        name,
        daName,
        'For trans and non-binary people and those interested in meeting them.',
        'For transpersoner, nonbinære og personer, der gerne vil møde dem.',
      ]),
    ] as const
  ).map(([slug, name, daName, description, daDescription]) => ({
    slug,
    category: 'trans' as const,
    en: { name, description },
    da: { name: daName, description: daDescription },
  })),
  ...(
    [
      ['lounge', 'Lounge', 'Lounge', 'Say hello and meet people.', 'Sig hej og mød andre.'],
      [
        'casual-connections',
        'Meet People',
        'Mød andre',
        'Chat without expectations.',
        'Chat uden forventninger.',
      ],
      ['creative', 'Creative', 'Kreativ', "Share what you're making.", 'Del det, du skaber.'],
      ['coffee-chat', 'Coffee Chat', 'Kaffesnak', 'Relax and chat.', 'Slap af og chat.'],
      ['friendship', 'Friendship', 'Venskab', 'Make new friends.', 'Få nye venner.'],
      ['music', 'Music', 'Musik', "Share what you're listening to.", 'Del det, du lytter til.'],
      [
        'movies',
        'Movies & TV',
        'Film og tv',
        "Talk about what you're watching.",
        'Tal om det, du ser.',
      ],
      ['gaming', 'Gaming', 'Gaming', 'Chat about games.', 'Chat om spil.'],
      ['food', 'Food', 'Mad', 'Share food and cooking ideas.', 'Del idéer til mad og madlavning.'],
      [
        'night-owls',
        'Night Owls',
        'Natteravne',
        'Chat late into the night.',
        'Chat til langt ud på natten.',
      ],
    ] as const
  ).map(([slug, name, daName, description, daDescription]) => ({
    slug,
    category: 'casual' as const,
    en: { name, description },
    da: { name: daName, description: daDescription },
  })),
  ...(
    [
      [
        'singles',
        'Singles',
        'Singler',
        'Meet other singles and chat.',
        'Mød andre singler og chat.',
      ],
      [
        'flirting',
        'Flirting',
        'Flirt',
        'Flirt and get to know people.',
        'Flirt og lær andre at kende.',
      ],
      [
        'casual-dating',
        'Casual Dating',
        'Uforpligtende dating',
        'Meet people for casual dating.',
        'Mød andre til uforpligtende dating.',
      ],
      [
        'serious-dating',
        'Serious Dating',
        'Seriøs dating',
        'Meet people looking for a relationship.',
        'Mød andre, der søger et forhold.',
      ],
      [
        'dating-over-30',
        '30+',
        '30+',
        'Dating and chat for adults 30 and over.',
        'Dating og chat for voksne på 30 år og derover.',
      ],
      [
        'dating-over-50',
        '50+',
        '50+',
        'Dating and chat for adults 50 and over.',
        'Dating og chat for voksne på 50 år og derover.',
      ],
      ...regions.map(
        ([id, name]) =>
          [
            `dating-${id}`,
            name,
            name,
            `Meet people in ${name}.`,
            `Mød andre fra ${name}.`,
          ] as const,
      ),
    ] as const
  ).map(([slug, name, daName, description, daDescription]) => ({
    slug,
    category: 'dating' as const,
    en: { name, description },
    da: { name: daName, description: daDescription },
  })),
  ...(
    [
      [
        'sex-and-intimacy',
        'Naughty Chat',
        'Fræk chat',
        'Chat about sex and intimacy.',
        'Chat om sex og intimitet.',
      ],
      ['desires', 'Fantasy', 'Fantasi', 'Talk about fantasies.', 'Tal om fantasier.'],
      ['kink', 'BDSM', 'BDSM', 'Talk about BDSM and boundaries.', 'Tal om BDSM og grænser.'],
      [
        'swingers',
        'Swingers',
        'Swingere',
        'Chat about the swinger lifestyle.',
        'Chat om swingerlivsstilen.',
      ],
      [
        'after-dark',
        'Extreme',
        'Ekstremt',
        'Talk about adventurous interests.',
        'Tal om eventyrlige interesser.',
      ],
      ['desire', 'Desire', 'Begær', 'Talk about desires.', 'Tal om lyster.'],
      ['fetishes', 'Fetishes', 'Feticher', 'Talk about fetishes.', 'Tal om feticher.'],
      ['roleplay', 'Roleplay', 'Rollespil', 'Talk about roleplay.', 'Tal om rollespil.'],
      ['toys', 'Toys', 'Legetøj', 'Chat about adult toys.', 'Chat om sexlegetøj.'],
      ['dirty-talk', 'Dirty Talk', 'Fræk snak', 'Chat about dirty talk.', 'Chat om fræk snak.'],
    ] as const
  ).map(([slug, name, daName, description, daDescription]) => ({
    slug,
    category: 'naughty' as const,
    en: { name, description },
    da: { name: daName, description: daDescription },
  })),
]

// Gives a room that is already there its German text, where it has none and its English text is as seeded.
async function fillGerman(payload: Payload, id: number, slug: string) {
  const seeded = GERMAN_ROOMS.find(([room]) => room === slug)
  if (!seeded) return false
  const [, enName, enDescription, name, description] = seeded
  const read = (locale: 'en' | 'de') =>
    payload.findByID({
      collection: 'public-rooms',
      id,
      locale,
      fallbackLocale: false,
      depth: 0,
    })
  const [english, german] = await Promise.all([read('en'), read('de')])
  if (english.name !== enName || english.description !== enDescription || german.description) {
    return false
  }
  await payload.update({
    collection: 'public-rooms',
    id,
    locale: 'de',
    data: { name: german.name || name, description },
  })
  return true
}

export async function seedPrototypeRooms(payload: Payload) {
  let created = 0
  let translated = 0
  const positions = new Map<RoomCategory, number>()
  for (const room of prototypeRooms) {
    const displayOrder = (positions.get(room.category) ?? 0) + 1
    positions.set(room.category, displayOrder)
    const existing = await payload.find({
      collection: 'public-rooms',
      where: { slug: { equals: room.slug } },
      limit: 1,
      depth: 0,
    })
    if (existing.totalDocs > 0) {
      if (await fillGerman(payload, existing.docs[0].id, room.slug)) translated += 1
      continue
    }

    const record = await payload.create({
      collection: 'public-rooms',
      locale: 'en',
      data: {
        slug: room.slug,
        category: room.category,
        isRegion: regions.some(([id]) => room.slug === `${room.category}-${id}`),
        displayOrder,
        ...room.en,
      },
    })
    await payload.update({
      collection: 'public-rooms',
      id: record.id,
      locale: 'da',
      data: room.da,
    })
    await fillGerman(payload, record.id, room.slug)
    created += 1
  }
  payload.logger.info(
    `Created ${created} missing prototype rooms and added German to ${translated} others.`,
  )
}
