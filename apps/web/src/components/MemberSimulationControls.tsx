import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MEMBER_INTRODUCTION_LIMIT,
  MEMBER_MESSAGE_LIMIT,
} from "../../../../shared/memberProtocol.mjs";
import {
  MEMBER_SCENARIOS,
  type MemberPreset,
  type MemberScenario,
  type MemberSimulation,
} from "../memberSimulation";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";
import { SelectField } from "./Field";
import { SectionHeading } from "./Typography";
import type { ActionResult } from "../chat/useChat";

export function useMemberPresets(
  simulation: MemberSimulation | null,
  onAddPeople: (ids: string[]) => Promise<ActionResult>,
  enableSimulation: () => void,
) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [presetBusy, setPresetBusy] = useState(false);
  const [presetDone, setPresetDone] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), [simulation]);
  const runPreset = async (preset: MemberPreset) => {
    if (!simulation || presetBusy || controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setPresetBusy(true);
    setPresetDone(false);
    setError(null);
    const ids = Array.from({ length: 9 }, () => `fake-${crypto.randomUUID()}`);
    try {
      enableSimulation();
      const result = await onAddPeople(ids);
      if (abort.signal.aborted) return;
      if (!result.ok) throw new Error(result.error);
      await new Promise<void>((resolve, reject) => {
        const check = () => {
          if (
            ids.every((id) =>
              simulation.here.some(
                (person) => simulation.personFor(person.id)?.guestId === id,
              ),
            )
          ) {
            cleanup();
            resolve();
          }
        };
        const cancelled = () => {
          cleanup();
          reject(new DOMException("Aborted", "AbortError"));
        };
        const timeout = setTimeout(() => {
          cleanup();
          reject(new Error("unavailable"));
        }, 15000);
        const unsubscribe = simulation.subscribe(check);
        const cleanup = () => {
          clearTimeout(timeout);
          unsubscribe();
          abort.signal.removeEventListener("abort", cancelled);
        };
        abort.signal.addEventListener("abort", cancelled, { once: true });
        check();
      });
      if (abort.signal.aborted) return;
      simulation.applyPreset(
        preset,
        ids,
        t("admin.members.introductionText"),
        t("admin.members.replyText"),
      );
      setPresetDone(true);
    } catch (failure) {
      if (!abort.signal.aborted)
        setError(failure instanceof Error ? failure.message : "unavailable");
    } finally {
      if (controller.current === abort) controller.current = null;
      setPresetBusy(false);
    }
  };
  return { runPreset, presetBusy, presetDone, error };
}

export function MemberSimulationControls({
  simulation,
  presets,
}: {
  simulation: MemberSimulation;
  presets?: ReturnType<typeof useMemberPresets>;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [peer, setPeer] = useState("");
  const [scenario, setScenario] = useState<MemberScenario>(
    "receive-introduction",
  );
  // Until somebody edits it, the text suits the action.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const people = simulation.here;
  const selected = people.some((person) => person.id === peer)
    ? peer
    : (people[0]?.id ?? "");
  const action = scenario;
  const textScenario =
    action === "receive-introduction" || action === "receive-message";
  const text =
    typed ??
    t(
      action === "receive-message"
        ? "admin.members.replyText"
        : "admin.members.introductionText",
    );
  const limit =
    action === "receive-introduction"
      ? MEMBER_INTRODUCTION_LIMIT
      : MEMBER_MESSAGE_LIMIT;
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="space-y-3 border-t border-neutral-800 pt-3"
    >
      <div>
        <SectionHeading id={titleId}>
          {t("admin.members.controls")}
        </SectionHeading>
        <p className="mt-0.5 text-xs text-neutral-400">
          {t("admin.members.instructions")}
        </p>
      </div>
      {presets && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">{t("admin.members.presets")}</p>
          <p className="text-xs text-neutral-400">
            {t("admin.members.presetsHint")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={presets.presetBusy}
              onClick={() => void presets.runPreset("mixed")}
            >
              {t("admin.members.presetMixed")}
            </Button>
            <Button
              disabled={presets.presetBusy}
              onClick={() => void presets.runPreset("requests")}
            >
              {t("admin.members.presetRequests")}
            </Button>
          </div>
          {presets.presetBusy && (
            <p role="status" className="text-xs">
              {t("admin.members.presetLoading")}
            </p>
          )}
          {presets.presetDone && (
            <p role="status" className="text-xs">
              {t("admin.members.presetDone")}
            </p>
          )}
          <ErrorAlert code={presets.error} />
        </div>
      )}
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
            simulation.trigger(action, selected, text);
          } catch (failure) {
            setError(
              failure instanceof Error ? failure.message : "unavailable",
            );
          }
        }}
      >
        <SelectField
          id={`${titleId}-person`}
          label={t("admin.members.person")}
          labelClassName="block text-sm"
          role="combobox"
          value={selected}
          disabled={!people.length}
          onChange={(event) => {
            setPeer(event.target.value);
            setTyped(null);
            setError(null);
          }}
        >
          {people.map((person) => (
            <option role="option" key={person.id} value={person.id}>
              {person.nickname}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${titleId}-scenario`}
          label={t("admin.members.scenario")}
          labelClassName="block text-sm"
          role="combobox"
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
            setTyped(null);
            setError(null);
          }}
        >
          {MEMBER_SCENARIOS.map((value) => (
            <option role="option" key={value} value={value}>
              {t(`admin.members.scenarios.${value}`)}
            </option>
          ))}
        </SelectField>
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
                onChange={(event) => setTyped(event.target.value)}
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
