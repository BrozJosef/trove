"""Checking out a book: check out with a message, cancel, accept or decline (docs/trove.md §6, §9.6).

Owns the `checkouts`, `checkout_reports` and `checkout_blocks` collections. Other features use the contract functions in
`trove.checkouts.service`: `get_checkout_for` (messaging, meetings) and `fully_checked_out` (the
shelf hides books whose copies are all out). Readers never see copy or checkout counts.

Also the reveal on a yes, reports and blocks, "Did you meet?", returning a copy, and Past meets.
"""
