import { withContact } from "../../../../../src/legal";
import { ScrollArea } from "../ScrollArea/ScrollArea";

type LegalDocument = {
  title: string;
  sections: { heading: string; paragraphs?: string[]; items?: string[] }[];
};

const textClass =
  "text-[15px] leading-[1.7] text-[#d3d3d8] [overflow-wrap:anywhere]";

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
            <p className="legal-version my-3! text-[13px] leading-[1.7] text-[#aaaab3] [overflow-wrap:anywhere]">
              {updated}
            </p>
            {document.sections.map((section, index) => (
              <section key={section.heading}>
                <h2 className="mt-7! mb-2.5! text-[18px]">
                  {index + 1}. {section.heading}
                </h2>
                {section.paragraphs?.map((text) => (
                  <p key={text} className={`my-3! ${textClass}`}>
                    {withContact(text, contactEmail).map((piece, i) =>
                      "contact" in piece ? (
                        <a
                          key={i}
                          href={`mailto:${contactEmail}`}
                          className="text-[#c6bbff] underline-offset-[3px] hover:text-[#e4ddff]"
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
                        className={`${textClass} not-first:mt-1.5`}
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
