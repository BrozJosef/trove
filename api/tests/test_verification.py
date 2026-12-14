"""Membership (docs/trove.md §9.2): any email confirms a 6-digit code. An invite is just the sign-up link."""

from datetime import UTC, datetime, timedelta

import pytest

from trove.auth import verification
from trove.core.config import get_settings

STUDENT = {
    "first_name": "Sam",
    "last_name": "Lee",
    "email": "sam@case.edu",
    "password": "a long test passphrase",
}
ALUM = {**STUDENT, "first_name": "Ada", "email": "ada@gmail.com"}


@pytest.fixture(autouse=True)
def verification_on(monkeypatch):
    monkeypatch.setattr(get_settings(), "verification_required", True)


@pytest.fixture
def sent_codes(monkeypatch):
    """Capture the codes that would be emailed instead of printing them."""
    codes = []

    async def record(database, user_id, code, email):
        codes.append((email, code))

    monkeypatch.setattr("trove.auth.router.notify_verification_code", record)
    monkeypatch.setattr("trove.auth.verify_router.notify_verification_code", record)
    return codes


async def make_member(client, database, email="host@case.edu") -> dict:
    """A verified member with a session, made directly so a test doesn't depend on codes."""
    await client.post("/auth/signup", json={**STUDENT, "email": email})
    await database.users.update_one({"email": email}, {"$set": {"verified": True}})
    login = await client.post("/auth/login", json={"email": email, "password": STUDENT["password"]})
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


async def test_a_student_signs_up_verifies_and_signs_in(client, sent_codes):
    response = await client.post("/auth/signup", json=STUDENT)
    assert response.status_code == 201
    assert response.json()["verified"] is False
    assert sent_codes[0][0] == "sam@case.edu"
    login = {"email": STUDENT["email"], "password": STUDENT["password"]}

    # Right password, but not verified yet.
    assert (await client.post("/auth/login", json=login)).status_code == 403

    verified = await client.post("/auth/verify", json={"email": "Sam@case.edu", "code": sent_codes[0][1]})
    assert verified.status_code == 200
    me = await client.get("/auth/me", headers={"Authorization": f"Bearer {verified.json()['access_token']}"})
    assert me.json()["verified"] is True
    assert (await client.post("/auth/login", json=login)).status_code == 200


async def test_the_code_is_stored_as_a_hash(client, database, sent_codes):
    await client.post("/auth/signup", json=STUDENT)
    stored = (await database.users.find_one({"email": "sam@case.edu"}))["verification"]
    assert sent_codes[0][1] not in str(stored)


async def test_any_email_can_sign_up_and_still_confirms_a_code(client, database, sent_codes):
    emails = ("sam@alumni.case.edu", "sam@gmail.com", "sam@notcase.edu")
    for email in emails:
        response = await client.post("/auth/signup", json={**STUDENT, "email": email})
        assert response.status_code == 201, email
        assert response.json()["verified"] is False
    assert [to for to, _ in sent_codes] == list(emails)
    # Nothing is inferred from the address.
    user = await database.users.find_one({"email": "sam@gmail.com"})
    assert user.get("affiliations") is None
    login = {"email": "sam@gmail.com", "password": STUDENT["password"]}
    assert (await client.post("/auth/login", json=login)).status_code == 403
    verified = await client.post("/auth/verify", json={"email": "sam@gmail.com", "code": sent_codes[1][1]})
    assert verified.status_code == 200
    assert (await client.post("/auth/login", json=login)).status_code == 200


async def test_a_wrong_code_is_refused_and_five_tries_kill_the_code(client, sent_codes):
    await client.post("/auth/signup", json=STUDENT)
    right = sent_codes[0][1]
    wrong = "000000" if right != "000000" else "111111"
    for _ in range(5):
        response = await client.post("/auth/verify", json={"email": STUDENT["email"], "code": wrong})
        assert response.status_code == 400
    # Even the right code no longer works until a new one is sent.
    assert (
        await client.post("/auth/verify", json={"email": STUDENT["email"], "code": right})
    ).status_code == 400


async def test_an_expired_code_is_refused(client, database, sent_codes):
    await client.post("/auth/signup", json=STUDENT)
    await database.users.update_one(
        {"email": "sam@case.edu"},
        {"$set": {"verification.expires_at": datetime.now(UTC) - timedelta(seconds=1)}},
    )
    response = await client.post("/auth/verify", json={"email": STUDENT["email"], "code": sent_codes[0][1]})
    assert response.status_code == 400


async def test_a_code_must_be_six_digits(client):
    response = await client.post("/auth/verify", json={"email": STUDENT["email"], "code": "12ab56"})
    assert response.status_code == 422


async def test_resend_sends_a_new_code_but_not_twice_in_a_minute(client, database, sent_codes):
    await client.post("/auth/signup", json=STUDENT)
    body = {"email": STUDENT["email"]}
    assert (await client.post("/auth/verify/resend", json=body)).status_code == 204
    assert len(sent_codes) == 1  # too soon after the first one

    too_long_ago = datetime.now(UTC) - timedelta(seconds=verification.RESEND_SECONDS + 1)
    await database.users.update_one(
        {"email": "sam@case.edu"}, {"$set": {"verification.sent_at": too_long_ago}}
    )
    assert (await client.post("/auth/verify/resend", json=body)).status_code == 204
    assert len(sent_codes) == 2
    assert (await client.post("/auth/verify", json={**body, "code": sent_codes[1][1]})).status_code == 200


async def test_resend_does_not_reveal_which_emails_have_accounts(client, sent_codes):
    response = await client.post("/auth/verify/resend", json={"email": "nobody@case.edu"})
    assert response.status_code == 204
    assert sent_codes == []


async def test_signing_up_again_before_verifying_keeps_the_account_and_asks_for_a_new_password(
    client, database, sent_codes
):
    # A repeat sign-up never changes the pending account (it might not be the address's owner); with another
    # password, whoever verifies is signed in and sets a password with a reset (test_signup_takeover.py).
    first_password = "the first long passphrase"
    await client.post("/auth/signup", json={**STUDENT, "password": first_password})
    await client.post("/auth/signup", json={**STUDENT, "first_name": "Samuel"})
    assert await database.users.count_documents({"email": "sam@case.edu"}) == 1
    verified = await client.post("/auth/verify", json={"email": STUDENT["email"], "code": sent_codes[-1][1]})
    assert verified.status_code == 200
    me = await client.get("/auth/me", headers={"Authorization": f"Bearer {verified.json()['access_token']}"})
    assert me.json()["first_name"] == STUDENT["first_name"]
    for password in (first_password, STUDENT["password"]):
        login = await client.post("/auth/login", json={"email": STUDENT["email"], "password": password})
        assert login.status_code == 401


async def test_a_verified_account_cannot_be_taken_over(client, database, sent_codes):
    headers = await make_member(client, database, "sam@case.edu")
    response = await client.post("/auth/signup", json={**STUDENT, "password": "someone elses passphrase"})
    assert response.status_code == 409
    assert (await client.get("/auth/me", headers=headers)).status_code == 200


async def test_old_accounts_without_the_flag_count_as_verified(client, database):
    await client.post("/auth/signup", json=STUDENT)
    await database.users.update_one(
        {"email": "sam@case.edu"}, {"$unset": {"verified": "", "verification": ""}}
    )
    login = await client.post(
        "/auth/login", json={"email": STUDENT["email"], "password": STUDENT["password"]}
    )
    assert login.status_code == 200


async def test_there_are_no_invite_tokens_and_every_sign_up_confirms_a_code(client, sent_codes):
    # Invites are the plain sign-up link (Josef, 2026-12-07): nothing to make, check or claim.
    assert (await client.post("/auth/invites")).status_code == 404
    assert (await client.post("/auth/invites/check", json={"invite": "old"})).status_code == 404
    joined = await client.post("/auth/signup", json=ALUM)
    assert joined.status_code == 201
    assert joined.json()["verified"] is False
    assert sent_codes == [(ALUM["email"], sent_codes[0][1])]


async def test_with_verification_off_anyone_can_sign_up(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "verification_required", False)
    response = await client.post("/auth/signup", json=ALUM)
    assert response.status_code == 201
    assert response.json()["verified"] is True


async def test_the_code_email_prints_when_email_is_not_configured(client, capsys):
    await client.post("/auth/signup", json=STUDENT)
    await client.post("/auth/verify/resend", json={"email": STUDENT["email"]})
    assert "Your Trove code:" in capsys.readouterr().out


async def test_an_email_with_sharp_s_keeps_its_own_mailbox(client, database, sent_codes):
    # casefold() would turn "ß" into "ss" and send the code, and the account, to a different mailbox.
    response = await client.post("/auth/signup", json={**STUDENT, "email": "Straße@example.com"})
    assert response.status_code == 201
    assert sent_codes[-1][0] == "straße@example.com"
    assert await database.users.find_one({"email": "straße@example.com"}) is not None


async def test_only_wrong_codes_count_toward_the_check_limit(client, sent_codes):
    for n in range(12):
        email = f"s{n}@case.edu"
        await client.post("/auth/signup", json={**STUDENT, "email": email})
        response = await client.post("/auth/verify", json={"email": email, "code": sent_codes[-1][1]})
        assert response.status_code == 200, n
    wrong = {"email": "nobody@case.edu", "code": "000000"}
    for _ in range(10):
        assert (await client.post("/auth/verify", json=wrong)).status_code == 400
    assert (await client.post("/auth/verify", json=wrong)).status_code == 429
