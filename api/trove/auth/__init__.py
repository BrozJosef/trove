"""Accounts and sign-in: email + password, sessions in an HttpOnly cookie, and attempt limits.
A bearer token still works, for scripts and the API docs.

Also the member's settings: their student/alumni context, the contact details shared
on a yes (`contact_details_of`), the email switch, and deleting the account (other features clean
up through `on_account_deleted`).

Owns the `users`, `sessions`, `auth_attempts` and `book_claims` collections. Other features get the signed-in
user with `Depends(get_current_user)` from `trove.auth.service`; they never read these
collections directly.

Membership (docs/trove.md §9.2): anyone can sign up with any email and confirms a 6-digit code sent to it
(`verification.py`). Accounts made before this existed count as verified. An invite is just the sign-up link
(2026-12-07): the old `invites` collection is no longer used and can be dropped.

A forgotten password is reset with the same kind of emailed code (`verification.py`); a reset
signs the member out everywhere.

`claims.py` keeps the private claim records of books made for people who haven't joined yet (the person's
email and source notes). No route returns them.
"""
