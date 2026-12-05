import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MEMBER_INTRODUCTION_LIMIT,
  MEMBER_MESSAGE_LIMIT,
} from "../../../../shared/memberProtocol.mjs";
import {
  GUEST_SCENARIOS,
  MEMBER_SCENARIOS,
  type MemberScenario,
  type MemberSimulation,
} from "../memberSimulation";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";

export function MemberSimulationControls({
  simulation,
  onGuestBlock,
}: {
  simulation: MemberSimulation;
  onGuestBlock?: (guestId: string, blocked: boolean) => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [peer, setPeer] = useState("");
  const [scenario, setScenario] = useState<MemberScenario>(
    "receive-introduction",
  );
  const [text, setText] = useState(t("admin.members.introductionText"));
  const [error, setError] = useState<string | null>(null);
  const people = simulation.here;
  const selected = people.some((person) => person.id === peer)
    ? peer
    : (people.find((person) => person.favoritable)?.id ?? people[0]?.id ?? "");
  // Guests have no private member messages, only direct messages, which they can block.
  const guest = people.some(
    (person) => person.id === selected && !person.favoritable,
  );
  const scenarios = guest ? GUEST_SCENARIOS : MEMBER_SCENARIOS;
  const action = scenarios.find((value) => value === scenario) ?? scenarios[0];
  const textScenario =
    !guest &&
    (scenario === "receive-introduction" || scenario === "receive-message");
  const limit =
    scenario === "receive-introduction"
      ? MEMBER_INTRODUCTION_LIMIT
      : MEMBER_MESSAGE_LIMIT;
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="space-y-3 border-t border-neutral-800 pt-3"
    >
      <div>
        <h3 id={titleId} className="text-sm font-semibold">
          {t("admin.members.controls")}
        </h3>
        <p className="mt-0.5 text-xs text-neutral-400">
          {t("admin.members.instructions")}
        </p>
      </div>
      {!people.length && (
        <p className="text-sm">{t("admin.members.noPeople")}</p>
      )}
      <form
        className="space-y-3"
        onKeyDown={(event) => {
          if (event.key !== "Escape" && event.key !== "Tab")
            event.stopPropagation();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          try {
            if (guest) {
              const guestId = simulation.personFor(selected)?.guestId;
              if (guestId) onGuestBlock?.(guestId, action === "block");
            } else simulation.trigger(scenario, selected, text);
          } catch (failure) {
            setError(
              failure instanceof Error ? failure.message : "unavailable",
            );
          }
        }}
      >
        <label className="block space-y-1 text-sm">
          <span>{t("admin.members.person")}</span>
          <select
            role="combobox"
            className="control-field w-full"
            value={selected}
            disabled={!people.length}
            onChange={(event) => {
              setPeer(event.target.value);
              setError(null);
            }}
          >
            {people.map((person) => (
              <option role="option" key={person.id} value={person.id}>
                {person.favoritable
                  ? person.nickname
                  : t("admin.members.guest", { name: person.nickname })}
              </option>
            ))}
          </select>
          {guest && (
            <p className="text-xs text-neutral-400">
              {t("admin.members.guestHint")}
            </p>
          )}
        </label>
        <label className="block space-y-1 text-sm">
          <span>{t("admin.members.scenario")}</span>
          <select
            role="combobox"
            className="control-field w-full"
            value={action}
            onChange={(event) => {
              const next = MEMBER_SCENARIOS.find(
                (value) => value === event.target.value,
              );
              if (!next) {
                setError("invalid_request");
                return;
              }
              setScenario(next);
              setText(
                t(
                  next === "receive-message"
                    ? "admin.members.replyText"
                    : "admin.members.introductionText",
                ),
              );
              setError(null);
            }}
          >
            {scenarios.map((value) => (
              <option role="option" key={value} value={value}>
                {t(`admin.members.scenarios.${value}`)}
              </option>
            ))}
          </select>
        </label>
        {textScenario && (
          <>
            <label className="block space-y-1 text-sm">
              <span>{t("admin.members.text")}</span>
              <textarea
                role="textbox"
                className="control-field h-auto min-h-24 w-full resize-y py-2"
                rows={4}
                maxLength={limit}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            <p className="text-xs text-neutral-400" aria-live="polite">
              {text.length}/{limit}
            </p>
          </>
        )}
        <ErrorAlert code={error} />
        <div className="flex flex-wrap gap-2">
          <Button
            role="button"
            type="submit"
            disabled={!selected || (textScenario && !text.trim())}
          >
            {t("admin.members.trigger")}
          </Button>
          <Button
            role="button"
            variant="ghost"
            onClick={() => {
              simulation.reset();
              setError(null);
            }}
          >
            {t("admin.members.reset")}
          </Button>
        </div>
      </form>
    </div>
  );
}
