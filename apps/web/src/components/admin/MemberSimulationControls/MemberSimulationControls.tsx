import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MEMBER_INTRODUCTION_LIMIT,
  MEMBER_MESSAGE_LIMIT,
} from "../../../../../../shared/memberProtocol.mjs";
import {
  MEMBER_SCENARIOS,
  MEMBER_PRESETS,
  type MemberPreset,
  type MemberScenario,
  type MemberSimulation,
} from "../../../memberSimulation";
import { Button } from "../../ui/Button/Button";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { SelectField } from "../../ui/Field/Field";
import { SectionHeading } from "../../ui/Typography/Typography";
import type { ActionResult } from "../../../chat/useChat";
import { FORM_FIELD } from "../../../../components/ui/FormControl/styles";

export function useMemberPresets(
  simulation: MemberSimulation | null,
  onAddPeople: (
    ids: string[],
    roomMessages: string[],
    ownRoomMessages: string[],
  ) => Promise<ActionResult>,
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
    const ids = Array.from(
      { length: MEMBER_PRESETS[preset] },
      () => `fake-${crypto.randomUUID()}`,
    );
    const roomMessages =
      preset === "all" || preset === "room"
        ? Array.from({ length: ids.length }, (_, index) =>
            t(`admin.members.roomMessage${index + 1}`),
          )
        : [];
    const ownRoomMessages =
      preset === "all"
        ? [
            t("admin.members.ownRoomMessage1"),
            t("admin.members.ownRoomMessage2"),
          ]
        : [];
    try {
      enableSimulation();
      const result = await onAddPeople(ids, roomMessages, ownRoomMessages);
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
  const clearStatus = () => {
    setPresetDone(false);
    setError(null);
  };
  return { runPreset, presetBusy, presetDone, error, clearStatus };
}

export function MemberPresets({
  presets,
}: {
  presets: ReturnType<typeof useMemberPresets>;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(MEMBER_PRESETS) as MemberPreset[]).map((preset) => (
          <Button
            variant="form"
            key={preset}
            disabled={presets.presetBusy}
            onClick={() => void presets.runPreset(preset)}
          >
            {t(`admin.members.preset.${preset}`)}
          </Button>
        ))}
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
  );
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
      className="space-y-3 border-t border-solid border-border-default pt-3"
    >
      <div>
        <SectionHeading id={titleId}>
          {t("admin.members.controls")}
        </SectionHeading>
        <p className="mt-0.5 text-xs text-neutral-400">
          {t("admin.members.instructions")}
        </p>
      </div>
      {presets && <MemberPresets presets={presets} />}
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
          appearance="profile"
          id={`${titleId}-person`}
          label={t("admin.members.person")}
          labelClassName="block text-sm"
          value={selected}
          disabled={!people.length}
          onChange={(person) => {
            setPeer(person);
            setTyped(null);
            setError(null);
          }}
          options={people.map((person) => ({
            value: person.id,
            label: person.nickname,
          }))}
        />
        <SelectField
          appearance="profile"
          id={`${titleId}-scenario`}
          label={t("admin.members.scenario")}
          labelClassName="block text-sm"
          value={action}
          onChange={(next) => {
            setScenario(next);
            setTyped(null);
            setError(null);
          }}
          options={MEMBER_SCENARIOS.map((value) => ({
            value,
            label: t(`admin.members.scenarios.${value}`),
          }))}
        />
        {textScenario && (
          <>
            <label className="block space-y-1 text-sm">
              <span>{t("admin.members.text")}</span>
              <textarea
                role="textbox"
                className={`${FORM_FIELD} h-auto min-h-24 w-full resize-y py-2`}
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
            variant="form"
            role="button"
            type="submit"
            disabled={!selected || (textScenario && !text.trim())}
          >
            {t("admin.members.trigger")}
          </Button>
        </div>
      </form>
    </div>
  );
}
