# CMS improvements

Work through these steps in order, checking each item when it is implemented and verified.

## 1. Navigation and clarity

- [x] Group the existing screens by task and explain what each one manages.
- [x] Use clear names for member accounts and the different report types.
- [x] Explain the available screens on the dashboard and clarify that galleries are not shown there.

## 2. Room management

- [x] Show rooms grouped by category in the same order as the website, including the location sections.
- [x] Save room ordering atomically and reject stale snapshots.
- [x] Reorder rooms and move them between categories and sections, with keyboard-accessible controls.
- [x] Preview room-order changes and retain drafts when saving fails or detects a stale snapshot.
- [x] Store a validated category order with the current website order as its default.
- [x] Publish category-order changes to the website while supporting older deployments.
- [x] Save room and category changes together, rejecting stale category orders.
- [x] Persist category order and allow administrators to reorder categories.
- [x] Simplify the room and category move controls while retaining keyboard access.
- [x] Reject stale individual-room forms when a room changes or is reordered.
- [x] Respect Payload's document locks when saving room order.
- [x] Protect room-order previews and saved data during concurrent edits and failures.
- [ ] Decide whether individual-room forms need automatic draft recovery; Payload autosave changes publishing behavior.

## 3. Moderation

- [x] Provide one inbox for public-message, person, and private-message reports, with useful filters.
- [x] Link cases to retained public-message evidence and related reports.
- [x] Reliably connect new member private-message evidence to person reports without changing access or retention.
- [x] Make report review outcomes clear while keeping Payload's normal Save and locking behavior.
- [x] Prepare chat-server enforcement for member-ID bans while retaining existing hashed bans.
- [x] Add gated member-ban storage and a migration without sharing the chat-server secret.
- [ ] Provide a guided, confirmed ban workflow.

## 4. Members and media

- [ ] Make member and staff account workflows clearer, including the effects of deletion.
- [ ] Show profile photos and member and staff galleries together with owner links and previews.
- [ ] Add authorized, individual gallery-image moderation with safe storage cleanup.

## 5. Site content and operations

- [ ] Improve terms and privacy editing with language completeness, preview, and publication guidance.
- [ ] Provide an overview of work needing attention and useful shortcuts.
- [ ] Add an audit trail for consequential administrative actions.

Private conversations remain inaccessible to the CMS; only submitted, unexpired evidence may be shown.
Older member reports remain unverified; guest private-chat evidence is not stored in the CMS.
