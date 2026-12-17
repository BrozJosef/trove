"""A second sign-up for an address still waiting for its code changes nothing on that account, can't flood its
inbox, and can't leave its password on the account once the address's owner verifies it (audit 2026-12-07)."""

from datetime import UTC, datetime, timedelta

import pytest

from trove.auth.verification import CODES_PER_EMAIL
from trove.core.config import get_settings

VICTIM = {
    "first_name": "Sam",
    "last_name": "Lee",
    "email": "sam@case.edu",
    "password": "the victims own passphrase",
}
ATTACKER = {
    **VICTIM,
    "first_name": "Mallory",
    "last_name": "Nobody",
    "password": "attacker chosen passphrase",
}


@pytest.fixture(autouse=True)
def verification_on(monkeypatch):
    monkeypatch.setattr(get_settings(), "verification_required", True)


@pytest.fixture
def sent_codes(monkeypatch):
    codes = []

    async def record(database, user_id, code, email):
        codes.append((email, code))

    async def record_reset(database, user_id, code, email):
        codes.append((f"reset:{email}", code))

    monkeypatch.setattr("trove.auth.router.notify_verification_code", record)
    monkeypatch.setattr("trove.auth.verify_router.notify_verification_code", record)
    monkeypatch.setattr("trove.auth.router.notify_password_reset_code", record_reset)
    monkeypatch.setattr("trove.auth.verify_router.notify_password_reset_code", record_reset)
    return codes


def inbox(codes, email=VICTIM["email"]) -> list[str]:
    return [code for to, code in codes if to == email]


async def login(client, password: str):
    return await client.post("/auth/login", json={"email": VICTIM["email"], "password": password})


async def test_a_second_sign_up_cannot_plant_its_password_on_the_victims_pending_account(
    client, database, sent_codes
):
    """The victim signs up; before they enter their code an attacker signs up with the same address. The victim
    enters the newest code in their inbox, and the attacker's password must not sign in to the verified account.
    (Copied from the edge-case audit, where it failed on HEAD.)"""
    await client.post("/auth/signup", json=VICTIM)
    await client.post("/auth/signup", json=ATTACKER)
    verified = await client.post(
        "/auth/verify", json={"email": VICTIM["email"], "code": inbox(sent_codes)[-1]}
    )
    assert verified.status_code == 200

    attacker = await login(client, ATTACKER["password"])
    assert attacker.status_code == 401, "the attacker's password signs in to the victim's verified account"


async def test_a_repeat_sign_up_changes_nothing_and_answers_like_a_new_one(client, database, sent_codes):
    first = await client.post("/auth/signup", json=VICTIM)
    before = await database.users.find_one({"email": VICTIM["email"]})
    again = await client.post("/auth/signup", json=ATTACKER)
    after = await database.users.find_one({"email": VICTIM["email"]})

    assert again.status_code == first.status_code == 201
    assert set(again.json()) == set(first.json()) and again.json()["verified"] is False
    # Never the real account's id or names.
    assert again.json()["id"] != before["_id"] and again.json()["first_name"] == "Mallory"
    for field in ("first_name", "last_name", "password_hash", "created_at", "verification"):
        assert after[field] == before[field]
    # Within the minute, no second code.
    assert len(inbox(sent_codes)) == 1


async def test_whoever_signed_up_first_loses_their_password_when_the_owner_verifies(
    client, database, sent_codes
):
    """The other way round: the attacker signs up first with the victim's address. The victim signs up with
    their own password and enters the code from their inbox: they're signed in, and the attacker's password is
    gone. The answer says so and a reset code is already on its way, so the victim sets their own."""
    await client.post("/auth/signup", json=ATTACKER)
    await client.post("/auth/signup", json=VICTIM)
    verified = await client.post(
        "/auth/verify", json={"email": VICTIM["email"], "code": inbox(sent_codes)[-1]}
    )
    assert verified.status_code == 200
    assert verified.json()["needs_password"] is True
    me = await client.get("/auth/me", headers={"Authorization": f"Bearer {verified.json()['access_token']}"})
    assert me.json()["email"] == VICTIM["email"] and me.json()["verified"] is True

    assert (await login(client, ATTACKER["password"])).status_code == 401
    assert (await login(client, VICTIM["password"])).status_code == 401

    code = inbox(sent_codes, f"reset:{VICTIM['email']}")[-1]
    reset = await client.post(
        "/auth/password/reset",
        json={"email": VICTIM["email"], "code": code, "new_password": VICTIM["password"]},
    )
    assert reset.status_code == 204
    assert (await login(client, VICTIM["password"])).status_code == 200
    assert (await database.users.find_one({"email": VICTIM["email"]})).get("contested") is None


async def test_the_same_person_signing_up_twice_keeps_their_password(client, database, sent_codes):
    await client.post("/auth/signup", json=VICTIM)
    await client.post("/auth/signup", json=VICTIM)
    verified = await client.post(
        "/auth/verify", json={"email": VICTIM["email"], "code": inbox(sent_codes)[-1]}
    )
    assert verified.status_code == 200
    assert verified.json()["needs_password"] is False
    assert inbox(sent_codes, f"reset:{VICTIM['email']}") == []
    assert (await login(client, VICTIM["password"])).status_code == 200


async def test_repeat_sign_ups_from_many_addresses_cant_flood_the_inbox(
    client, database, sent_codes, monkeypatch
):
    monkeypatch.setattr(get_settings(), "trusted_proxy_hops", 1)
    await client.post("/auth/signup", json=VICTIM)
    for n in range(CODES_PER_EMAIL + 4):
        # Past the one-a-minute wait each time, from a new address each time.
        await database.users.update_one(
            {"email": VICTIM["email"]},
            {"$set": {"verification.sent_at": datetime.now(UTC) - timedelta(minutes=2)}},
        )
        response = await client.post(
            "/auth/signup", json=ATTACKER, headers={"X-Forwarded-For": f"203.0.113.{n + 1}"}
        )
        assert response.status_code == 201
    # The first sign-up's code, then at most CODES_PER_EMAIL more in the hour.
    assert len(inbox(sent_codes)) == 1 + CODES_PER_EMAIL


async def test_a_code_only_verifies_the_account_it_was_sent_for(client, database, sent_codes):
    await client.post("/auth/signup", json=VICTIM)
    await client.post("/auth/signup", json={**VICTIM, "email": "other@case.edu"})
    victims_code = inbox(sent_codes)[-1]
    if victims_code == inbox(sent_codes, "other@case.edu")[-1]:
        pytest.skip("both random codes came out the same")
    wrong = await client.post("/auth/verify", json={"email": "other@case.edu", "code": victims_code})
    assert wrong.status_code == 400
    assert (await database.users.find_one({"email": "other@case.edu"}))["verified"] is False
    assert (await database.users.find_one({"email": VICTIM["email"]}))["verified"] is False
