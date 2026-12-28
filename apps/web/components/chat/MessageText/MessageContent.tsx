import { messageParts } from "../../../src/chat/gifs";
import { GifImage } from "../../../src/components/media/GifImage/GifImage";
import { YouTubeEmbed } from "../../../src/components/media/YouTubeEmbed/YouTubeEmbed";
import { MessageText } from "./MessageText";

export function MessageContent({
  text,
  people,
  labelForPerson,
}: {
  text: string;
  people: readonly { guestId: string; nickname: string }[];
  labelForPerson: (id: string) => string;
}) {
  return messageParts(text).map((part, index) =>
    part.gif ? (
      <GifImage key={index} url={part.gif} controlTabIndex={0} />
    ) : part.youtube ? (
      <div
        key={index}
        className="w-72 max-w-full whitespace-normal [&_a]:text-text-message [&_button]:border-0 [&_button]:p-0"
      >
        <YouTubeEmbed url={part.youtube} />
      </div>
    ) : (
      <MessageText
        key={index}
        text={part.text}
        people={people}
        labelForPerson={labelForPerson}
      />
    ),
  );
}
