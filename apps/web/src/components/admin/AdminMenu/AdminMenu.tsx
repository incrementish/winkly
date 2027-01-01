import {
  ChevronDown,
  CircleCheck,
  Clock3,
  Info,
  LoaderCircle,
  MessageSquare,
  Minus,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  Save,
  SkipForward,
  Square,
  Trash2,
  TriangleAlert,
  UserX,
  UsersRound,
} from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useId,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import type { Room } from "../../../api";
import type { CrowdState, QueueTestSettings } from "../../../chat/types";
import type { ActionResult } from "../../../chat/useChat";
import {
  FORM_BUTTON,
  FORM_FIELD,
} from "../../../../components/ui/FormControl/styles";
import { AdminToolsPanel } from "../AdminToolsPanel/AdminToolsPanel";
import { Button } from "../../ui/Button/Button";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { SelectField } from "../../ui/Field/Field";
import { CheckboxField } from "../../ui/Checkbox/Checkbox";
import { MutedText, SectionHeading } from "../../ui/Typography/Typography";
import { useMemberFeatures } from "../../people/MemberFeatures/MemberFeatures";
import {
  MemberPresets,
  MemberSimulationControls,
  useMemberPresets,
} from "../MemberSimulationControls/MemberSimulationControls";
import {
  dismissToastPreviews,
  showToastPreview,
  TOAST_PREVIEW_KINDS,
  type ToastPreview,
} from "../../notifications/AppToaster/AppToaster";

const TOAST_ICONS = {
  default: MessageSquare,
  success: CircleCheck,
  info: Info,
  warning: TriangleAlert,
  error: TriangleAlert,
  loading: LoaderCircle,
  action: MousePointerClick,
  promise: Clock3,
} satisfies Record<ToastPreview, typeof Info>;

const item = `${FORM_BUTTON} flex w-full items-center gap-3 text-left text-body`;
const previewItem = `${item} min-h-11 gap-2 px-2 py-2`;
const field = `${FORM_FIELD} min-h-11 min-w-0 flex-1 aria-invalid:border-red-500 disabled:opacity-50`;

function AdminSection({
  title,
  defaultOpen,
  children,
}: {
  title: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="rounded-lg border border-solid border-border-default bg-surface-base [&[open]>summary>svg]:rotate-180"
    >
      <summary
        role="button"
        className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 py-2 text-body font-semibold text-text-primary hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-indigo-400 [&::-webkit-details-marker]:hidden"
      >
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </summary>
      <div className="space-y-3 border-t border-solid border-border-default p-3">
        {children}
      </div>
    </details>
  );
}

// One tool inside a section, told apart by a title and a line saying what it does.
function AdminGroup({
  title,
  hint,
  aside,
  children,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2 border-t border-solid border-border-default pt-3 first:border-t-0 first:pt-0">
      {title && (
        <div>
          <SectionHeading className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span>{title}</span>
            {aside && (
              <span className="text-xs font-normal text-neutral-400">
                {aside}
              </span>
            )}
          </SectionHeading>
          {hint && (
            <MutedText size="xs" className="mt-0.5">
              {hint}
            </MutedText>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

type SimulatedRole = "guest" | "member";

function AccountTypeSelect({
  action,
  value,
  onChange,
}: {
  action: string;
  value: SimulatedRole;
  onChange: (value: SimulatedRole) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="w-31 shrink-0">
      <SelectField
        id={id}
        label={t("admin.crowd.accountTypeFor", { action })}
        labelClassName="sr-only"
        appearance="profile"
        className="gap-1 px-2 text-sm"
        value={value}
        onChange={onChange}
        options={[
          { value: "guest", label: t("admin.crowd.guests") },
          { value: "member", label: t("admin.crowd.members") },
        ]}
      />
    </div>
  );
}

// Why the server removes somebody; each can be shown to the admin themselves.
const KICK_REASONS = [
  "inactivity",
  "banned",
  "replaced",
  "invalid_token",
] as const;
const KICK_ICONS = {
  inactivity: Clock3,
  banned: UserX,
  replaced: UsersRound,
  invalid_token: TriangleAlert,
};

// What the crowd is when nothing else is chosen, and the most it can be in a room with no limit.
const DEFAULT_AMOUNT = 20;
const MAX_AMOUNT = 200;

function QueueSettingsForm({
  settings,
  onApply,
}: {
  settings: QueueTestSettings;
  onApply: (settings: QueueTestSettings) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(String(settings.ahead));
  const [enabled, setEnabled] = useState(settings.enabled);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => setEnabled(settings.enabled), [settings.enabled]);
  const pending = enabled !== settings.enabled;
  const ahead = /^\d+$/.test(value) ? Number(value) : NaN;
  const valid = Number.isSafeInteger(ahead) && ahead >= 0 && ahead <= 1000;

  return (
    <div className="space-y-2">
      <CheckboxField
        appearance="form"
        label={t("admin.queue.enabled")}
        role="checkbox"
        checked={enabled}
        aria-disabled={pending}
        aria-busy={pending}
        onChange={(event) => {
          if (pending) return;
          setEnabled(event.target.checked);
          onApply({ ...settings, enabled: event.target.checked });
        }}
      />
      <label
        htmlFor="queue-simulated-ahead"
        className="block text-xs text-neutral-400"
      >
        {t("admin.queue.ahead")}
      </label>
      <form
        noValidate
        className="flex flex-wrap gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (valid && ahead !== settings.ahead) {
            event.currentTarget.querySelector("input")?.focus();
            onApply({ ...settings, ahead });
          }
        }}
      >
        <input
          id="queue-simulated-ahead"
          type="number"
          role="spinbutton"
          min={0}
          max={1000}
          step={1}
          disabled={pending}
          aria-label={t("admin.queue.ahead")}
          aria-invalid={submitted && !valid}
          aria-describedby={
            submitted && !valid ? "queue-ahead-error" : undefined
          }
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className={field}
        />
        <Button
          type="submit"
          role="button"
          aria-label={t("admin.queue.save")}
          title={t("admin.queue.save")}
          disabled={pending || ahead === settings.ahead}
          variant="formIcon"
        >
          <Save aria-hidden="true" className="size-4" />
        </Button>
        {submitted && !valid && (
          <p
            id="queue-ahead-error"
            role="alert"
            className="basis-full text-xs text-red-300"
          >
            {t("errors.number_range", { min: 0, max: 1000 })}
          </p>
        )}
      </form>
    </div>
  );
}

function TypingPreviewForm({
  people,
  maxPeople,
  counts,
  onChange,
  onApply,
}: {
  people: number;
  maxPeople: number;
  counts: { room: string; direct: string };
  onChange: (target: "room" | "direct", value: string) => void;
  onApply: (counts: { room: number; direct: number }) => void;
}) {
  const { t } = useTranslation();
  const { room, direct } = counts;
  const [submitted, setSubmitted] = useState(false);
  const roomCount = /^\d+$/.test(room) ? Number(room) : NaN;
  const directCount = /^\d+$/.test(direct) ? Number(direct) : NaN;
  const validCounts =
    Number.isSafeInteger(roomCount) &&
    Number.isSafeInteger(directCount) &&
    roomCount >= 0 &&
    directCount >= 0 &&
    roomCount + directCount > 0 &&
    roomCount + directCount <= maxPeople;
  const valid = validCounts && roomCount + directCount <= people;
  return (
    <form
      className="grid grid-cols-[1fr_1fr_auto] items-end gap-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (valid) onApply({ room: roomCount, direct: directCount });
      }}
    >
      {(
        [
          ["direct", direct],
          ["room", room],
        ] as const
      ).map(([target, value]) => (
        <label
          key={target}
          className="flex min-w-0 flex-col gap-1 text-xs text-neutral-300"
        >
          <span>{t(`admin.crowd.typing.${target}Short`)}</span>
          <input
            type="number"
            role="spinbutton"
            min={0}
            max={maxPeople}
            step={1}
            aria-label={t(`admin.crowd.typing.${target}`)}
            aria-invalid={submitted && !validCounts}
            aria-describedby={
              submitted && !validCounts ? `typing-${target}-error` : undefined
            }
            disabled={!people}
            value={value}
            onChange={(event) => onChange(target, event.target.value)}
            className={`${field} w-full`}
          />
          {submitted && !validCounts && (
            <span
              id={`typing-${target}-error`}
              role="alert"
              className="text-xs text-red-300"
            >
              {t("errors.typing_counts", { max: maxPeople })}
            </span>
          )}
        </label>
      ))}
      <div className="flex justify-end gap-1">
        <Button
          type="submit"
          role="button"
          title={
            validCounts && !valid
              ? t("admin.crowd.typing.waiting", {
                  count: roomCount + directCount,
                  available: people,
                })
              : t("admin.crowd.typing.start")
          }
          aria-label={t("admin.crowd.typing.start")}
          disabled={!people || (validCounts && !valid)}
          variant="formIcon"
        >
          <Play aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </form>
  );
}

function RoomLimitForm({
  room,
  onApply,
}: {
  room: Room | null;
  onApply: (maxMembers: number) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(
    String(room?.maxMembers ?? DEFAULT_AMOUNT),
  );
  const [submitted, setSubmitted] = useState(false);
  const maxMembers = /^\d+$/.test(value) ? Number(value) : 0;
  const minimum = Math.max(1, room?.memberCount ?? 0);
  const valid =
    Number.isSafeInteger(maxMembers) &&
    maxMembers >= minimum &&
    maxMembers <= 1000;
  return (
    <form
      noValidate
      className="flex flex-wrap gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (room && valid && maxMembers !== room.maxMembers)
          onApply(maxMembers);
      }}
    >
      <input
        type="number"
        role="spinbutton"
        min={minimum}
        max={1000}
        step={1}
        aria-label={t("admin.roomLimit")}
        aria-invalid={submitted && !valid}
        aria-describedby={submitted && !valid ? "room-limit-error" : undefined}
        value={value}
        disabled={!room}
        onChange={(event) => setValue(event.target.value)}
        className={field}
      />
      <Button
        type="submit"
        role="button"
        aria-label={t("admin.applyRoomLimit")}
        title={t("admin.applyRoomLimit")}
        disabled={!room || maxMembers === room.maxMembers}
        variant="formIcon"
      >
        <Save aria-hidden="true" className="size-4" />
      </Button>
      {submitted && !valid && (
        <p
          id="room-limit-error"
          role="alert"
          className="basis-full text-xs text-red-300"
        >
          {t("errors.number_range", { min: minimum, max: 1000 })}
        </p>
      )}
    </form>
  );
}

// The admin's tools for trying the chat out in the rooms only they can enter: people who are not there, a crowd of them that
// writes by itself, and being removed.
export function AdminMenu({
  open,
  onToggle,
  room,
  roomSlug,
  crowd,
  previewPeople = crowd?.people ?? 0,
  queueTest,
  actAsModerator,
  onTool,
  onAdvance,
}: {
  open: boolean;
  onToggle: () => void;
  // The test room the tools are for; with none, the tools for it are left out.
  room: Room | null;
  // The room the admin is in now; none in the lobby.
  roomSlug: string | null;
  crowd: CrowdState | null;
  previewPeople?: number;
  queueTest: QueueTestSettings;
  actAsModerator: boolean;
  onTool: (event: string, payload?: unknown) => Promise<ActionResult>;
  onAdvance?: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const memberSimulation = features?.simulation;
  const presets = useMemberPresets(
    memberSimulation ?? null,
    (ids, roomMessages, ownRoomMessages) =>
      onTool("admin:fake:scenario", {
        slug: room?.slug,
        ids,
        roomMessages,
        ownRoomMessages,
      }),
    () => {
      if (!features?.simulationActive) features?.toggleSimulation?.();
    },
  );
  const enableMemberSimulation = useEffectEvent(() => {
    if (memberSimulation && !features?.simulationActive)
      features?.toggleSimulation?.();
  });
  useEffect(() => {
    if (crowd?.role === "member") enableMemberSimulation();
  }, [crowd?.role, memberSimulation]);
  const [amount, setAmount] = useState(String(DEFAULT_AMOUNT));
  const [personRole, setPersonRole] = useState<SimulatedRole>(
    crowd?.role ?? "guest",
  );
  const [fillRole, setFillRole] = useState<SimulatedRole>(
    crowd?.role ?? "guest",
  );
  const [crowdRole, setCrowdRole] = useState<SimulatedRole>(
    crowd?.role ?? "guest",
  );
  const [submitted, setSubmitted] = useState(false);
  const [typingCounts, setTypingCounts] = useState({ room: "3", direct: "1" });
  const [advancing, setAdvancing] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const status = crowd?.status ?? "stopped";
  const pending = Math.max(0, (crowd?.target ?? 0) - (crowd?.people ?? 0));
  const occupied = Math.max(room?.memberCount ?? 0, previewPeople);
  const limit = Math.max(
    0,
    Math.min(
      MAX_AMOUNT - (crowd?.people ?? 0) - pending,
      (room?.maxMembers ?? MAX_AMOUNT) - occupied - pending,
    ),
  );
  const people = /^\d+$/.test(amount) ? Number(amount) : 0;
  const valid = people >= 1 && people <= limit;
  // The room is named, so that the tools work from outside it too.
  const runTool = (event: string, payload?: object) =>
    onTool(event, { ...payload, slug: room?.slug });

  return (
    <AdminToolsPanel
      open={open}
      onToggle={onToggle}
      roomSlug={roomSlug ?? undefined}
    >
      {room && (
        <>
          <div className="space-y-2 rounded-lg border border-solid border-border-default bg-surface-base p-3">
            <p className="text-sm font-semibold">{t("admin.members.reset")}</p>
            <p className="text-xs text-neutral-400">
              {t("admin.members.resetHint")}
            </p>
            <ErrorAlert code={resetError} />
            {resetConfirm ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="form"
                  disabled={resetBusy || presets.presetBusy}
                  onClick={async () => {
                    if (resetBusy || presets.presetBusy) return;
                    setResetBusy(true);
                    setResetError(null);
                    try {
                      const result = await runTool("admin:lab:reset");
                      if (!result.ok) {
                        setResetError(result.error);
                        return;
                      }
                      features?.simulation?.reset();
                      presets.clearStatus();
                      setTypingCounts({ room: "3", direct: "1" });
                      setResetConfirm(false);
                    } catch (failure) {
                      setResetError(
                        failure instanceof Error
                          ? failure.message
                          : "unavailable",
                      );
                    } finally {
                      setResetBusy(false);
                    }
                  }}
                >
                  {t("admin.members.confirmReset")}
                </Button>
                <Button
                  variant="form"
                  disabled={resetBusy}
                  onClick={() => setResetConfirm(false)}
                >
                  {t("admin.members.cancelReset")}
                </Button>
              </div>
            ) : (
              <Button
                variant="form"
                disabled={presets.presetBusy}
                onClick={() => setResetConfirm(true)}
              >
                {t("admin.members.reset")}
              </Button>
            )}
          </div>
          <fieldset disabled={resetBusy || resetConfirm} className="space-y-3">
            <CheckboxField
              appearance="form"
              label={t("admin.members.actAsModerator")}
              role="checkbox"
              checked={actAsModerator}
              onChange={() =>
                runTool("admin:moderator:act", { enabled: !actAsModerator })
              }
            />
            <AdminSection title={t("admin.groups.quiet.title")}>
              <p className="text-xs text-neutral-400">
                {t("admin.groups.quiet.hint")}
              </p>
              <div className="space-y-1">
                {(
                  [
                    [
                      "admin:fake:add",
                      personRole,
                      setPersonRole,
                      Plus,
                      "addPerson",
                    ],
                    [
                      "admin:fake:fill",
                      fillRole,
                      setFillRole,
                      UsersRound,
                      "fillRoom",
                    ],
                  ] as const
                ).map(([event, role, setRole, Icon, label]) => (
                  <div key={label} className="flex items-center gap-1">
                    <AccountTypeSelect
                      action={t(`admin.${label}`)}
                      value={role}
                      onChange={setRole}
                    />
                    <button
                      type="button"
                      onClick={() => runTool(event, { role })}
                      className={`${previewItem} min-w-0 flex-1`}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      {t(`admin.${label}`)}
                    </button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ["admin:fake:remove", Minus, "removePerson"],
                    ["admin:fake:clear", UserX, "clearPeople"],
                  ] as const
                ).map(([event, Icon, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={(click) => {
                      click.preventDefault();
                      runTool(event);
                    }}
                    className={previewItem}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {t(`admin.${label}`)}
                  </button>
                ))}
              </div>
            </AdminSection>
            <AdminSection title={t("admin.groups.crowd.active")}>
              <AdminGroup
                title={t("admin.crowd.title")}
                hint={t("admin.groups.crowd.hint")}
                aside={
                  crowd
                    ? status === "stopped"
                      ? t("admin.crowd.stopped")
                      : `${t(`admin.crowd.${status}`)} · ${t("admin.crowd.count", { people: crowd.people, target: crowd.target })}`
                    : null
                }
              >
                <label
                  htmlFor="crowd-amount"
                  className="block text-xs text-neutral-400"
                >
                  {t("admin.crowd.amount")}
                </label>
                <form
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    setSubmitted(true);

                    if (!valid) return;

                    runTool("admin:crowd:add", { people, role: crowdRole });
                  }}
                  className="flex flex-wrap items-center gap-1"
                >
                  <AccountTypeSelect
                    action={t("admin.crowd.add")}
                    value={crowdRole}
                    onChange={setCrowdRole}
                  />
                  <div className="flex min-w-[5.25rem] flex-1 gap-1">
                    <input
                      id="crowd-amount"
                      type="text"
                      role="textbox"
                      inputMode="numeric"
                      value={amount}
                      disabled={limit === 0}
                      aria-label={t("admin.crowd.amount")}
                      aria-invalid={submitted && !valid}
                      aria-describedby={
                        submitted && !valid
                          ? "crowd-amount-error"
                          : "crowd-available"
                      }
                      onChange={(event) => setAmount(event.target.value)}
                      className={field}
                    />
                    <Button
                      type="submit"
                      role="button"
                      disabled={limit === 0}
                      aria-label={t("admin.crowd.add")}
                      title={t("admin.crowd.add")}
                      variant="formIcon"
                    >
                      <Plus aria-hidden="true" className="size-4" />
                    </Button>
                  </div>
                  {submitted && !valid && (
                    <p
                      id="crowd-amount-error"
                      role="alert"
                      className="order-last basis-full text-xs text-red-300"
                    >
                      {limit > 0
                        ? t("errors.number_range", { min: 1, max: limit })
                        : t("errors.room_full")}
                    </p>
                  )}
                </form>
                {status !== "stopped" && (
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        runTool(
                          status === "paused"
                            ? "admin:crowd:resume"
                            : "admin:crowd:pause",
                        );
                      }}
                      className={previewItem}
                    >
                      {status === "paused" ? (
                        <Play aria-hidden="true" className="size-4 shrink-0" />
                      ) : (
                        <Pause aria-hidden="true" className="size-4 shrink-0" />
                      )}
                      {t(
                        status === "paused"
                          ? "admin.crowd.resume"
                          : "admin.crowd.pause",
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        runTool("admin:crowd:stop");
                      }}
                      className={previewItem}
                    >
                      <Square aria-hidden="true" className="size-4 shrink-0" />
                      {t("admin.crowd.stop")}
                    </button>
                  </div>
                )}
                <p id="crowd-available" className="text-xs text-neutral-400">
                  {t("admin.crowd.available", { count: limit })}
                </p>
              </AdminGroup>

              {room && (
                <AdminGroup
                  title={t("admin.crowd.typing.title")}
                  hint={t("admin.groups.typing.hint")}
                >
                  <TypingPreviewForm
                    key={room.slug}
                    people={previewPeople}
                    maxPeople={Math.min(
                      MAX_AMOUNT,
                      Math.max(
                        room?.maxMembers ?? MAX_AMOUNT,
                        previewPeople,
                        crowd?.target ?? 0,
                      ),
                    )}
                    counts={typingCounts}
                    onChange={(target, value) =>
                      setTypingCounts((current) => ({
                        ...current,
                        [target]: value,
                      }))
                    }
                    onApply={(counts) => runTool("admin:crowd:typing", counts)}
                  />
                </AdminGroup>
              )}
            </AdminSection>
            {memberSimulation && (
              <>
                <AdminSection title={t("admin.members.presets")}>
                  <MemberPresets presets={presets} />
                </AdminSection>
                <AdminSection title={t("admin.members.simulatePerson")}>
                  <CheckboxField
                    appearance="form"
                    label={t("admin.members.enabled")}
                    role="checkbox"
                    checked={Boolean(features?.simulationActive)}
                    onChange={() => features?.toggleSimulation?.()}
                  />
                  <button
                    type="button"
                    className={item}
                    onClick={() => features?.openProfile("self")}
                  >
                    <UsersRound aria-hidden="true" className="size-4" />
                    {t("members.myProfile")}
                  </button>
                  <MemberSimulationControls simulation={memberSimulation} />
                </AdminSection>
              </>
            )}
          </fieldset>
        </>
      )}

      <AdminSection defaultOpen={!room} title={t("admin.sections.capacity")}>
        {room && (
          <AdminGroup
            title={t("admin.roomLimit")}
            hint={t("admin.groups.limit.hint")}
          >
            <RoomLimitForm
              key={`${room.slug}-${room.maxMembers}`}
              room={room}
              onApply={(maxMembers) =>
                runTool("admin:room:limit", { maxMembers })
              }
            />
          </AdminGroup>
        )}
        <AdminGroup
          title={t("admin.queue.title")}
          hint={t("admin.groups.queue.hint")}
        >
          <QueueSettingsForm
            settings={queueTest}
            onApply={(settings) => runTool("admin:queue:settings", settings)}
          />
          {onAdvance && (
            <button
              type="button"
              aria-disabled={advancing}
              aria-busy={advancing}
              className={`${item} aria-disabled:opacity-50`}
              onClick={async (event) => {
                event.preventDefault();
                if (advancing) return;
                setAdvancing(true);
                try {
                  await onAdvance();
                } finally {
                  setAdvancing(false);
                }
              }}
            >
              <SkipForward aria-hidden="true" className="h-5 w-5 shrink-0" />
              {t("admin.queue.advance")}
            </button>
          )}
        </AdminGroup>
      </AdminSection>

      <AdminSection title={t("admin.sections.previews")}>
        <AdminGroup
          title={t("admin.toasts.title")}
          hint={t("admin.groups.toasts.hint")}
        >
          <div className="grid grid-cols-2 gap-1">
            {TOAST_PREVIEW_KINDS.map((kind) => {
              const Icon = TOAST_ICONS[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => showToastPreview(kind, t)}
                  className={previewItem}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {t(`admin.toasts.${kind}`)}
                </button>
              );
            })}
            <button
              type="button"
              onClick={dismissToastPreviews}
              className={`${previewItem} col-span-2`}
            >
              <Trash2 aria-hidden="true" className="size-4 shrink-0" />
              {t("admin.toasts.dismiss")}
            </button>
          </div>
        </AdminGroup>
        {roomSlug && (
          <AdminGroup
            title={t("admin.kick")}
            hint={t("admin.groups.kick.hint")}
          >
            <div className="grid grid-cols-2 gap-1">
              {KICK_REASONS.map((reason) => {
                const Icon = KICK_ICONS[reason];
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      onTool("admin:kick", { reason });
                    }}
                    className={previewItem}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {t(`admin.kicks.${reason}`)}
                  </button>
                );
              })}
            </div>
          </AdminGroup>
        )}
      </AdminSection>
    </AdminToolsPanel>
  );
}
