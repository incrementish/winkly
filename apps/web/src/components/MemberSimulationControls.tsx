import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MEMBER_INTRODUCTION_LIMIT,
  MEMBER_MESSAGE_LIMIT,
} from "../../../../shared/memberProtocol.mjs";
import {
  MEMBER_SCENARIOS,
  type MemberScenario,
  type MemberSimulation,
} from "../memberSimulation";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";

export function MemberSimulationControls({
  simulation,
}: {
  simulation: MemberSimulation;
}) {
  const { t } = useTranslation();
  const [peer, setPeer] = useState("");
  const [scenario, setScenario] = useState<MemberScenario>(
    "receive-introduction",
  );
  const [text, setText] = useState(t("admin.members.introductionText"));
  const [error, setError] = useState<string | null>(null);
  const people = simulation.people.filter((person) => person.favoritable);
  const selected = people.some((person) => person.id === peer)
    ? peer
    : (people[0]?.id ?? "");
  const textScenario =
    scenario === "receive-introduction" || scenario === "receive-message";
  const limit =
    scenario === "receive-introduction"
      ? MEMBER_INTRODUCTION_LIMIT
      : MEMBER_MESSAGE_LIMIT;
  return (
    <details role="group" className="rounded border border-indigo-400/40 p-3">
      <summary
        role="button"
        className="cursor-pointer text-sm font-semibold"
        onKeyDown={(event) => {
          if (event.key !== "Escape" && event.key !== "Tab")
            event.stopPropagation();
        }}
      >
        {t("admin.members.controls")}
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-neutral-400">
          {t("admin.members.instructions")}
        </p>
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
              simulation.trigger(scenario, selected, text);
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
                  {person.nickname}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span>{t("admin.members.scenario")}</span>
            <select
              role="combobox"
              className="control-field w-full"
              value={scenario}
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
              {MEMBER_SCENARIOS.map((value) => (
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
                  className="control-field w-full"
                  rows={2}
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
    </details>
  );
}
