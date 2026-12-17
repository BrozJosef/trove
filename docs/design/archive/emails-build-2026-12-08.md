> **History. Do not build from this.** The handoff for the emails, all built since. The live emails are `api/trove/notifications/email.py` and `templates.py`.

# Build handoff: every Trove email, in the brand (approved 2026-12-08)

Josef approved both boards ("all of these are approved").

- Boards:
  - https://claude.ai/artifact/33uQU8UKZ4gtxcv4ZNof1D#artboard-Emails (M1–M8)
  - https://claude.ai/artifact/33uQU8UKZ4gtxcv4ZNof1D#artboard-Emails2 (M9–M15)
- Repo copies are on branch josefbroz/mybook-book, head 996d6b5a:
  - `docs/design/shelf/project/Emails.dc.html`
  - `docs/design/shelf/project/Emails2.dc.html`
  - the generator, `docs/design/shelf/tools/em.py`. It has every word and every style value: CSS at the top, one `e_*` function per email.
- Decision entry: `docs/design/decisions.md`, 2026-12-08, "every Trove email".

## Where it lands

- The templates are in `api/trove/notifications/templates.py`. Calls are in `service.py`. Batch tip at writing: josef/batch-12-07 342424d5.
- The HTML shell is the old teal one in system fonts. Replace it with one shared layout:
  - wordmark on paper;
  - a white card with a 2px ink border and a 5px radius;
  - at most one red button per email;
  - the footer line.
- Each template fills the card.
- Keep a plain-text part with the same words.

## For every mail app (from the board 1 build notes)

- **Structure.** One table column, 600px wide and fluid below that. Inline styles. Lines 1–2px only.
- **Images.**
  - The wordmark and covers are PNG at 2x, with alt text.
  - The dot bands are PNG backgrounds. Outlook on Windows drops them, so the card is plain white there.
  - The welcome shelf is a single PNG.
- **Button.** A padded link in a red cell, with a VML fallback for Outlook. Never an image. Corners are round where the client allows, square in Outlook.
- **Fonts.**
  - Newsreader, IBM Plex Sans and Barlow Condensed where they load.
  - Otherwise Georgia, Arial and Arial Narrow at the same sizes.
- **Code figures.** Centre each figure on its ink. Newsreader sits high, so add 5px more padding on top, then check again in Georgia.
- **Dark mode.** Mark the paper and the card so clients don't invert the covers. Give the wordmark a paper backing.
- **Size.** Stay under Gmail's 102 KB clip.

## The three registers

- **Utility: M1, M2, M15.**
  - Centred; the content is the point.
  - M1 and M2 have a grey (`--ink-2`) dot band at the card's foot.
  - M15 is plain.
- **Notices: M6, M7, M8, M12.**
  - One structured block each.
  - The book's colour (the cover's dot colour) as a 34px dot band at the card's foot, fading upward.
  - The book as a small cover and title row under a rule at the foot.
- **Moments: M3, M4, M5, M9–M11.**
  - The band moves to the top as a hero, fading downward over a 1.5px ink rule.
  - It holds the cover (M4, M5), the shelf (M3) or the hour (M9–M11).
  - Centred.
- **Quiet: M13.** No band, no red. "Open the checkout" is a plain link.

## Per email (the words are exactly as on the boards)

**M1 Confirm your email** (`verification_code`)
- The code goes in the subject.
- Six boxes, 50×62, serif 32.
- "It works for 15 minutes.", then a rule, then "If you didn't sign up…".
- **No button.**

**M2 Reset your password** (`password_reset_code`)
- Same as M1, plus **Choose a new password**. The link opens the page with the boxes filled in.

**M3 Welcome** (`welcome`)
- Hero: a shelf of two members' covers with a white slot between them, the member's name at its foot. Grey band.
- Heading "Welcome to Trove, <first>", 32px.
- One sentence.
- **Start my book**, which opens the Librarian. It was "Open Trove".

**M4 A checkout for your book** (`checkout_requested`)
- Hero: the author's cover.
- Kicker: "A checkout of “<title>”".
- The reader's note in a speech bubble.
- **Answer <first>**.
- "Answer by <date>, or the checkout closes quietly." The date replaces "within 7 days".

**M5 They said yes, to the reader** (`checkout_accepted_for_reader`)
- Hero: the cover.
- "Pick half an hour in their free time."
- **The author's free time as rows** (day / range), with the zone.
- **Pick a time**.
- This needs the free time passed to the template.

**M6 You said yes, to the author** (`checkout_accepted_for_author`). Kept.
- "You'll hear when they pick half an hour."
- Her own free time as rows, with a **Change my free time** link.
- No red: "Open the checkout" is a link.

**M7 A new message** (`new_message`)
- A sealed bubble: who and the time, then two rows of grey dots. Never the text (C3).
- **Read it**.

**M8 A time was picked** (new; today this is the generic update email)
- The hour large (serif 46) beside the day and the zone, between two rules.
- **Add to my calendar** (the .ics) and an "Open the checkout" link.
- Headings for the other updates:
  - "<first> moved the meeting"
  - "<first> changed their free time", with **Pick a time**

**M9–M11 On the day** (`meeting_reminder`)
- Hero: "Today", then the hour (serif 64), then the day and "until <end>, <zone>".
- "You meet <name>".
- The where row, one of:
  - a camera icon and the link (M9);
  - a pin and the place, with no link (M10);
  - "No video link yet", muted, and the button becomes **Add a link** (M11).
- **Open the checkout**.
- The book at the foot.

**M12 The meeting was cancelled** (`meeting_cancelled`)
- The same hour block as M8, faded (`--ink-2`) under "Cancelled".
- **Open the conversation**.

**M13 The checkout was closed** (`checkout_closed`)
- The book row, then "Its conversation is closed too.", then a plain link.
- Never says why.

**M14 Phone** (390 wide)
- Padding 14px from the edges; the card's padding 20px.
- Heading 23px; code boxes 40 wide.
- Buttons full width.
- Hero covers at 1×.

**M15 The Librarian is away** (`ai_away`, team only)
- A three-row list: Why / Members see / Trove.
- **Open Trove**.

## Needs from the API, if missing

- M5 and M6 need the author's free time, formatted in the recipient's zone.
- M4 needs the answer-by date.
- M8 and M12 need the meeting's time, end and zone. Split the generic update email per line (picked, moved, free time changed).
- M11 needs to know whether the meeting has a link.
- M3 needs a shelf PNG. Use two real covers from the shelf, never the member's own.

## Rules that still hold

- Contact details are never in an email (C2).
- Message text is never copied (C3).
- Account emails ignore the email switch; all the others respect it.
- A blocked reader gets no email.
- Tests use the no-SMTP default.
