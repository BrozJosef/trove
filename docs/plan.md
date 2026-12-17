# What's next

The December demo is done and the whole loop works: sign up, the interview, a book on the shelf, search, checking a
book out, messages, the meeting, "Did you meet?" and Past meets. The plan that got there is in
[the archive](archive/plan-2026-11.md).

**No tasks are assigned.** Anyone may propose and build something. [CONTRIBUTING.md](../CONTRIBUTING.md) says what
needs a yes first. The live list of who is doing what is the repository's
[issues](https://github.com/r6vie/senior_capstone/issues) and
[pull requests](https://github.com/r6vie/senior_capstone/pulls), not this file.

## What helps most now

**Leaning, not yet agreed by the team.** Trove works; what it lacks is proof that people use it. Given the choice,
prefer work that brings one real conversation closer:

1. A real member gets from the front page to a finished book without help.
2. People whose books are already on the shelf can claim, correct or remove them, and answer.
3. A reader finds the right person, asks, and the two of them meet.
4. We can tell where people stop, without counting anything in public.

New decoration, extra settings and more steps before someone sees their book pull the other way.

## Known loose ends

Small, real, and free to take. Open an issue when you start one.

- A book made for someone who hasn't joined can't be claimed or corrected by them on the
  site. They can only write to us to have it taken down.
- "Sparks" was dropped in November, but its routes, its collection and a preview page are still in the code.
- `GET /discovery/search`, the first version of search, is no longer used by the site.
- Signing in still returns an `access_token` beside the cookie. Nothing on the site needs it.
- Recommending a book to someone you've met was planned and never built.
- What happens to a report a member sends isn't designed; reports are only stored.
- `claude-opus-5-5` can still be set by hand as the app's model. The rule is that the app never uses it.

## Questions for the team

Nobody should build around these until they're answered. Record the answer in [trove.md](trove.md).

- **Should joining stay limited to people who studied at CWRU?** For now it will be (Josef, 2026-12-16; trove.md §9.2),
  to be discussed again. It also shuts out university staff who never studied there.
- **What are the shelf's categories,** and does a book show a stage such as "student"? (trove.md §3, §5)
