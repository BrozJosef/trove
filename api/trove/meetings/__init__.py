"""Arranging the reading: shared times, calendar invite, video link and reminders
(docs/trove.md §7, §9.7).

Owns `meetings` (one document per accepted checkout, keyed by the checkout id) and `free_time` (an author's free
hours, shared by all their checkouts).
Calls `checkouts.get_checkout_for`, so only the two people on a checkout can see their meeting.
"""
