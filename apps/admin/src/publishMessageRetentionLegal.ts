import { sql } from '@payloadcms/db-postgres'
import { createLocalReq, type Payload, type PayloadRequest } from 'payload'
import type { Legal } from './payload-types'

export const RETENTION_TERMS_VERSION = '2026-12-26-message-retention'

const replacements = {
  en: {
    updated: 'Version of 26 December 2026',
    terms: [
      'A private message passes through our server and is not stored there, but the person you write to can still copy it.',
      'Private chats use a stored inbox. An introduction requires acceptance before further messages. Guest conversations last only for the guest session; recipients can still copy messages.',
    ],
    privacy: [
      'Private messages. They are passed on to the other person and are not stored on the server. They stay in your browser tab until you close it.',
      'Private messages and requests are stored in an inbox. Each sender chooses whether new messages and requests expire: never, or after one hour, one day, seven days or 30 days. The default is never. A request and its first message expire together from sending. Guest conversations are kept temporarily in Redis and available only for the guest session. A minimal contact record prevents repeated requests. Reported member-message evidence is kept separately for at most 30 days.',
    ],
    browser: [
      'private conversations and blocks. Account sound and sidebar preferences',
      'private conversations, blocks and the guest message-expiry preference. Account sound, sidebar and message-expiry preferences',
    ],
    backup: [
      'but not Redis room history or private messages.',
      'including member inbox content, but not Redis room history or guest inbox content. Backups expire after 30 days; in-product message expiry does not immediately erase backup copies.',
    ],
  },
  da: {
    updated: 'Version fra 26. december 2026',
    terms: [
      'En privat besked går igennem vores server og gemmes ikke dér, men den, du skriver til, kan stadig kopiere den.',
      'Private samtaler bruger en gemt indbakke. En introduktion kræver accept før flere beskeder. Gæstesamtaler varer kun gæstens session; modtageren kan stadig kopiere beskeder.',
    ],
    privacy: [
      'Private beskeder. De sendes videre til den anden person og gemmes ikke på serveren. De bliver i din browserfane, til du lukker den.',
      'Private beskeder og anmodninger gemmes i en indbakke. Hver afsender vælger, om nye beskeder og anmodninger udløber: aldrig eller efter en time, en dag, syv dage eller 30 dage. Standardvalget er aldrig. En anmodning og dens første besked udløber samtidig fra afsendelsen. Gæstesamtaler gemmes midlertidigt i Redis og er kun tilgængelige i gæstens session. En minimal kontaktpost forhindrer gentagne anmodninger. Anmeldt medlemsindhold gemmes særskilt i højst 30 dage.',
    ],
    browser: [
      'private samtaler og blokeringer. Kontoens lyd- og sidepanelindstillinger',
      'private samtaler, blokeringer og gæstens indstilling for beskedudløb. Kontoens lyd-, sidepanel- og udløbsindstillinger',
    ],
    backup: [
      'men ikke Redis-rumhistorik eller private beskeder.',
      'herunder medlemmers indbaksindhold, men ikke Redis-rumhistorik eller gæsters indbaksindhold. Kopier udløber efter 30 dage; udløb i produktet sletter ikke straks sikkerhedskopier.',
    ],
  },
  de: {
    updated: 'Stand: 26. Dezember 2026',
    terms: [
      'Eine private Nachricht läuft über unseren Server und wird dort nicht gespeichert, aber die Person, der du schreibst, kann sie trotzdem kopieren.',
      'Private Chats verwenden ein gespeichertes Postfach. Eine Vorstellung muss vor weiteren Nachrichten angenommen werden. Gastgespräche dauern nur für die Sitzung des Gastes; Empfänger können Nachrichten weiterhin kopieren.',
    ],
    privacy: [
      'Private Nachrichten. Sie werden an die andere Person weitergeleitet und nicht auf dem Server gespeichert. Sie bleiben in deinem Browser-Tab, bis du ihn schließt.',
      'Private Nachrichten und Anfragen werden in einem Postfach gespeichert. Jeder Absender wählt, ob neue Nachrichten und Anfragen ablaufen: nie oder nach einer Stunde, einem Tag, sieben Tagen oder 30 Tagen. Standard ist nie. Eine Anfrage und ihre erste Nachricht laufen gleichzeitig ab dem Senden ab. Gastgespräche werden vorübergehend in Redis gespeichert und sind nur während der Sitzung des Gastes verfügbar. Ein minimaler Kontakteintrag verhindert erneute Anfragen. Gemeldete Mitgliedernachrichten bleiben separat höchstens 30 Tage gespeichert.',
    ],
    browser: [
      'private Unterhaltungen und Blockierungen dieses Tabs. Ton- und Seitenleisteneinstellungen',
      'private Unterhaltungen, Blockierungen und die Ablauf-Einstellung des Gastes in diesem Tab. Ton-, Seitenleisten- und Ablauf-Einstellungen',
    ],
    backup: [
      'aber keinen Redis-Raumverlauf und keine privaten Nachrichten.',
      'einschließlich Mitgliedspostfachinhalten, aber keinen Redis-Raumverlauf und keine Gastpostfachinhalte. Sicherungen verfallen nach 30 Tagen; der Ablauf im Produkt entfernt Sicherungskopien nicht sofort.',
    ],
  },
} as const

type Locale = keyof typeof replacements
type Section = Legal['terms']['sections'][number]

function replaceOnce(sections: Section[], from: string, to: string, label: string): Section[] {
  let matches = 0
  const updated = sections.map((section) => {
    const replace = (value: string | null | undefined) => {
      if (!value?.includes(from)) return value
      matches += value.split(from).length - 1
      return value.replace(from, to)
    }
    return { ...section, paragraphs: replace(section.paragraphs), items: replace(section.items) }
  })
  if (matches !== 1) throw new Error(`Cannot safely update published legal text: ${label}`)
  return updated
}

function revised(locale: Locale, legal: Legal) {
  const text = replacements[locale]
  return {
    terms: {
      ...legal.terms,
      updated: text.updated,
      sections: replaceOnce(legal.terms.sections, text.terms[0], text.terms[1], `${locale} terms`),
    },
    privacy: {
      ...legal.privacy,
      updated: text.updated,
      sections: replaceOnce(
        replaceOnce(
          replaceOnce(
            legal.privacy.sections,
            text.privacy[0],
            text.privacy[1],
            `${locale} privacy`,
          ),
          text.browser[0],
          text.browser[1],
          `${locale} browser storage`,
        ),
        text.backup[0],
        text.backup[1],
        `${locale} backups`,
      ),
    },
  }
}

export async function publishMessageRetentionLegal(payload: Payload): Promise<void> {
  const transaction = await payload.db.beginTransaction()
  if (transaction === null) throw new Error('Legal publication requires a database transaction')
  const req: PayloadRequest = await createLocalReq({}, payload)
  req.transactionID = transaction
  try {
    const session = payload.db.sessions?.[transaction]
    if (
      !session ||
      typeof session.db !== 'object' ||
      session.db === null ||
      !('execute' in session.db) ||
      typeof session.db.execute !== 'function'
    )
      throw new Error('Legal publication requires a PostgreSQL transaction')
    await session.db.execute(sql`LOCK TABLE "legal", "_legal_v" IN EXCLUSIVE MODE`)
    const versions = await payload.findGlobalVersions({
      slug: 'legal',
      sort: '-updatedAt',
      limit: 1,
      req,
    })
    if (versions.docs[0]?.version._status === 'draft')
      throw new Error(
        'Publish or resolve the existing legal draft before updating the privacy text',
      )
    const locales = ['en', 'da', 'de'] as const
    const updates: Array<{
      locale: Locale
      terms: Legal['terms']
      privacy: Legal['privacy']
    } | null> = []
    for (const locale of locales) {
      const legal = await payload.findGlobal({
        slug: 'legal',
        locale,
        fallbackLocale: false,
        req,
      })
      updates.push(
        legal.termsVersion === RETENTION_TERMS_VERSION
          ? null
          : { locale, ...revised(locale, legal) },
      )
    }
    if (updates.some((update) => update === null) && updates.some((update) => update !== null))
      throw new Error('Legal text has a partially applied retention version')
    for (const update of updates) {
      if (!update) continue
      await payload.updateGlobal({
        slug: 'legal',
        locale: update.locale,
        req,
        data: {
          termsVersion: RETENTION_TERMS_VERSION,
          terms: update.terms,
          privacy: update.privacy,
          _status: 'published',
        },
      })
    }
    await payload.db.commitTransaction(transaction)
  } catch (error) {
    await payload.db.rollbackTransaction(transaction)
    throw error
  } finally {
    req.transactionID = undefined
  }
}
