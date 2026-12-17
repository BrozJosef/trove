# Trove: Product Plan

Status: living document, started November 5, 2026. We add to it as decisions are made. It replaces the earlier story-pivot plan (in git history at the `founderscircle-v1` tag).

Each section separates three things:

- **Decided:** the team has agreed.
- **Leaning:** a recommendation on the table, not yet confirmed.
- **Open:** still to be discussed.

The reasoning behind decisions is collected in §9. Ideas we considered and dropped are listed at the end, with the reason, so we don't relitigate them.

---

## 1. The idea

FoundersCircle is now **Trove**. It is a professional networking web app built on one idea:

> **Your next chapter, from someone who lived it.**

Trove is where you meet the people who have gone through the core experiences that match your story, or that could most help you with what comes next. Trove's AI interviews each member and turns what they've lived through into a short book; other people find them through it. Checking out someone's book means a short conversation with its author.

(Josef, 2026-12-13: the earlier line "You are the author of the book you haven't written yet" is retired. Don't lead with it anywhere.)

*"The AI helps you find the trove in yourself, and then helps other people find it."*

The concept comes from Overdue, where every person *is* a book about themselves. In Trove you are the book's **author**, not its subject. The book points at what you could tell someone, not at who you are or your status.

## 2. Who it's for and why it's different

### Decided

- **Audience:** students and alumni meeting people who can open opportunities for them. Alumni → students is the main example, but anyone can meet anyone.
- **The main use is meeting new people.** It is not about matching people who have had the same experiences.
- **Trove is not trying to replace LinkedIn.** It is a different place with a different job.
- **The core difference is that Trove is non-performative.** LinkedIn rewards performing: posts, polish, personal brands. Trove is built to resist that ("think Substack"). It creates a level playing field, so a student and a VP sit on the same shelf.
- **Launch community:** CWRU. Trove starts with CWRU's community, and joining will be limited to it for now (§9.2). There are no branches and no affiliation badges.

### Leaning

- **Draft pillars:**
  1. **No audience, no performance.** No feed, no followers, no likes or view counts, no posts.
  2. **Find the trove in yourself, then let others find it.** The AI interviews, organizes and recommends. It never invents anything; every part of a book traces back to the author's own answers.
  3. **Meet first; opportunities follow.** Trove creates weak ties, and doors open between people who were curious about each other.
  4. **Real names, private contact.** Books show the author's full name. Contact details are shared only when the author says yes.
  5. **Generous, not extractive.** Authors control how many copies they lend out.
  6. **Face to face.** Video by default, in person when nearby.

### Open

- **Reasons people might not sign up, to design against early:**
  - Alumni: "I'll get flooded", "what's in it for me", "another profile to maintain", "anonymous requests feel sketchy", "students will no-show", "my employer could see this".
  - Students: "I have nothing interesting to say", "I already have LinkedIn/Handshake", "video calls with strangers are awkward", "networking is fake".
  - Everyone: "it'll be empty", "AI wrote it, so it's fake", "where does my data go".
- **How we verify that someone is part of CWRU.** We don't, for now (Josef, 2026-12-05): anyone can sign up with any email, and members say themselves whether they are a student or alum (see §9.2).
- **How members sign in:** email and password, with an emailed code to confirm the address or reset the password (§9.2).

## 3. The book

### Decided

- **One book per person, at a time.** It grows over time; there's never a second book alongside it.
- **The cover shows the title.** No genre on the cover.
- **No genres anywhere in the book.** A book's chapters can cover very different things, so no single genre fits a whole book.
- **Chapters:** the inside of the book is a set of chapters. Each one is something the author could talk about, and each is grounded in the author's own words.
- **Names:** books show the author's **full name** (§9.1). Employer, title, links and contact details stay off the book; contact details are revealed only when the author accepts a checkout.
  - There are no pen names.
  - The book stays the focus of the page, not the person's résumé.
- **Adding to the book:** the author can reopen the interview from their book at any time to add detail or chapters (as in Overdue's author interview).
- **What a book holds** (B1):
  - A title, the author's full name, a cover style, an optional blurb, and the chapters in reading order.
  - Each chapter has a title, one text and the quotes from the interview it's grounded in. Readers and the author see the title and text; only the author sees the quotes.
  - **A chapter is one text** (Josef, 2026-12-05, replacing the summary and the separate chapter text of 2026-11-24: "There should be only one."): 3–5 sentences in one paragraph, in the member's first person and built from their own sentences near-verbatim. It's a short preview of that conversation: specific enough to believe, open enough that someone wants to ask. It tells the story and holds back the full how-to, which is what the call is for. It's grounded like everything else in the book, and the member can edit it; a change of title keeps the member's own text, and an improvement they approve replaces it.
  - Copies default to 3 (1–10). Readers never see the number.
  - A book is a draft or on the shelf. Only books on the shelf are visible to readers, newest first.
  - Covers are watercolour art, chosen by the author (`docs/design/system.md`).
  - The shelf and every book on it are public. Checking a book out needs an account (§5, §6).
- **Sample books** (B1): about 20 invented books, for a developer's own database. They're marked as samples in the database so the seed can remove them, but readers don't see a "sample" label for now. Like a book whose author hasn't joined, a sample stays on the shelf and in search but can't be checked out, and is never the weekly pick or a recommendation (decided 2026-12-07).
- **Books of people who haven't joined** (December 2026): the live shelf also holds books drafted from public interviews, talks and articles of CWRU founders, grouped on a partner's shelf. They can be read and found, but not checked out, and are never the weekly pick. How their authors claim, correct or remove them isn't built.

### Open

- Whether a book shows a seniority or stage marker ("student", "10+ years in"), and where.
- Cover design.
- What else goes inside the book besides the title and chapters.

## 4. Making the book

### Decided

- **The interview hunts for what the person knows that others don't**, and for whatever will lead to the best connections. It follows the strongest thread and pushes for specifics. Like Overdue, it explores more than one direction at once.
- **The question style we like:**
  - "What do people come to you for?"
  - "What's something about your work outsiders always get wrong?"
  - "What did you figure out the hard way?"
  - "What would you argue about for an hour?"
- **Résumé and file upload** (§9.3):
  - Uploading is optional.
  - The résumé tells the AI where to dig, never what to say. It is used only to personalize the interview, never as book content.
  - Its facts may feed hidden search (Josef, 2026-12-09): companies, school, field and city extracted from it are kept as the book's search facts: they find the author and the Librarian may say them, but they aren't printed on the book (docs/design/smart-search.md, "Search facts"). The résumé text itself is still deleted.
  - The raw file is not stored once the interview questions have been drawn from it.
- **The reveal shows three books you could write.** It shows only their titles and covers, so nobody has to compare three long tables of contents. The author picks one.
- **How the inside is generated** (§9.4):
  - The interview first produces one shared pool of grounded chapters.
  - Each of the three titles draws on that pool from a different angle.
  - The inside is finished to match whichever title is picked. All three can be prepared in the background so the pick feels instant.

- **The interview, first version** (decided 2026-11-06; screens: interview direction A, "The question band", in `docs/design/shelf/project/InterviewA.dc.html`):
  - **Format:** a conversation, one question at a time. The member types or speaks each answer. The Librarian speaks only through its questions: calm, curious and plain.
  - **Asks for moments, not summaries.** Questions ask for a specific time or scene, then climb from what happened, to what you decided, to what you know now, to what you'd tell someone facing it. There are no "tell me about yourself", "what is the importance of", "how do you balance", yes/no or leading questions.
  - **Contrast questions** surface knowledge people take for granted: what people get wrong, what you learned the hard way, what people come to you for.
  - **A professional, not a rulebook** (Josef, 2026-12-09; it was three forced phases, Sweep, Dig and Shape): the interviewer is told its purpose and given a toolbox, and it decides when to widen and when to go deep. The purpose: 3–5 distinct conversations in about 8–12 questions, so it maps the person first (the parts of their life, the qualities that keep showing up) and goes deep only where a chapter will come from. Two or three questions on one thread is the guidance, with no hard cap. Widening bridges from what the member has said ("I see you build things, but what else do you enjoy?"), drawing new ground from their answers first, then the résumé, then the angles of the fixed first questions. The tools: widen, ask for a moment, follow the door, climb to know-how, stay in the room after an unplanned admission, walk me through it, contrast, test the claim, how exactly, reframe a thin answer, and shape (only on a link the member drew). Internally it keeps a ranking of threads and a map of the member; each turn the map comes back with how many questions each entry has had, counted in code, so it can see when it has stayed too long. Neither is shown. A question is still labelled sweep, dig or shape, but nothing forces a phase. Shape never plays back what the member said and never asks them to confirm it ("Is this you?"): the member knows what they told the Librarian (Josef, 2026-11-23). Hedges, refusals and credit given to others anywhere in the interview still bind the book.
  - **Reader lens, built into the question generator:** every next question is chosen with "what would a CWRU reader give 30 minutes for?" in mind. There is no separate critic pass.
  - **Length:** about 8 questions (Josef, 2026-11-23; it was 15–25), up to 12. A quiet member gets a few more. The Librarian alone decides when it has enough, and only once its threads hold a book: at least three with a specific moment, each on the member's own words. There is no finishing early and no progress line (Josef, 2026-12-07): leaving and coming back is always open and the site works without a book, so the interview waits for answers good enough for a good book. The time to quote on screen is waiting on Josef's confirmation.
  - **Limits** (Josef, 2026-12-07, a hard stop): no book before 4 answers (Josef, 2026-12-09; it was 6). The Librarian calls the book as soon as it holds one, on its own judgment (Josef, 2026-12-09, superseding 12-08's "only when no big thread is left"): three solid conversations, each with a moment and know-how in the member's words, and a fourth candidate in their words, so the writer can choose and drop the weakest (Josef, 2026-12-09; checked in code), weighed against what every further question costs the member. The member can always add more later, and threads it leaves are kept for next time, so nothing pushes it to run long or to stop short, and it is never told the floor, the ceiling or a target; of the ceiling it hears only, on the last question, that it is the last. At 12 answered questions, or 16 questions in all counting skips, the interview always ends, with no "Keep answering" and no questions past it. With 4 or more answers the book is then written from what's there: a normal book if the threads hold three grounded chapters, otherwise a shorter book of 1–2 grounded chapters, which rounds of adding grow later. A shorter book has no label or note on screen; it simply has fewer chapters. If writing finds too little, it is tried once more, then the shorter book is written; the member never hits a dead end. If not even one chapter can stand on the member's own words (nothing they said is long enough to quote), there's no book yet ("Come back and add", Josef, 2026-12-07): the member gets the come-back-later screen with everything saved, and Keep answering asks on until something can be quoted, then the book is written. There's no Try again that would fail the same way. At 16 questions with fewer than 4 answers, the interview pauses once with everything saved ("come back later"); from there the member keeps answering until 4, and far past the limit a question can only be answered, not skipped. The question count on screen stops at 12. Rounds of adding keep their own limits (5 answers, 9 questions).
  - **No wait to start, and short waits after** (Josef, 2026-12-08): the first question is one of three fixed ones, picked at random and asked at once, with or without a résumé:
    - "What's something you got good at that nobody formally taught you? Tell me about the first time it really mattered."
    - "Tell me about a decision you made that the people around you didn't expect. Take me back to when you made it."
    - "What's something you do differently from most people around you, at school, at work, or anywhere? Tell me about the last time it made a difference."

    The interviewer is told which area the first question opened, so the second opens another. The second question (the résumé's personal one, when there is a résumé) is written while the member answers the first, and the third while they answer the second: in the Sweep the next question doesn't need the last answer. A question written ahead is asked only if it still fits the answer: it is thrown away and a fresh one written when the answer stops at the peak of a scene, says "nothing like that", or already told what it asks. From the fourth question on, each is written after its answer, as before.

    Skips on the fixed questions cost no wait either: a skip on the first asks another of the three, then the third, then a simpler fallback, "What's something you spent a lot of your time on this past year, at school, at work, or on your own?", all with no AI call. A skip on the fallback asks the question written ahead since the start. An answer to any of them leaves the bank for the usual flow. The skips count toward the limits like any skip, and the interviewer is told which fixed questions were skipped, so it doesn't ask them again in the same words.
  - **Saved after every answer, silently.** The member can leave and resume at any time ("Last time you were telling me about…").
  - **Voice:** the browser's built-in speech recognition (no new service). An editable transcript before sending. Where it isn't supported, the member types.
  - **Résumé:** optional PDF at the start. Its text is extracted, used to shape questions, and deleted when the book is written, or after 30 days if the interview is abandoned. The file is never stored. Only the facts drawn from it for hidden search (companies, school, field, city) are kept (Josef, 2026-12-09).
  - **Grounding, kept light:** each chapter keeps the quotes it came from (B1). Nothing more elaborate for now.
  - **Chapters:** 3–5 per book; a first book thin at the hard stop has 1–2 (see Limits).
  - **The reveal:** three titles appear one at a time, each with one line on why it's you. Covers stay white until a cover direction is chosen. The member picks one, and the book is finished to match.
  - **Blurb:** 2–4 sentences, first person, written with the draft, shown in review and on the book. Grounded like the chapters: only the member's own answers, never the résumé. Rewritten when a chapter is removed.
  - **Review before the shelf:** the member edits the title, the chapters and the back cover in their own words, can remove a chapter, then "Put it on the shelf". Josef, 2026-11-23: no "Rewrite chapter" or "Rewrite back cover"; the Librarian doesn't rewrite on request, the member edits.
  - **Model:** Sonnet 5.5 at most for questions and book writing; Haiku for small steps (Josef, 2026-12-09: nothing in the app on Opus).
  - **Limits** (T7): one interview per member; a member who already has a book can't start another (adding to your book is I3). A book keeps at least 3 chapters, so removing stops there. A résumé must be a readable PDF up to 5 MB; only the first 20 pages are read. If it can't be read, the member starts without it.
- **The interview adapts when answers run thin** (decided 2026-11-07, revised the same day; I4; §9.9):
  - **One pipeline, no fork.** Nobody is asked "do you already have a story?". When answers are short, vague or have no concrete moments, the interviewer asks better questions, not easier ones.
  - **Better questions means a sharper angle:** anchored in the member's real contexts (a class, a research project, a job, a team, a club, a high school project) and asking for the specific decision, problem or thing they figured out. Never small talk ("What did you do last Saturday?").
  - **The tone stays professional.** Members are treated as people with something worth telling. No reassurance copy ("anything counts", "that's okay"), no praise, no hand-holding.
  - **"Skip"** is always available, quiet. The member can skip a question they'd rather not answer or have nothing to say to, and the interviewer moves on to the next question. A skip is never shown or counted; the interviewer just takes it as a cue to try other ground.
  - The interview changes angle early instead of reaching the question cap with a thin pool.
  - Signals are internal: never shown, never a score. Grounding is unchanged.
- **Built early, waiting on teammates' pieces to run for real** (§9.9; choices in `docs/review/decisions.md`):
  - **Sparks from other books: dropped** (2026-11-19). The book screen no longer has "I have one like this", and sparks are not part of Trove.
  - **Each reading grows the book:** after "Did you meet?", the author answers one quick question, "What did they ask you about that surprised you?". The answer can become a new chapter or improve one, with the author's approval (through I3).
- **The Librarian reads over the member's shoulder** (decided 2026-11-19; the notebook removed 2026-12-07).
  - While the member types, it marks the answer in red handwriting. There is no notebook, and nothing works out of sight.
  - Its voice is a sharp senior editor: dry and wry, teasing the writing, never the person. It goes silent on sensitive topics.
  - It runs on Haiku 5.5.
- **On hold until the interview works:** bursts on strong lines, the card drawer for the sweep, bookmark tabs, the pencil-to-ink spine, the shelf stamp and live cleanup of spoken answers. A practical "how-to" chapter is welcome but not enforced.

### Open

- The Librarian's more playful voice (on hold with the interactive layer).
- Free-text editing of the book by the author.
- Later ideas, not planned: asking someone who knows you (answers shape questions only; needs a privacy decision), chapters in progress for members early on, a free-talk "ramble" mode, and a private timeline sketch.

## 5. Discovery

### Decided

- **D1 reader (Alvisa, 2026-11-18, updated 2026-11-19):** D1 began with a hardcoded Librarian
  recommendation. Restore the earlier Changing course and Starting over rows using the
  matching seeded sample books; these are preview groupings, not the final category decision.
  Recently added loads every published book from the existing books API. Selecting a book lifts
  it from its shelf position, enlarging it while the front cover opens to the left. Everything
  behind it, including navigation, is very dim. The settled spread has the title and full author
  name on the left and the table of contents on the right. Contents continue onto another page
  when they do not fit; selecting a chapter turns to its text, with Back to contents available.
  Close or Escape returns to the shelf. The existing checkout form is reached from the reader.
  Reduced-motion users get the same reader without the movement.

- **Shelves will be grouped by categories.** The categories are still to be defined, and they will not be genres.
- **Search is the Librarian** (Josef, 2026-12-07, replacing D2's overlay of 2026-11-22). A member says who they're looking
  for in their own words; matching words find books at once while they type, and the Librarian then picks books and says
  why each fits. It reads only the public text of books and their search facts (the author's companies, field, CWRU
  school and class year, places), which it may say but which aren't printed on the book. It never reads grounding
  quotes, interview answers, contacts or checkouts. A member gets 30 fresh answers an hour. Details:
  `docs/design/smart-search.md`.
- **Visitors search too, a few times a day** (Josef, 2026-12-14, reversing 2026-12-06's "search and checking a book
  out need an account"): signed out, the search is the member's, with the real Librarian. A search is one finished
  Librarian answer; the word match while typing, a cached answer, a dropped call and the rerun after a refine
  question are free, as for members. Each browser gets 3 a day from its first, kept on the server against a signed
  visitor cookie; guards on the bill cap visitors at 10 a day per address and 300 a day across the site
  (`api/trove/discovery/search.yaml`). Past any of them, the next search is the visitor's line and Join, with the
  words typed carried into joining. Checking a book out still needs an account (docs/design/smart-search.md,
  "Visitors").
- **"The Librarian recommends":** the AI recommends books to you.
- **D3 recommendation (Alvisa, 2026-11-21; revised 2026-11-24):** this version stays signed-in. A member without a
  finished book sees the same large book graphic inviting them to create or finish theirs. Once
  their book has been published, only its author-approved public title, blurb and chapter text may
  shape a match. Claude acts as the Librarian and chooses one eligible book. It prioritizes the same
  specific interest, then related interests (for example, tennis and football through sports),
  knowledge that complements an explicit goal, specific shared experiences or domains, and finally
  a shared current location or place of origin. It returns exact supporting excerpts from both books;
  the API rejects an ineligible id or ungrounded evidence before showing the one-sentence reason.
  Member type does not filter or score matches: students, alumni, founders and non-founders may all
  match with one another. The pick stays for seven days unless either book changes or the recommended
  book leaves the shelf. A member's off-shelf book may privately shape their own recommendation, but
  an off-shelf book is never recommended to somebody else.
- **Member context for matching (Alvisa, 2026-11-23; revised Josef, 2026-12-16):** joining asks one question first,
  "At CWRU": Student, Alum, or both (§9.2). The interview's welcome asks only for optional context: city and state,
  program and class year, then the résumé. It no longer asks whether someone is a founder or where they stand at CWRU,
  and someone who joined before and never answered is not asked there; they can answer in Settings. The values can be
  changed later, are ordinary member metadata, are not shown prominently or required on the book, and give context for
  future matching work; the D3 scorer does not prefer or exclude a pairing because of them. A founder answer given
  before 2026-12-16 stays stored, but nothing asks for it or uses it.
- **Recommend a book:** you can recommend a book in the app to anyone you've met (your Past meets), or to anyone else by sharing a link (§9.5).
- **No friends or follows.** Meeting someone is the only way to become connected.

### Open

- What the categories are and how the home screen is laid out.

## 6. Checkouts, copies and messaging

### Decided

- **Checking out needs a book of your own** (Josef, 2026-12-08, reversing 2026-12-06): a reader must have finished their own book before they check one out: put on the shelf, even if taken down since. A draft doesn't count, nor a deleted book. Browsing, reading and search need no book. There is no reader card and no "Help me write it"; the note on a checkout stays. Checkouts made before a reader's book is deleted stay as they are; only new ones are refused.
- **Checking out is one step** (§9.6): the reader presses "Check out" and writes a short note. The author accepts or declines. On accept, contact details are revealed and the two arrange the reading.
  - Pressing Check out opens the checkout's own page, `/checkouts/<id>`, which holds its whole life: the note, the answer, the time, the conversation and how it ended (decided 2026-12-07). There the Librarian offers a start for the note, drawn only from the author's chapters and the reader's own book. The reader edits it or writes their own. On Check out again, the start may also draw on what the two wrote last time. A book whose author hasn't joined yet can't be checked out, so it gets no start either.
- **A checkout is for the whole book.** It isn't tied to a chapter, because a reader may be interested in several.
- **A checkout ends.** It is one reading; afterwards the book is returned. Nothing stays behind as a permanent connection, only a Past meet.
- **No rule or check blocks asking for a job or a referral.** It isn't the ideal use of Trove, but we won't police it.
- **Copies are private and automatic:** each author sets how many checkouts they'll have open at once (default 3, 1–10).
  - When every copy is out, the book quietly leaves the shelf, and comes back when a copy is returned. There is no queue and no "fully booked" label.
  - Readers never see copy counts or how many checkouts a book has.
- **A checkout the author doesn't answer closes quietly** after 7 days. A declined or expired checkout shows the reader "this book isn't available right now".
- **Checkout limits** (decided 2026-11-07, C1):
  - A reader can have at most **3 open checkouts** at once. Open means waiting for an answer or accepted, and not yet returned.
  - Both kinds of open checkout use one of the author's copies. A copy is taken the moment someone checks the book out, so an author never has more open checkouts than copies.
  - A reader can **cancel** a checkout the author hasn't answered yet, which frees the copy and the reader's slot right away.
- **How a checkout ends** (decided 2026-12-07, the ends table on the CheckoutsReview board). Each end leaves at most one line in the conversation and sets how long it stays open and when the reader can check the book out again:

  | How it ended | Line in the conversation | Messages | Check out again (reader) |
  |---|---|---|---|
  | The reader cancels before the yes | "You cancelled the checkout." | close at once | at once |
  | Declined, or no answer in 7 days | none | close at once | after 30 days |
  | Either person cancels the meeting | "[Name] cancelled the meeting." | open 7 days, then read only | at once |
  | Did you meet? No | "You said you didn't meet." (private) | open 7 days, then read only | at once |
  | Both met | "You both said you met." | open 7 days, then read only | after 30 days |
  | Reported and cancelled, or blocked | only the reporter's own line | close at once, for both | never |
  | An account is deleted | the checkout is gone | gone | never |

  - A declined and a lapsed checkout read the same to the reader: "this book isn't available right now". The reader can't tell which it was.
  - Nobody answering "Did you meet?" is treated like No: open 7 days, and Check out again at once. It isn't a Past meet.
  - **Check out again** continues the same page and conversation under a "New checkout" rule, with the same guards as any checkout.
- **Either person can cancel after the yes** (decided 2026-12-07). It ends the checkout and returns the copy. The canceller can add a note, which follows the line in the conversation, and the other person gets an email.
- **Report a problem** (decided 2026-12-07). Either person can report a checkout to the Trove team, at any stage, with one reason ("didn't come to the meeting", "made me uncomfortable", "is selling something", "something else") and what happened. Only the team sees it: the other person is never told why, and the conversation never shows it.
  - **Also cancel the meeting** closes the checkout for both at once and returns the copy. Only the reporter gets a line ("You reported a problem. The conversation is closed."); the other person sees the conversation closed and gets an email saying so, never why.
  - An author can also **block** the reader from checking out her book again, which closes the checkout the same way. The blocked reader sees "this book isn't available right now", as for any refusal, and gets no email.
  - After any report, even one that cancelled nothing, neither person can check out the other's book again.
  - What the team does with a report isn't designed yet; reports are stored for now.
- **When the other person deletes their account** (decided 2026-12-07), an open checkout closes and its copy returns. One plain line on the Checkouts page says "A checkout with <name> was closed.", until the member dismisses it or for 14 days at most. Only the book title, the remaining member and the departed member's full name stay on it. Their closed checkouts, reports and blocks go too.
- **Removing from your own index** (decided 2026-12-07). A closed checkout or a Past meet can be removed from your own Checkouts page. The other person keeps theirs, and a removed Past meet still counts as one for the 30-day rule.
  - The checkout note is required, up to 1,000 characters.
  - The author gets an email for each new checkout (unless they turned email off), with the reader's full name and note. A reader who checks the same book out again within a day (after cancelling, say) doesn't send a second one: the new checkout waits on her Checkouts page.
  - The author sees the reader's full name, their note and, if they have one on the shelf, their book, to decide.
- **Messaging lives in the app.** The thread is where you check out a book, coordinate the meeting and share the video link. A member can choose to get communications by email instead.
- **"Did you meet?" matters:** answering it returns the copy, which frees it for the next reader.
- **Messaging is a small thread inside each checkout** (§9.8). Messages exist only inside a checkout, so there are no cold DMs.
- **How messages work** (decided 2026-11-18, C3):
  - The thread starts with the checkout: the reader's note is its first message (decided 2026-12-07, replacing "opens when the author accepts"). While it waits, the reader can keep writing and the author reads it all with the request, but she can't write until she says yes. No new-message emails go to her before her answer, since the new-checkout email already told her.
  - After any end that follows a yes (a cancelled meeting, No, no answer, a Past meet), the two can still write for **7 days**, and then it reads only (decided 2026-12-07). The box says until when ("Write to Ingrid until December 17"), with no countdown. A cancel before the yes, a decline or a lapse closes it at once, and so does a report that cancelled or a block, for both. The thread stays as history either way.
  - **Lines record actions only** (decided 2026-12-07): said yes and shared free time, confirmed or moved a time, changed free time, cancelled, and the answers to "Did you meet?" (the answerer's own are private). Reminders, links, places and reports never get a line; reminders are email only.
  - **Your turn / Their turn** (confirmed 2026-12-07). Each checkout on your Checkouts page says whose move it is, and the heading shows your own counts of each. These figures are private and only ever count your own checkouts. They're the one allowed exception to "no counts".
  - A message is up to 1,000 characters; the box shows a count from 900. Each person can send at most 30 messages an hour in a thread.
  - The new-message email says who wrote and links to the thread; no message text is copied into it. At most one every 10 minutes per thread, for each person, and it respects the email switch.
  - The thread lives on the checkout's own page, `/checkouts/<id>`. Every email about a checkout links there.
  - The app can post short notes into a thread (for example a confirmed meeting time) through the messaging feature. Notes look different from people's messages. Each feature decides whether to post them.
  - A private "New message" marker on your Checkouts page shows a thread you haven't read since the last message. The other person never learns whether you've read anything, and it is a label, never a count.

### Open

- _None for now._ (How soon a copy returns if nobody answers "Did you meet?" was decided on 2026-12-07, §8.)

## 7. The reading

### Decided

- **A video call by default, or in person when both people are nearby.**
- **Contact details are revealed when the author accepts.** Both people see each other's on the Checkouts page, and both get an email that only links to Trove: contact details are never copied into emails (C2). They stay after either person cancels the meeting, so the two can find another time, but a report or block that closes the checkout hides them for both (decided 2026-12-07, E3/E4).
- **The meeting is arranged in the app, and kept light** (§9.7):
  - **Free time** (decided 2026-12-07, replacing "each side shares up to five times and the app suggests overlaps"). The author paints her free time on a week as she says yes. It's hers, not one checkout's: the same free time shows in all her checkouts. The reader picks any half-hour inside it, from 2 hours ahead up to 3 weeks out; you confirm the other person's time, never your own. If none work, the reader paints their own free time and it's the author's turn. Either person can move the meeting to another half-hour inside the other's free time with no second yes. If the author changes her free time so it no longer holds the confirmed half-hour, that time is off and the reader picks again. Every step is a line in the conversation. Each person sees times in their own time zone, never the other person's.
  - **Time zones.** The web stores the browser's time zone on the member's profile automatically, with no visible setting. Emails with meeting times use it, or Cleveland time (America/New_York) until it's known (decided 2026-12-07). Times are stored in UTC.
  - A calendar invite with one click (Add to my calendar becomes Update my calendar after a change, until the new invite is downloaded), a video link or In person with a place, Join the call from 10 minutes before, a reminder email on the day, and "Did you meet?" afterwards.
  - **A confirmed half-hour is taken** (decided 2026-12-07). It leaves the author's free time in her other checkouts, and it can't be confirmed in another of her checkouts ("That time was just taken"). The reader's confirmed half-hours are treated the same way. It's free again if that checkout is cancelled.
  - No video built into Trove. People can move to their own channels whenever they want.
- **Both people get some preparation** (a short brief). It must be fully thought through, not a tacked-on AI feature. Details to be decided.

### Open

- The design of the meeting preparation.

## 8. After the reading

### Decided

- **Past meets:** the last section of the Checkouts page, not a page or a nav item, covering both sides: the authors whose books you checked out and met, and the readers who checked out your book and met you (2026-12-07). Each shows the other person's book. There's no count. Show all opens a page with one shelf per month. A Past meet opens the checkout's own page, read only, and the contact details stay unless either person reported the other. Remove from Past meets hides one from your own list only.
- **Contact details stay available after a meeting**, so people can keep talking through their usual channels. A report or block by either person hides them for both, on the Past meet too (decided 2026-12-07).
- **A private "Did you meet?" check** returns the copy. It is also a quiet signal for spotting no-shows.
- **How "Did you meet?" works** (decided 2026-11-18, C4):
  - It's asked once the confirmed meeting time has passed. If no time was confirmed, it's asked 14 days after the author said yes. It shows in the app (on the Checkouts page, and on Past meets for the person who hasn't answered yet); there is no email for now.
  - Each person answers "Yes, we met", "Not yet" or "No". "Not yet" keeps the checkout open: the reader picks a new half-hour. The first Yes or No from either person returns the copy, and the book comes back on the shelf if it was fully lent. The other person can still answer afterwards.
  - It's a Past meet when someone said Yes and nobody said No. If the answers disagree, it isn't one. Answers are kept privately as a possible no-show signal; nobody is ever shown them.
  - If nobody answers, the copy returns **7 days after the meeting** (decided 2026-12-07; before, 14 days after the question). Without a confirmed time, the question comes 14 days after the yes, so the copy returns 21 days after the yes. It isn't a Past meet.
  - "Not yet" reopens the time: a new half-hour is picked, and the question comes again after it.
  - Both people get the Past meet: each sees the other's full name and book, their contact details, and a link to the conversation. It stays open 7 days for thanks, then reads only (§6).
  - The same author's book can be checked out again 30 days after a Past meet, and at once after a No (§6).

## 9. Reasoning behind decisions

### 9.1 Full names, contact on a yes (decided 2026-11-07, replacing first names only)

- **Full names build trust.** Talking it through with our advisor: alumni are wary of a checkout from someone they can't place, and a real name makes both the book and the checkout feel like they come from a person.
- **The cost is the lookup.** A full name makes a LinkedIn search one click away, and that's where status sneaks back in. So the book carries the name and nothing else of the résumé: no employer, title or links. A reader picks a book for what's in it.
- **Contact details still wait for a yes.** Nobody can reach an author outside Trove until the author accepts, which keeps "no cold messages" meaningful.
- **Pen names would mostly end up as real names anyway**, so there are none.

### 9.2 Membership and affiliation (revised 2026-11-23)

There are no public affiliation badges. **Joining asks one question first, "At CWRU"** (Josef, 2026-12-16): tick
Student, Alum or both, or Neither. The row comes before the name and email, so nobody types their details only to be
turned away. It is the person's own word, with no check, and it is kept with the name and email while someone reads the
Terms or reloads. It is the member's place for the rest of their time here; Settings shows it as "At CWRU" and lets them
change it. The place is not shown on the book and does not restrict or prioritize who may match with whom. The
values are member-supplied; the email address never infers them.

**For now, only people who study or studied at CWRU can join** (Daniel's proposal; Josef, 2026-12-16: "let's allow the
limitation ... to go through and we'll discuss it later"). Ticking "Neither" swaps the rest of the form, in place, for
"Only CWRU students and alumni can join, for now. You can still open any book." and a "Browse the shelf" button; nothing
is sent. Unticking Neither brings the form back as typed. Neither is never stored for a new member. **Existing accounts
keep working**, including those from before the rule that said "Not part of CWRU" (Josef, 2026-12-05): they keep that
answer and can still change it in Settings, which keeps its three choices. The sign-up request takes only student, alum
or both, and a request without the answers still works, so a page loaded before this shipped can join. If the rule is
lifted, "Neither" becomes an answer and the server accepts not part of CWRU again.

There is no join sheet on a phone (Josef, 2026-12-16): asking to check out a book opens the same Join page, with that book
in the unwritten book's place, and carries it through the email code and back to the book's checkout. The same holds for
a kept search. Someone who joins only to borrow a book is never asked their program, class year or city; they can add
them in Settings.

Joining (Josef, 2026-12-05, replacing the case.edu rule of 2026-11-16, A2, Daniel):

- **Anyone can sign up with any email address.** No case.edu address and no invite is needed.
- **Every sign-up confirms its email** with a 6-digit code sent to it, whatever the domain. Nothing about the member is inferred from the address.
- **Two sign-ups with different passwords** before confirming leave the account with neither. Whoever confirms is sent a second code and chooses a password straight away (bug A3, 2026-12-14).
- **Student and alum are self-declared** in "At CWRU" on Join, as above.
- **An invite is just the sign-up link** (Josef, 2026-12-07: "not tagged to the user, just literally a link to the
  site"). "Copy an invite link" in Settings copies the site's sign-up address: nothing is made, counted or expires,
  it skips no step, and we don't record who invited whom. This replaces the single-use member links of 2026-12-05.
- Still open for later: graduation-year review, an alumni-office partnership, and LinkedIn education data (needs partner access we don't have).
- **Sign-in stays email and password.** The emailed code only proves the address belongs to the person.
- Accounts that exist before this ships count as verified. Accounts that aren't verified can't sign in.

### 9.3 Résumé upload (decided)

- **A résumé is the most performative document a person owns.** If its lines end up in the book, the book becomes a résumé.
- **The AI reads it for patterns** (a sudden change of field, a gap, an odd side project) and turns one into a specific, personal question. Since 2026-12-08 (Josef) that is the second question, not the first: the interview opens at once on one of three fixed questions, and the personal, pattern-based question is written while the member answers it. The second question is the hook.
- **Book content still comes only from interview answers**, and stays grounded in quotes from them.
- **Its facts may feed hidden search, never the book** (Josef, 2026-12-09). Companies, school, field and city are extracted and kept as the book's search facts, so readers can find the author by them. They aren't printed on the book; the Librarian may say one as why a book fits (Josef, 2026-12-09: "we shouldnt censor, just show the hidden reason, that's part of the magic"). The résumé text is still deleted when the interview ends.
- **Hidden search facts are hidden from their author too, for now** (Josef, 2026-12-09: "there will be many, it will be a mess"). An author can't see or edit them, and there is no "How people can find you" view. An author sees and edits only their one line and their "Ask me about" topics. Members may give a school or program, class year and city in the step before the interview (editable in Settings, owned by auth); those feed the facts too. Their own interview answers feed them as well (companies, field, venture stage), read again after each round of adding; what a member said outranks their résumé.
- **Uploading is always optional.** Many students have thin résumés, and some people won't want to share one.

### 9.4 Three titles from one pool of chapters (decided)

- **Step 1.** From the interview, the AI writes a pool of candidate chapters, each grounded in a quote, plus three titles and covers. Each title takes a genuinely different angle, not a rewording of the others.
- **Step 2.** Once the author picks a title, the AI writes the blurb and picks and orders chapters from the pool to fit it. The book reads as one coherent thing, and the facts stay the same whichever title is chosen.
- **Speed:** step 2 is small. All three insides can be generated in the background while the covers are on screen, and the two unused ones thrown away. Since it happens once per person, the extra cost is acceptable.

### 9.5 No friends; Past meets are your connections (decided)

- **Friends lists bring back what we're avoiding:** counts, performing for an audience, and finding people you already know.
- **Recommending to "anyone on the platform" doesn't fit.** It would mean searching for people by name, and names are hidden.

### 9.6 One-step checkout, library rules kept (decided 2026-11-07, replacing the queue)

- **The holds queue felt like a game.** The author picking winners from a waiting list is the gamified part, and it was the hardest part to build. A checkout is now a request the author accepts or declines.
- **The identity is in the library rules, not the queue.** What keeps Trove from being a regular networking app:
  - You borrow a book, not a person: readers choose by what someone knows.
  - A checkout ends. It is one reading and then the book is returned; there's no connection count.
  - You need a book of your own to check one out.
- **Copies stay, privately.** They protect popular authors from being flooded ("I'll get flooded"). When every copy is out the book quietly leaves the shelf, so nothing ever shows as fully booked or popular.
- **Popular authors:** the Librarian's recommendations can quietly steer readers toward books that are checked out less.

### 9.7 Arranging the meeting in the app (decided)

- The request thread is where the two people coordinate.
- The app handles the small, annoying parts (finding a time, the calendar invite, the link, the reminder) and nothing more.
- Video calls stay on Zoom, Meet and similar tools.

### 9.8 In-app messaging: build it, but small (decided)

**Why build it:**

- **There's no other channel before the yes.** Contact details are hidden until the author accepts, so the checkout message and early back-and-forth have to go through Trove. The only alternative is relaying emails between people without exposing their addresses. That's more fragile, not less: incoming email has to be parsed, spam filtered, and delivery kept reliable.
- **Scheduling needs a home.** Shared times, the meeting slot, the video link and "Did you meet?" all belong in the same place as the conversation.

**What to leave out:**

- No messages outside a request, so there are no cold DMs.
- No group chats, attachments, read receipts, typing indicators or real-time sockets. Checking for new messages periodically is enough.
- No reply-by-email for now. Email notifications link back to the thread.

**After the meeting:** the thread stays open 7 days, then as read-only history on the checkout's page. Contact details are revealed by then, so people naturally move to their own channels.

### 9.9 Helping members who don't know their story (decided 2026-11-07)

- **"I don't have a story" is rarely true.** Members are professionals and students who've done real work: even a freshman can talk about a high school project. When answers run thin, the usual cause is a question that didn't land.
- **So the fix is better questions, not a softer app.** The first draft (situation cards, small everyday questions, a "mirror" playing back what's unusual) was dropped: the mirror read as flattery, and the rest treated members as more lost than they are.
- **A fork at the start would sort people badly**, so the interview adapts by itself, and "Skip" lets the member move past any question.
- **This is a first-class part of the interview**, and it fixes a known weak spot: quiet members reaching the question cap with too little material.
- **Sparks and growing the book come later** because they need the shelf, checkouts and "Did you meet?" to exist first. Together they make building your story continue after the first interview.

## 10. Considered and dropped

| Idea | Why it was dropped |
| --- | --- |
| Matching people on similar past or future experiences | Not the use case; Trove is about meeting new people |
| A "stories" angle as the main difference from LinkedIn | LinkedIn already has too many story posts. Not performing is the difference |
| The map concept (geographic, experience and personal maps) | Explored; the team prefers books |
| Dinner tables, letters, time bank, passport, radio | Explored; none fit |
| Genres, on the cover or as shelves | Chapters vary too much for one genre per book |
| Several books per person | One book at a time keeps people from showing off range |
| Pen names as the default | Most people would pick their real name anyway |
| First names only until a mutual yes | Cost trust with alumni; full names with contact on a yes instead (§9.1) |
| A holds queue where the author picks who gets each copy | Felt like picking winners, and added a step (§9.6) |
| Friends lists and follows | They bring back counts and performing |
| Requests tied to one chapter, written as "margin notes" | Too complicated; a reader may want several chapters |
| Blocking job or referral asks | We won't police how people use requests |
| Showing when a book is fully checked out, or a "watch" list | Makes a popularity score out of scarcity |
| Reader's notes and acknowledgments | People keep talking through their own channels after a yes |
| Readings as events | Not now |
| Branches or affiliation badges, including CWRU | Nobody's place is shown to others; a book stands on what's in it |
| The book slowly becoming a real written book over years | Not needed; we're not planning for multi-year use |

## 11. Decision log

Kept as it was decided at the time. Where a line here differs from the sections above, the sections are current.

- **2026-11-05, first session:**
  - Renamed to Trove and committed to the book pivot.
  - Chose non-performative as the core difference.
  - Set the use case: meeting people who open opportunities.
  - Hidden names; video by default.
  - Chose "you are the author of your unwritten book" as the core concept (retired 2026-12-13 for "Your next chapter, from someone who lived it.").
  - Decided the first set of book, discovery, request and reading rules.
- **2026-11-05, second session:**
  - Confirmed:
    - first names on books
    - no CWRU branch or badge
    - the résumé rule
    - one pool of chapters behind three titles
    - no friends or follows
    - keep the queue, hide the scarcity
    - meetings arranged in the app, kept light
  - Approved small, request-scoped messaging in the app (§9.8).
- **2026-11-05, repo setup:**
  - Stay on MongoDB (low traffic expected; Postgres considered and declined).
  - Rebuild Trove from scratch in the same repo. FoundersCircle is tagged `founderscircle-v1`; only sign-in, email and the Claude client were carried over.
- **2026-11-06, the book model (B1):**
  - No pen names; books show the first name only.
  - Settled what a book holds, who sees what, and how sample books work (§3).
- **2026-11-06, the interview (I1, I2):**
  - First version settled (§4): conversation, moments-first questions, three phases, reader lens in the generator, voice, autosave, the reveal and review.
  - Interactive layer (margin notes, bursts and the rest) on hold until the interview works.
  - Screens: interview direction A, "The question band".
- **2026-11-07, names and checkout (after talking with our advisor):**
  - Books show full names; employer, title and links stay off the book; contact details only when the author accepts (§9.1).
  - Checkout is one step: check out with a message, the author accepts or declines, the reading, the return. The holds queue is gone; copies stay private and a fully lent book quietly leaves the shelf (§6, §9.6).
- **2026-11-07, the blurb (T13):**
  - Blurb: 2–4 sentences, first person, written with the draft, shown in review and on the book.
- **2026-11-07, members who don't know their story:**
  - Approved the adaptive interview (§4, §9.9, I4): one pipeline, prompted mode, the mirror and "Help me find it".
  - Revised after seeing the screens: no mirror, no situation cards, no small-talk questions or reassurance copy. Thin answers get sharper, professional questions, and a quiet "Skip" replaces "Help me find it" (an "Ask me another way" button was tried and dropped).
  - Sparks from other books and each reading growing the book are planned for after the whole loop works (I5, I6).
- **2026-11-07, checkout limits (C1, Ellie):**
  - 3 open checkouts per reader; pending and accepted checkouts both use a copy; unanswered checkouts close after 7 days.
  - After a decline or expiry, the same book can be checked out again after 30 days; readers can cancel an unanswered checkout; authors get an email for each new checkout (§6).
  - Your own book must be on the shelf before you check one out; authors see the reader's book when deciding.
- **2026-11-10, account basics (A1, Daniel):**
  - Contact details: the sign-in email is always shared on a yes; a LinkedIn profile link and a phone number are optional, and each is shared only if the member adds it. No separate contact email for now.
  - Checked lightly: LinkedIn must be an `https://linkedin.com/in/...` link, and a phone number has 7 to 15 digits. We never check that a number works.
  - One email switch (checkouts and messages). Account emails, like the welcome message, are sent either way.
  - Deleting an account is permanent and asks the member to type their email. It removes the account, sessions and the member's book. (The first version kept accepted checkouts for the other person as "a former member"; changed on 2026-11-16, below.) Each feature cleans up its own data through `auth.on_account_deleted`.
- **2026-11-16, deleting an account removes everything (Daniel):** when a member deletes their account, everything that belongs to them goes: the account, sessions, book, and every checkout and meeting they were in, for both people. Accepted checkouts and past meets do not stay behind for the other person. This keeps one rule for every feature and frees any copy the member had taken.
- **2026-11-16, arranging the meeting (M1, Daniel):**
  - A meeting belongs to one accepted checkout, and only the two people on it can see it. Before the author says yes there is nothing to arrange.
  - Each person offers up to 5 start times, each 30 minutes. The app shows which ones both offered; either person can confirm any offered time that is still ahead, and can change it later.
  - Times are shown in each person's own time zone. Emails use the zone the browser reports, or Cleveland time until it has.
  - The video link must start with `https://`. A place to meet is an optional short note for people who are both nearby.
  - The calendar invite (.ics) is a download for each person. Nobody is emailed when a time is confirmed; that waits on messages (C3).
  - Deleting an account removes the member's meetings, for both people, through `auth.on_account_deleted`.
  - One reminder email per person, sent once the meeting is within 24 hours. It respects the email switch. The app checks every 10 minutes, so it goes out even if nobody opens a page.
- **2026-11-16, the reveal (C2, Ellie):**
  - On accept, both people see each other's contact details on the Checkouts page (the sign-in email, plus LinkedIn and phone if added), read fresh from Settings.
  - Both get an email that only links to Trove; contact details are never copied into emails. It respects each member's email switch.
- **2026-11-18, messages (C3, Ellie):**
  - The thread opens on accept and becomes read-only history after the reading; 2,000 characters a message, 30 an hour per person.
  - The new-message email names the sender and links to the thread, at most one per 10 minutes per thread; it respects the email switch.
  - Its own page, app notes other features can post (such as a confirmed meeting time), and a private "New message" marker (§6).
- **2026-11-18, "Did you meet?" and Past meets (C4, Ellie):**
  - Asked after the confirmed meeting time (or 14 days after the yes); Yes / Not yet / No; the first Yes or No returns the copy; unanswered copies return after 14 days (closing that open question in §6).
  - A Past meet needs a Yes and no No, and both people get it, with name, book, contacts and the read-only conversation. In the app only for now (§8).
- **2026-12-07, checkouts v2 (Josef, from the checkout edge-case boards):**
  - Free time replaces offered slots; the reader picks a half-hour inside the author's stretches (§7).
  - Check out opens the checkout's page with the Librarian's start; the reader can write before the yes (§6).
  - Either person can cancel after the yes; Report a problem goes to the Trove team only, and authors can block a reader from their book (§6).
  - A confirmed half-hour is taken in the author's other checkouts (§7).
  - An unanswered "Did you meet?" returns the copy 7 days after the meeting. After a Past meet, the conversation stays open 7 days, then reads only. The same author can be checked out again after a reading, under the 30-day rule (§6, §8).
  - When the other person deletes their account, the checkout closes with one line on the index. Past meets covers both sides. Your turn / Their turn stay as private figures (§6, §8).
- **2026-12-07, every checkout board approved for build (Josef):**
  - The ends table: what each end leaves in the conversation, how long it stays open, and when the reader can check out again. The conversation stays open 7 days after any end that follows the yes (§6).
  - A report with cancel, or a block, closes the conversation at once for both; after any report neither person can check out the other's book (§6).
  - Check out again continues the same page and conversation under a New checkout rule (§6).
  - Lines record actions only; reminders are email only. Messages are up to 1,000 characters (§6).
  - The author's free time is hers across her checkouts, painted as she says yes (§7). Past meets is a section with Show all, not a page (§8).
- **2026-12-14, visitors search (Josef):** signed out, the Librarian answers 3 searches a day per browser, with bill
  guards of 10 a day per address and 300 across the site; then Join. Reverses 2026-12-06's "search needs an account"
  (§5).
