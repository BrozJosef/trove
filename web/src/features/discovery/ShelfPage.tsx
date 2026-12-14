import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useNavigationType, useParams } from "react-router-dom";
import { BUSY_LINE, pageErrorKind, requestRef } from "../../api/errors";
import { artFor, loadArt } from "../../ui/art/bookArt";
import { Button } from "../../ui/Button";
import { type ErrorKind, ErrorPage } from "../../ui/ErrorPage";
import { afterFirstScreen, PageLoading } from "../../ui/Loading";
import { useNarrow } from "../../ui/useNarrow";
import { useAuth } from "../auth/AuthProvider";
import type { Shelving } from "../interview/shelveAway";
import { BayBack } from "./BayBack";
import { BookObject } from "./BookObject";
import { type BookCard, type BookOrigin, BookReader } from "./BookReader";
import { useBookmarks } from "./bookmarks";
import { loadBook, loadedOwnBook, loadOwnBook } from "./bookPreload";
import { FrontDesk, preloadFrontDesk } from "./FrontDesk";
import { LibrarianMark } from "./LibrarianMark";
import { fadeLeavingBook } from "./PhoneReader";
import { useRaysClearOfWords } from "./raysClear";
import { HeroBook, settleFlat, unsettle } from "./search/HeroBook";
import { usePartnerShelves } from "./usePartnerShelves";
import { useBookState, usePick } from "./usePick";
import { useShelf } from "./useShelf";
import { useThemeShelves } from "./useThemeShelves";
import { WishlistShelf } from "./WishlistShelf";
import "./ShelfPage.css";
import { usePageTitle } from "../../ui/usePageTitle";
import { ReadingMark } from "./ReadingMark";
import { useRecommendation } from "./useRecommendation";

/** How long the hero may wait in quiet paper before it says the Librarian is looking: past the usual answer. */
const LOOKING_AFTER_MS = 700;

/** Whether `on` has held for `ms`: false again as soon as it stops. */
function useLate(on: boolean, ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!on) return;
    const timer = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on && late;
}

/** The band's words when there is no book to show: the shelf is empty, or no book could be read. */
function pickPromotion(failed: boolean, busy: boolean) {
  if (busy)
    return {
      empty: false,
      title: "The library is busy",
      reason: "Try again in a minute.",
      action: "Try again",
    };
  return failed
    ? {
        empty: false,
        title: "The Librarian is still looking",
        reason: "Your shelves are ready while the Librarian tries again.",
        action: "Try again",
      }
    : {
        // No book can be checked out: the band has the Librarian reading in the book's place.
        empty: true,
        title: "The next story is coming",
        reason: "I’m reading the newest books on the shelf. My next pick will be waiting here.",
        action: null,
      };
}

function Arrow({ back }: { back?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      aria-hidden="true"
    >
      <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

/** A shelf: its name and rule, arrows that move the row in place a book at a time, and the books on
 * one ink ledge, in the bay (BayBack.tsx). The next book peeks in at the edge. There is no separate "whole shelf" page. */
function ShelfRow({ name, children, busy }: { name: string; children: ReactNode; busy?: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  // Read on every scroll event, so it renders only when an end is reached or left.
  const look = useCallback(() => {
    const element = row.current;
    if (!element) return;
    const max = element.scrollWidth - element.clientWidth;
    const start = element.scrollLeft <= 1;
    const end = element.scrollLeft >= max - 1;
    setEnds((now) => (now.start === start && now.end === end ? now : { start, end }));
  }, []);

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    look();
    element.addEventListener("scroll", look, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(look);
    observer?.observe(element);
    return () => {
      element.removeEventListener("scroll", look);
      observer?.disconnect();
    };
  }, [look]);
  // Books arrive after the first look, so look again when they do.
  // biome-ignore lint/correctness/useExhaustiveDependencies: children changing is what calls for a new look
  useEffect(look, [children]);

  function step(direction: 1 | -1) {
    const element = row.current;
    if (!element) return;
    const padding = Number.parseFloat(getComputedStyle(element).paddingLeft) || 0;
    const left = element.getBoundingClientRect().left;
    const stops = [...element.children].map(
      (child) => child.getBoundingClientRect().left - left + element.scrollLeft - padding,
    );
    const at = element.scrollLeft;
    const target =
      direction > 0
        ? stops.find((stop) => stop > at + 1)
        : [...stops].reverse().find((stop) => stop < at - 1);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({
      left: Math.max(0, target ?? (direction > 0 ? at : 0)),
      behavior: reduce ? "auto" : "smooth",
    });
  }

  return (
    <section className="shelf-row" aria-label={name} aria-busy={busy}>
      <div className="shelf-head">
        <h2 className="shelf-name">{name}</h2>
        <div className="shelf-nav">
          <button
            type="button"
            aria-label={`Earlier books on ${name}`}
            disabled={ends.start}
            onClick={() => step(-1)}
          >
            <Arrow back />
          </button>
          <button
            type="button"
            aria-label={`More books on ${name}`}
            disabled={ends.end}
            onClick={() => step(1)}
          >
            <Arrow />
          </button>
        </div>
      </div>
      <div className="shelf-books" ref={row}>
        <BayBack row={row} books={children} />
        {children}
      </div>
      <div className="ledge ledge-bay" />
    </section>
  );
}

/** Whether the book at this address failed to load as a page: gone or not yours (lost), the server broke, or the
 *  call never reached it (offline). `own`: lost, but the member's own book, off the shelf, which is theirs to read on My book. */
/** A short window: the hero's cover smaller (ShelfPage.css, "A short window"). */
const SHORT_WINDOW = "(min-width: 720px) and (max-height: 700px)";

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => Boolean(window.matchMedia?.(query).matches));
  useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return;
    const change = () => setMatches(list.matches);
    change();
    list.addEventListener?.("change", change);
    return () => list.removeEventListener?.("change", change);
  }, [query]);
  return matches;
}

function useBookFailed(
  bookId: string | undefined,
): { kind: ErrorKind; own?: boolean; ref: string | null; retry: () => void } | null {
  const [failed, setFailed] = useState<{
    id: string;
    kind: ErrorKind;
    own?: boolean;
    ref: string | null;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt asks again
  useEffect(() => {
    if (!bookId) return;
    let stale = false;
    loadBook(bookId)
      .then(({ data, error, response }) => {
        if (stale || data) return;
        const kind = pageErrorKind(error, response);
        if (kind === "away") return;
        if (kind !== "lost") {
          setFailed({ id: bookId, kind, ref: requestRef(response) });
          return;
        }
        // Not on the shelf for anyone else, but an author's own unshelved book is theirs on My book (QC 2026-12-07).
        loadOwnBook()
          .catch(() => null)
          .then((own) => {
            if (!stale)
              setFailed({ id: bookId, kind: "lost", own: own?.id === bookId, ref: requestRef(response) });
          });
      })
      .catch(() => {
        if (!stale) setFailed({ id: bookId, kind: "offline", ref: null });
      });
    return () => {
      stale = true;
    };
  }, [bookId, attempt]);
  if (!failed || failed.id !== bookId) return null;
  return {
    ...failed,
    retry: () => {
      setFailed(null);
      setAttempt((count) => count + 1);
    },
  };
}

/** The book screen's faces the shelf itself may not have used yet. */
const READER_FONTS = ['400 1em "Newsreader"', '600 1em "Barlow Condensed"', '600 1em "IBM Plex Sans"'];

export function ShelfPage() {
  const shelf = useShelf();
  const { user, loading: signingIn, unsure, retry: retryAccount } = useAuth();
  const member = Boolean(user);
  const bookmarks = useBookmarks(user?.id ?? null);
  const partnerRead = usePartnerShelves();
  const themeRead = useThemeShelves();
  const partnerShelves = partnerRead ?? [];
  const themeShelves = themeRead ?? [];
  // The library is empty only when every shelf is: Recently added leaves out partner books, so it alone can be.
  const otherBooks = partnerShelves.length > 0 || themeShelves.length > 0;
  const libraryEmpty = partnerRead !== null && themeRead !== null && !otherBooks;
  const bookState = useBookState(member);
  // The band always recommends a real book from the library (Josef, 2026-12-07). Once the member's book is on the
  // shelf it is the Librarian's recommendation, picked against it; everyone else, visitors too, gets the library's
  // general pick, one book for the week. A shelved member whose recommendation couldn't be made gets the pick too.
  const shelved = member && bookState.state === "shelved";
  const known = !signingIn && (!member || bookState.state !== undefined);
  const librarian = useRecommendation(shelved);
  // The hero's red button asks to check out, so a book that can't be checked out (unclaimed or a sample) is never
  // featured. The server already leaves them out; this holds the line if an old answer slips through.
  const recommendation =
    shelved &&
    librarian.recommendation?.state === "recommendation" &&
    librarian.recommendation.book?.can_check_out
      ? librarian.recommendation
      : null;
  const unrecommended =
    shelved && !librarian.busy && !recommendation && Boolean(librarian.recommendation || librarian.error);
  const picking = known && (!shelved || unrecommended);
  const picked = usePick(picking);
  // A phone's caption is the short "Recommended", so the cover beside it can be bigger (Josef, 2026-12-07).
  const narrow = useNarrow();
  const shortWindow = useMedia(SHORT_WINDOW);
  const [ownBookId, setOwnBookId] = useState(() => loadedOwnBook()?.id ?? null);
  const { bookId } = useParams();
  const bookFailed = useBookFailed(bookId);
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const selected = location.state as {
    card?: BookCard;
    origin?: BookOrigin;
    fromShelf?: boolean;
    /** Which copy was opened: a book can stand on more than one shelf, and only that copy leaves its place. */
    place?: string;
    /** Opened from another page (a request's "Their book"): closing goes back there, not to the shelf. */
    back?: string;
    /** Just put on the shelf from the interview: the book screen closes it onto a book below the foot of the
     *  screen, so it falls away as it closes (interview/shelveAway.ts). */
    shelving?: Shelving;
  } | null;
  const shelving = bookId && selected?.shelving?.book.id === bookId ? selected.shelving : undefined;
  const standIn = useRef<HTMLDivElement>(null);
  // The book the book screen closes onto, as it does onto a book on the shelf (BookReader.tsx, data-reader-source).
  // biome-ignore lint/correctness/useExhaustiveDependencies: marked again whenever a new one is drawn
  useEffect(() => {
    standIn.current?.querySelector(".book")?.setAttribute("data-reader-source", "");
  }, [shelving]);
  // The copy that is out: the one opened, while its book is open (none for a book opened from a link).
  const outPlace = bookId && selected?.card?.id === bookId ? selected.place : undefined;
  // An open book names the tab; the title is known only when it was opened from the shelf.
  usePageTitle(bookId && selected?.card?.id === bookId ? selected.card.title : "Shelf");
  // Never the member's own book: it is in the block under the band. The server already gives its author the week's
  // runner-up; this holds the line if an old answer slips through.
  const general = picking && picked.pick?.book && picked.pick.book.id !== ownBookId ? picked.pick : null;
  const featured = recommendation?.book ?? general?.book ?? undefined;
  // Too many requests, with no book to feature: the hero alone says so, with one Try again for the whole page, and
  // the shelves hold no second message (QC 2026-12-06).
  const tooBusy = !featured && (picked.busy || shelf.error === BUSY_LINE);
  // Short of a book or a real answer (the pick came with nothing to feature, or failed), the hero is still on its
  // way: who is reading, their book's state, the recommendation or the pick. Meanwhile the band holds its place as
  // quiet paper with no words, so a normal load never flashes an empty state first (QC, 2026-12-10).
  const waiting = !featured && !tooBusy && !picked.error && !(picking && picked.pick);
  // While the Librarian reads the shelves against a member's book for the first time, the band holds only its
  // spectacles and "The Librarian is looking"; the book then arrives under the same row (UI Design, 2026-12-07).
  // Only a wait that lasts says so. A recommendation that comes back unavailable hands over to the pick: the
  // Librarian keeps looking until it comes.
  const looking = useLate(waiting && shelved, LOOKING_AFTER_MS);
  const quiet = waiting && !looking;
  const promotion = tooBusy
    ? pickPromotion(true, true)
    : pickPromotion(Boolean(picked.error || (shelved && librarian.error)), picked.busy);
  const empty = !featured && !waiting && promotion.empty;
  // The title, cover, line and button fade in only when they follow the looking row, not on a plain page load.
  const lookedFirst = useRef(false);
  if (looking) lookedFirst.current = true;
  const arriving = Boolean(featured) && lookedFirst.current;
  // The pick's line is a quote from the book's own chapters; a recommendation's is the Librarian's reason.
  const line = recommendation
    ? (recommendation.reason ?? featured?.blurb ?? promotion.reason)
    : general?.quote
      ? `“${general.quote}”`
      : (featured?.blurb ?? promotion.reason);
  // The hero is drawn once it is known: who is looking, their book's state and the pick.
  const heroKnown = known && (!picking || Boolean(picked.pick || picked.error));
  // Once the page is up the hero waits in place (the looking row), and never hides the whole page again.
  const heroShown = useRef(false);
  if (heroKnown) heroShown.current = true;
  const hero = useRef<HTMLElement>(null);
  useRaysClearOfWords(hero, `${featured?.id}|${featured?.title}|${line}|${narrow}|${heroKnown}|${empty}`);

  function bounds(element: HTMLElement): BookOrigin {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  }

  // Whether a book is the member's own decides its button, so it is known before any book opens.
  useEffect(() => {
    if (!member) return;
    let live = true;
    // The block under the band reads its own parts now too, at the same time as the book state it waits for.
    preloadFrontDesk();
    loadOwnBook().then((own) => live && setOwnBookId(own?.id ?? null));
    return () => {
      live = false;
    };
  }, [member]);

  // The book screen's own type (its serif, the chapter numbers, the bold sans), fetched once the shelf is up and the
  // browser is idle, so opening a book never waits on a font or swaps one in mid-flight.
  useEffect(() => {
    let live = true;
    afterFirstScreen().then(() => {
      const fonts = typeof document === "undefined" ? undefined : document.fonts;
      if (!live || !fonts) return;
      const load = () => {
        for (const font of READER_FONTS) fonts.load(font).catch(() => undefined);
      };
      if (typeof requestIdleCallback === "function") requestIdleCallback(load, { timeout: 2_000 });
      else setTimeout(load, 200);
    });
    return () => {
      live = false;
    };
  }, []);

  /** Pointed at or focused: fetch its contents and decode its art ahead of a likely opening. */
  function interest(id: string, design?: string | null) {
    loadBook(id);
    loadArt(artFor(id, design));
  }

  function open(book: BookCard, element: HTMLElement, place: string) {
    // On touch there was no pointing first: fetch now, while the book waits closed in its place.
    interest(book.id, book.design);
    if (bookId) fadeLeavingBook();
    navigate(`/books/${encodeURIComponent(book.id)}`, {
      state: { card: book, origin: bounds(element), fromShelf: true, place },
      // Tapped while the last book was still flying home: this one takes its place, so closing it comes back here.
      replace: Boolean(bookId),
    });
  }

  // On a wide screen the recommended book is the search pick's 3D book (HeroBook), at its rest. It opens as it does
  // in search: turned square to the screen, the flight starts from its flat cover, and it turns back to rest once
  // the book is closed.
  const heroFront = useRef<HTMLDivElement>(null);
  const heroSettle = useRef<Animation | null>(null);
  function openHero(book: BookCard) {
    const front = heroFront.current;
    if (!front || heroSettle.current) return;
    // The book pressed, for the book screen to start from exactly as it is drawn (BookReader.tsx).
    for (const old of document.querySelectorAll("[data-reader-source]"))
      old.removeAttribute("data-reader-source");
    front.querySelector(".book")?.setAttribute("data-reader-source", "");
    interest(book.id, book.design);
    const flat = settleFlat(front);
    if (!flat) {
      open(book, front, `recommendation/${book.id}`);
      return;
    }
    heroSettle.current = flat;
    flat.finished.then(
      () => open(book, front, `recommendation/${book.id}`),
      () => {
        heroSettle.current = null;
      },
    );
  }
  useEffect(() => {
    if (bookId) return;
    unsettle(heroSettle.current);
    heroSettle.current = null;
  }, [bookId]);
  const heroWidth = 176 * (shortWindow ? 0.82 : 1.08);

  /** Closed and gone below the screen: the shelf is left showing. */
  function shelvedOnto() {
    navigate("/", { replace: true });
  }

  function dismiss() {
    if (selected?.fromShelf) navigate(-1);
    else if (selected?.back && location.key !== "default") navigate(-1);
    else if (selected?.back) navigate(selected.back, { replace: true });
    else navigate("/", { replace: true });
  }

  // A book that is gone, or never was, is "not on the shelf" (ErrorPages), not a reader opened on nothing.
  if (bookFailed?.own) return <Navigate to="/my-book" replace />;
  if (bookFailed)
    return <ErrorPage kind={bookFailed.kind} refId={bookFailed.ref} onRetry={bookFailed.retry} />;

  // The shelf itself couldn't load (the API down, say): one error page with one Try again, never a band and a shelf
  // each saying so (QC 2026-12-08). Busy has its own line in the hero.
  if (shelf.failed && shelf.books.length === 0)
    return (
      <ErrorPage
        kind={shelf.failed.kind}
        refId={shelf.failed.ref}
        onRetry={() => {
          if (unsure) void retryAccount();
          shelf.loadMore();
          if (picking) picked.retry();
          else if (shelved) void librarian.retry();
        }}
      />
    );

  return (
    <div className="shelf-page">
      <main>
        {/* The first shelf of books is what the page is for; the Librarian's pick fills its own band later. */}
        {((shelf.busy && shelf.books.length === 0 && !shelf.error) || !heroShown.current) && <PageLoading />}
        {/* The compact hero (Josef, 2026-12-05): the words on the left and the pick's cover on the right, on rays
            that converge on it and fade out before the words. On a phone the cover sits beside the title, and the
            reason and the button run the full width under both. */}
        <section
          ref={hero}
          className={empty ? "feature feature-empty dark" : "feature dark"}
          aria-labelledby={quiet ? undefined : looking ? "feature-mark-words" : "feature-title"}
          aria-busy={(picking ? !heroKnown : shelved && librarian.busy) || undefined}
          data-arriving={arriving || undefined}
        >
          <div className="feature-head">
            <div className="feature-text">
              {/* The Librarian's spectacles where the caption chip was, the words centred on their face (D, Josef
                  2026-12-07). */}
              {(featured || looking) && (
                <span className="feature-mark">
                  <LibrarianMark />
                  <span id="feature-mark-words">
                    {looking
                      ? "The Librarian is looking"
                      : narrow
                        ? "Recommended"
                        : "The Librarian recommends"}
                  </span>
                </span>
              )}
              {!looking && !quiet && (
                <h1 id="feature-title" className="page-title">
                  {featured?.title ?? promotion.title}
                </h1>
              )}
              {featured && <p className="feature-author">by {featured.author_name}</p>}
            </div>
            {featured && (
              <div className="feature-book">
                <div className="feature-rays" aria-hidden="true">
                  <div className="burst" />
                </div>
                {narrow ? (
                  <BookObject
                    id={featured.id}
                    design={featured.design}
                    book={{ title: featured.title, authorName: featured.author_name }}
                    out={outPlace === `recommendation/${featured.id}`}
                    onOpen={(element) => open(featured, element, `recommendation/${featured.id}`)}
                    onInterest={() => interest(featured.id, featured.design)}
                    featured
                  />
                ) : (
                  <button
                    type="button"
                    className="feature-hero-open"
                    aria-label={`${featured.title}, by ${featured.author_name}`}
                    onClick={() => openHero(featured)}
                    onPointerEnter={() => interest(featured.id, featured.design)}
                    onFocus={() => interest(featured.id, featured.design)}
                  >
                    <HeroBook
                      key={featured.id}
                      ref={heroFront}
                      card={featured}
                      width={heroWidth}
                      arrival={{ kind: "still" }}
                    />
                  </button>
                )}
              </div>
            )}
          </div>
          {!looking && !quiet && <p className="voice feature-reason">{line}</p>}
          {empty && (
            <>
              <div className="feature-rays" aria-hidden="true">
                <div className="burst" />
              </div>
              <div className="feature-empty-art">
                <ReadingMark />
              </div>
            </>
          )}
          <div className="feature-action">
            {featured && (
              <Button
                onClick={(event) =>
                  // The book flies from its cover, not from the button.
                  narrow
                    ? open(
                        featured,
                        event.currentTarget
                          .closest(".feature")
                          ?.querySelector<HTMLButtonElement>(".feature-book .book") ?? event.currentTarget,
                        `recommendation/${featured.id}`,
                      )
                    : openHero(featured)
                }
              >
                {/* While no book can be checked out, the pick is a partner book to read (Josef, 2026-12-14). */}
                {featured.can_check_out ? "Ask to check out" : "Open the book"}
              </Button>
            )}
            {!featured && !quiet && promotion.action && (
              <Button
                onClick={() => {
                  if (tooBusy && shelf.error) shelf.loadMore();
                  if (picking) picked.retry();
                  else if (!tooBusy) void librarian.retry();
                }}
              >
                {promotion.action}
              </Button>
            )}
          </div>
        </section>

        {member && bookState.state && <FrontDesk state={bookState.state} onChanged={bookState.reload} />}

        <div className="shelves">
          {/* No empty row (and its arrows) for a shelf that couldn't load. */}
          {(shelf.books.length > 0 || (!shelf.error && (shelf.busy || libraryEmpty))) && (
            <ShelfRow name="Recently added" busy={shelf.busy}>
              {shelf.books.map((book) => (
                <BookObject
                  key={book.id}
                  id={book.id}
                  design={book.design}
                  book={{ title: book.title, authorName: book.author_name }}
                  out={outPlace === `recent/${book.id}`}
                  onOpen={(element) => open(book, element, `recent/${book.id}`)}
                  onInterest={() => interest(book.id, book.design)}
                  shelf
                />
              ))}
            </ShelfRow>
          )}
          {/* The theme shelves (Josef, 2026-12-09): Recently added, these six, the partners, then the Wishlist. */}
          {themeShelves.map((theme) => (
            <ShelfRow key={`theme:${theme.key}`} name={theme.title}>
              {theme.books.map((book) => (
                <BookObject
                  key={book.id}
                  id={book.id}
                  design={book.design}
                  book={{ title: book.title, authorName: book.author_name }}
                  out={outPlace === `theme:${theme.key}/${book.id}`}
                  onOpen={(element) => open(book, element, `theme:${theme.key}/${book.id}`)}
                  onInterest={() => interest(book.id, book.design)}
                  shelf
                />
              ))}
            </ShelfRow>
          ))}
          {/* Partner shelves (Josef, 2026-12-09): a title and the books, nothing else about the partner; only with books. */}
          {partnerShelves.map((partner) => (
            <ShelfRow key={partner.key} name={partner.title}>
              {partner.books.map((book) => (
                <BookObject
                  key={book.id}
                  id={book.id}
                  design={book.design}
                  book={{ title: book.title, authorName: book.author_name }}
                  out={outPlace === `${partner.key}/${book.id}`}
                  onOpen={(element) => open(book, element, `${partner.key}/${book.id}`)}
                  onInterest={() => interest(book.id, book.design)}
                  shelf
                />
              ))}
            </ShelfRow>
          ))}
          {/* The member's Wishlist (named so by Josef, 2026-12-09; bookmarks inside), last of all and only while there is one, newest first (decisions.md, 2026-12-09). */}
          <WishlistShelf books={bookmarks.books} holding={Boolean(bookId)}>
            {(shown) => (
              <ShelfRow name="Wishlist">
                {shown.map((book) => (
                  <BookObject
                    key={book.id}
                    id={book.id}
                    design={book.design}
                    book={{ title: book.title, authorName: book.author_name }}
                    out={outPlace === `bookmarks/${book.id}`}
                    onOpen={(element) => open(book, element, `bookmarks/${book.id}`)}
                    onInterest={() => interest(book.id, book.design)}
                    shelf
                  />
                ))}
              </ShelfRow>
            )}
          </WishlistShelf>
          <div className="shelf-feedback">
            {shelf.busy && <p role="status">Loading books…</p>}
            {shelf.error && !tooBusy && (
              <div className="message message-error" role="alert">
                <p>{shelf.error}</p>
                <Button variant="secondary" onClick={shelf.loadMore} disabled={shelf.busy}>
                  Try again
                </Button>
              </div>
            )}
            {!shelf.busy && !shelf.error && !shelf.books.length && libraryEmpty && (
              <div className="empty">
                <h3>No books on the shelf yet.</h3>
                <p>Published books will appear here.</p>
                <Button variant="secondary" onClick={shelf.loadMore}>
                  Refresh shelf
                </Button>
              </div>
            )}
            {shelf.next && !shelf.error && (
              <Button
                variant="secondary"
                onClick={shelf.loadMore}
                disabled={shelf.busy}
                aria-busy={shelf.busy}
              >
                Load more books
              </Button>
            )}
          </div>
        </div>
      </main>
      {shelving && (
        <div
          ref={standIn}
          className="shelve-stand"
          style={
            {
              left: shelving.closeTo.x,
              top: shelving.closeTo.y,
              "--bs": shelving.closeTo.height / 257,
            } as CSSProperties
          }
        >
          <BookObject
            id={shelving.book.id}
            design={shelving.book.design}
            book={{ title: shelving.book.title, authorName: shelving.book.authorName }}
            rise={false}
          />
        </div>
      )}
      {bookId && (
        <BookReader
          key={bookId}
          bookId={bookId}
          card={
            selected?.card?.id === bookId
              ? selected.card
              : (shelf.books.find((book) => book.id === bookId) ??
                (shelving && {
                  id: shelving.book.id,
                  title: shelving.book.title,
                  author_name: shelving.book.authorName,
                  design: shelving.book.design as BookCard["design"],
                  cover_style: "cover-1",
                  blurb: null,
                  unclaimed: false,
                  can_check_out: false,
                }) ??
                undefined)
          }
          shelving={shelving && { over: shelving.over, closeTo: shelving.closeTo }}
          // Opened from the shelf, also in place of a book still flying home (a replace); never on back or forward.
          origin={navigationType !== "POP" ? selected?.origin : undefined}
          onDismiss={shelving ? shelvedOnto : dismiss}
        />
      )}
    </div>
  );
}
