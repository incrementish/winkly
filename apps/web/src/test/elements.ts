// How tests find things: each element's role and name is written once, here, and spread into any query:
// `log.getByRole(...gif.playAgain())`. The names come from the translations, so new wording needs no change to a test.
// They are functions so that they follow the language in use when the query runs.
import i18n from "../i18n";

const element =
  <Role extends string>(
    role: Role,
    key: string,
    values?: Record<string, unknown>,
  ) =>
  () =>
    [role, { name: String(i18n.t(key, values)) }] as const;

const label = (key: string) => () => [String(i18n.t(key))] as const;

export const gif = {
  picture: element("img", "gif.alt"),
  playAgain: element("button", "gif.replay"),
  stop: element("button", "gif.stop"),
};

export const person = {
  actions: (name: string) => element("button", "person.actions", { name })(),
  message: (name: string) => element("button", "person.message", { name })(),
  privateLog: (name: string) => element("log", "dm.title", { name })(),
  privateMessageBox: (name: string) =>
    element("textbox", "dm.label", { name })(),
};

export const chat = {
  // A room is named by its own name, which is the test's data and not a translation.
  log: (name: string) => ["log", { name }] as const,
  messageBox: element("textbox", "room.messageLabel"),
  send: element("button", "room.send"),
};

export const lobby = {
  rooms: element("region", "exploreRooms"),
  // The button goes on to say who is in the room, so only the start of its name is matched.
  join: (name: string) =>
    [
      "button",
      {
        name: new RegExp(
          `^${String(i18n.t("lobby.join", { name })).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
        ),
      },
    ] as const,
};

export const nickname = {
  field: label("nickname.label"),
  password: label("nickname.password"),
  submit: element("button", "nickname.submit"),
  signIn: element("button", "nickname.signIn"),
};

export const account = {
  menu: (name: string) => element("button", "profile.open", { name })(),
  editProfile: element("button", "profile.edit"),
};

export const dialog = {
  close: element("button", "close"),
  closePanel: element("button", "room.closePanel"),
};

export const sidebar = {
  people: element("list", "peopleFilter.list"),
};
