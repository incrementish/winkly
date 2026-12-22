import { withContact } from "../../../../../src/legal";
import { ScrollArea } from "../ScrollArea/ScrollArea";
import { Conversation } from "../Conversation/Conversation";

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
    <Conversation>
      <section className="legal-page" aria-label={document.title}>
        <ScrollArea className="rooms-overview-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="legal-page-content mx-auto w-legal-width p-8 chat-mobile:px-4 chat-mobile:pt-5 chat-mobile:pb-7">
            <article>
              <h1 className="text-page-title!">{document.title}</h1>
              <p className="legal-version my-3! text-label leading-prose text-text-legal-version wrap-anywhere">
                {updated}
              </p>
              {document.sections.map((section, index) => (
                <section key={section.heading}>
                  <h2 className="mt-7! mb-2.5! text-section-title">
                    {index + 1}. {section.heading}
                  </h2>
                  {section.paragraphs?.map((text) => (
                    <p
                      key={text}
                      className="my-3! text-copy leading-prose text-text-legal wrap-anywhere"
                    >
                      {withContact(text, contactEmail).map((piece, i) =>
                        "contact" in piece ? (
                          <a
                            key={i}
                            href={`mailto:${contactEmail}`}
                            className="text-text-link underline-offset-3 hover:text-text-link-hover"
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
                          className="text-copy leading-prose text-text-legal wrap-anywhere not-first:mt-1.5"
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
    </Conversation>
  );
}
