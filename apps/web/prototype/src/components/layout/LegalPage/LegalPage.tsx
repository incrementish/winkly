import { withContact } from "../../../../../src/legal";
import { ScrollArea } from "../ScrollArea/ScrollArea";

type LegalDocument = {
  title: string;
  sections: { heading: string; paragraphs?: string[]; items?: string[] }[];
};

export function LegalPage({
  document,
  updated,
  contactEmail,
}: {
  document: LegalDocument;
  updated: string;
  contactEmail: string;
}) {
  return (
    <section className="conversation legal-page" aria-label={document.title}>
      <ScrollArea className="rooms-overview-scroll">
        <div className="legal-page-content mx-auto w-[min(780px,100%)] p-8">
          <article>
            <h1 className="text-[32px]!">{document.title}</h1>
            <p className="legal-version my-3! text-[13px] leading-[1.7] text-text-legal-version [overflow-wrap:anywhere]">
              {updated}
            </p>
            {document.sections.map((section, index) => (
              <section key={section.heading}>
                <h2 className="mt-7! mb-2.5! text-[18px]">
                  {index + 1}. {section.heading}
                </h2>
                {section.paragraphs?.map((text) => (
                  <p
                    key={text}
                    className="my-3! text-[15px] leading-[1.7] text-text-legal [overflow-wrap:anywhere]"
                  >
                    {withContact(text, contactEmail).map((piece, i) =>
                      "contact" in piece ? (
                        <a
                          key={i}
                          href={`mailto:${contactEmail}`}
                          className="text-text-link underline-offset-[3px] hover:text-text-link-hover"
                        >
                          {piece.contact}
                        </a>
                      ) : (
                        piece.text
                      ),
                    )}
                  </p>
                ))}
                {section.items && (
                  <ul>
                    {section.items.map((item) => (
                      <li
                        key={item}
                        className="text-[15px] leading-[1.7] text-text-legal [overflow-wrap:anywhere] not-first:mt-1.5"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </article>
        </div>
      </ScrollArea>
    </section>
  );
}
