import { Link } from "react-router-dom";
import { CONTACT_EMAIL, LEGAL_UPDATED, LegalPage, type LegalSection } from "./LegalPage";

// Written from what the code does (api/trove/*/__init__.py and each feature's account-deletion hook). When a
// feature starts keeping something new, or sends it somewhere new, this page changes with it.
const SECTIONS: LegalSection[] = [
  {
    id: "about",
    heading: "About this policy",
    body: (
      <>
        <p>
          Trove turns what a member knows into a book, and lets other members check that book out: a short
          video call with its author. This page says what Trove keeps to do that, who else handles it, what is
          public, and how to remove it.
        </p>
        <p>
          Trove is an independent project. It is not part of, run by or endorsed by Case Western Reserve
          University. Trove is run by the Trove team, a team of students. Questions about this policy go to{" "}
          {CONTACT_EMAIL}.
        </p>
      </>
    ),
  },
  {
    id: "collect",
    heading: "What Trove keeps",
    body: (
      <>
        <h3>Your account</h3>
        <ul>
          <li>
            Your first and last name, your email address, and your password, stored only as a one-way hash.
          </li>
          <li>Whether you have confirmed your email, your time zone, and whether you want emails.</li>
          <li>
            Your place in the CWRU community (student, alumni or both; members from before joining was limited
            to CWRU may have said they are not part of it), and, if you give them, your program, class year
            and your city and state. You choose these; nothing is worked out from your email address. We no
            longer ask whether you are a founder, but an answer given earlier is still kept on older accounts.
          </li>
          <li>
            The contact details you share once an author says yes: your email always, and a LinkedIn link and
            phone number if you add them.
          </li>
        </ul>
        <h3>Your résumé, if you add one</h3>
        <p>
          Trove reads the text out of the PDF and keeps that text, not the file. It is used to choose
          interview questions and to find the search facts below; nothing from it goes into your book. The
          text is deleted once your book is written, or 30 days after you last worked on an interview you
          haven’t finished.
        </p>
        <h3>Your interview and your book</h3>
        <ul>
          <li>The interview’s questions, your answers, and the notes the Librarian makes on them.</li>
          <li>
            Your book: its title, chapters, cover and your edits, and the questions and suggestions that help
            it grow.
          </li>
          <li>
            An answer you haven’t sent yet is kept in your own browser, not on Trove’s servers, until you send
            it.
          </li>
          <li>
            If you speak your answers, your browser’s own speech recognition turns them into text. Trove
            receives only the text. Your browser’s maker handles the audio under its own policy.
          </li>
        </ul>
        <h3>Checkouts, messages and meetings</h3>
        <ul>
          <li>
            Each checkout: who checked out which book, the note and any answers, its status and dates, and any
            report or block made on it.
          </li>
          <li>The messages in a checkout’s conversation.</li>
          <li>
            For a meeting: the times each person offered, your free time, the confirmed time, and any video
            link or place either of you adds.
          </li>
        </ul>
        <h3>Search and the Librarian</h3>
        <ul>
          <li>
            What you type into search is used to find books. The Librarian’s answers are kept for a week so
            the same search answers faster.
          </li>
          <li>A count of your Librarian searches in the past hour, to keep use fair.</li>
          <li>
            Search facts taken from your résumé and your answers, such as companies, fields, places and your
            time at CWRU. They help people find your book, and the Librarian may mention them when it suggests
            your book. They aren’t printed on it.
          </li>
          <li>
            If you search without an account: a count of your searches for 24 hours, kept for your browser
            and, in scrambled form, for your internet address.
          </li>
          <li>
            Topic tags and search words worked out from the chapters of books on the shelf, so search can find
            them.
          </li>
        </ul>
        <h3>Signing in and email</h3>
        <ul>
          <li>
            One sign-in cookie, which lasts 30 days, and, if you search without an account, one cookie that
            counts your searches, which lasts a year. Neither can be read by the page’s scripts. Trove uses no
            advertising or tracking cookies.
          </li>
          <li>Short-lived counts of sign-in and code attempts, to stop guessing.</li>
          <li>
            A record of the emails sent to you, so none is sent twice, and emails waiting to be sent again.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "public",
    heading: "What other people see",
    body: (
      <>
        <p>
          <strong>The shelf is public.</strong> Anyone can read the books on it, signed in or not, and search
          engines may list them. A book shows its title, cover, chapters and its author’s full name. Nothing
          else from your account or résumé appears on it: no employer, job title, links or contact details.
          The Librarian may also mention your search facts when it suggests your book to someone. Anyone can
          make a few searches a day without an account.
        </p>
        <p>
          <strong>Contact details are shared only on a yes.</strong> When an author accepts a checkout, the
          author and the reader see each other’s email, and the LinkedIn link and phone number each chose to
          share. Before that, and to everyone else, they stay hidden.
        </p>
        <p>
          When you check out a book, its author sees your full name, your note and, if it is on the shelf,
          your book.
        </p>
        <p>
          Never shown to other members: your answers, your résumé, your place in the CWRU community, your
          founder status, your messages with someone else, or any count of checkouts or copies.
        </p>
      </>
    ),
  },
  {
    id: "processors",
    heading: "Who else handles it",
    body: (
      <>
        <p>Trove uses four outside services. Each receives only what its job needs.</p>
        <ul>
          <li>
            <strong>MongoDB Atlas</strong> stores everything listed above.
          </li>
          <li>
            <strong>Anthropic</strong> provides the AI. It receives your interview answers and résumé text to
            ask questions and draft your book; what you type into search, with the text of books on the shelf,
            to find books; and the author’s chapters and your own book to suggest a start for a checkout note.
            Under its commercial terms, Anthropic doesn’t use this to train its models.
          </li>
          <li>
            <strong>Brevo</strong> delivers Trove’s emails. It receives your email address, your name and each
            email’s contents.
          </li>
          <li>
            <strong>Render</strong> runs Trove’s servers, so everything you send passes through it.
          </li>
        </ul>
        <p>Trove’s data is stored with these providers in the United States.</p>
        <p>
          The video call itself happens on whichever service the author’s link is for, such as Zoom or Google
          Meet, under that service’s own policy. Trove keeps only the link.
        </p>
      </>
    ),
  },
  {
    id: "email",
    heading: "Email",
    body: (
      <p>
        Trove emails you about your checkouts, new messages (who wrote, never what), and meeting reminders.
        You can turn these off in Settings, and each one has a link to stop them. Emails you need to get into
        your account, such as sign-up and password codes, are always sent.
      </p>
    ),
  },
  {
    id: "choices",
    heading: "Taking your book down",
    body: (
      <p>
        You can edit your book at any time. You can take it off the shelf: nobody new can check it out, and
        anything already arranged goes ahead. You can put it back in the same place later. Your contact
        details and email settings can be changed in Settings.
      </p>
    ),
  },
  {
    id: "delete",
    heading: "Deleting your account",
    body: (
      <>
        <p>
          You can delete your account in Settings. It can’t be undone. Deleting removes your account and
          sign-ins, your book, your interview and résumé text, your checkouts and meetings, and the
          conversations you were in, for the other person too, along with the search tags made from your book
          and the record of emails sent to you.
        </p>
        <p>
          A checkout still open with someone closes. They see one line saying a checkout with you was closed,
          with your full name and the book’s title, until they dismiss it or for 14 days at most. Search
          answers and the library’s weekly pick that quoted your book run out within a week.
        </p>
        <p>
          Deleted data may stay in routine backups for a limited time, until those backups are overwritten.
        </p>
      </>
    ),
  },
  {
    id: "unjoined",
    heading: "Books for people who haven’t joined",
    body: (
      <p>
        Some books on the shelf were made for people who haven’t joined Trove yet. AI drafted them from what
        each person said in public interviews, talks and articles. They show the person’s full name only, and
        nobody can check them out until that person joins. The person’s email and notes are kept privately for
        when they join. If a book was made for you and you want it taken down, write to {CONTACT_EMAIL} and
        the Trove team will take it down.
      </p>
    ),
  },
  {
    id: "age",
    heading: "Age",
    body: <p>Trove is for people aged 16 and over.</p>,
  },
  {
    id: "changes",
    heading: "Changes to this policy",
    body: (
      <p>
        When Trove starts keeping something new or sends it somewhere new, this page changes first, and the
        date at the top shows when. Before a significant change takes effect, members are told by email.
      </p>
    ),
  },
  {
    id: "contact",
    heading: "Contact",
    body: (
      <p>
        To ask what Trove keeps about you, or to have it corrected or removed, write to {CONTACT_EMAIL}. The
        rules for using Trove are in the <Link to="/terms">Terms of Use</Link>.
      </p>
    ),
  },
];

export function PrivacyPage() {
  return <LegalPage kind="privacy" updated={LEGAL_UPDATED} sections={SECTIONS} />;
}
