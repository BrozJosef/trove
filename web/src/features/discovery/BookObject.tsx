import { useEffect, useRef, useState } from "react";
import { ArtImage } from "../../ui/art/ArtImage";
import { artFor, coverInk } from "../../ui/art/bookArt";
import { CoverTitle } from "../../ui/CoverTitle";
import { BookRibbon } from "./BookmarkButton";
import { useBookmarked } from "./bookmarks";

/** A shelf book waits this long for its art to show whole (ui/styles.css, "A book arrives whole"); on a connection
 *  slower than that it stands there as a paper book, and its art fades in when it comes. */
const WAIT_MS = 2500;

export function BookObject({
  id,
  design,
  book,
  size,
  out,
  onOpen,
  onInterest,
  shelf,
  featured,
  rise = Boolean(onOpen),
}: {
  /** Chooses the book's art (ui/art/bookArt.ts). */
  id: string;
  /** The design its author chose, if any. */
  design?: string | null;
  book: { title: string; authorName: string };
  size?: "lg";
  /** Open in front of the shelf: its place stays empty until it's put back. */
  out?: boolean;
  onOpen?: (element: HTMLButtonElement) => void;
  /** Pointed at or focused: likely to be opened, so its contents can be fetched ahead. */
  onInterest?: () => void;
  /** A book in a shelf's row, never drawn larger than the shelf book (198 px, 139 px on a phone): its cover may come
   *  from the shelf-size copy. Elsewhere a book can be scaled up, so it keeps the full cover. */
  shelf?: boolean;
  /** The book a screen is built around (the shelf's recommended book): its cover is fetched first. */
  featured?: boolean;
  /** Pointed at or focused, it rises and its cover opens a little (docs/design/system.md, "a book rises and opens on
   *  hover"): every book that opens the book screen. Choices that aren't books (the studio, the reveal) keep theirs. */
  rise?: boolean;
}) {
  const art = artFor(id, design);
  const bookmarked = useBookmarked(id);
  const front = useRef<HTMLSpanElement>(null);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const pending = () => front.current?.querySelector("[data-pending]");
    if (!pending()) return;
    const timer = setTimeout(() => {
      if (pending()) setLate(true);
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const small = shelf && size !== "lg" && art.shelfCover !== art.cover;
  const cover = (
    <span ref={front} className="book-cover" style={coverInk(art)}>
      <ArtImage
        className="book-art"
        src={art.cover}
        srcSet={small ? `${art.shelfCover} 352w, ${art.cover} 472w` : undefined}
        sizes={small ? "(max-width: 719px) 139px, 198px" : undefined}
        fetchPriority={featured ? "high" : undefined}
      />
      <CoverTitle title={book.title} />
      <span className="book-author">{book.authorName}</span>
    </span>
  );
  // The spine's copy: the cover's first 12.5px show, where no type reaches, so it carries the art alone.
  const spine = (
    <span className="book-cover" style={coverInk(art)}>
      <ArtImage
        className="book-art"
        src={art.cover}
        srcSet={small ? `${art.shelfCover} 352w, ${art.cover} 472w` : undefined}
        sizes={small ? "(max-width: 719px) 139px, 198px" : undefined}
      />
    </span>
  );
  const className = ["book", size === "lg" && "book-lg", rise && "book-rise"].filter(Boolean).join(" ");
  // A rising book is three layers on one lift: the back cover behind (white inside), the cover (it swings on its hinge) and a still
  // copy of the cover's first 12.5px, the spine, which stays square to the shelf. The real cover comes first, so
  // whatever measures a book's cover finds it.
  const body = rise ? (
    <>
      <span className="book-lift">
        {cover}
        {bookmarked && <BookRibbon />}
      </span>
      <span className="book-pages" aria-hidden="true" />
      <span className="book-spine" aria-hidden="true">
        {spine}
      </span>
    </>
  ) : (
    <>
      {cover}
      {bookmarked && <BookRibbon />}
    </>
  );
  if (!onOpen) {
    return (
      <div className={className} data-late={late || undefined} aria-hidden="true">
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={className}
      data-out={out || undefined}
      data-late={late || undefined}
      aria-label={`${book.title}, by ${book.authorName}${bookmarked ? ", on your wishlist" : ""}`}
      onClick={(event) => onOpen(event.currentTarget)}
      onPointerEnter={onInterest}
      onFocus={onInterest}
    >
      {body}
    </button>
  );
}
