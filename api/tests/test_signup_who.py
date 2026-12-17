"""The answers Join sends with sign-up: At CWRU (Student, Alum or both) and the optional details."""

import pytest

from trove.core.config import get_settings

SAM = {"first_name": "Sam", "last_name": "Lee", "email": "sam@case.edu", "password": "a long test passphrase"}
OWNER = {**SAM, "password": "the owners own passphrase"}
WHO = {"affiliations": ["alumni"], "program": "Nursing, BSN", "class_year": 2019}
ASKED = ("role", "affiliations", "program", "class_year", "city")


async def stored(database) -> dict:
    user = await database.users.find_one({"email": SAM["email"]})
    return {key: user[key] for key in ASKED if key in user}


async def test_sign_up_stores_the_answers_and_leaves_out_blank_ones(client, database):
    response = await client.post("/auth/signup", json={**SAM, "who": {**WHO, "city": "  "}})
    assert response.status_code == 201
    assert await stored(database) == {
        "affiliations": ["alumni"],
        "program": "Nursing, BSN",
        "class_year": 2019,
    }


async def test_sign_up_takes_both_a_student_and_an_alum(client, database):
    both = ["current_student", "alumni"]
    assert (await client.post("/auth/signup", json={**SAM, "who": {"affiliations": both}})).status_code == 201
    assert await stored(database) == {"affiliations": both}


async def test_an_old_client_can_still_sign_up_without_the_answers(client, database):
    assert (await client.post("/auth/signup", json=SAM)).status_code == 201
    assert await stored(database) == {}


@pytest.mark.parametrize(
    "who",
    [
        {"affiliations": ["not_cwru"]},
        {"affiliations": ["alumni", "not_cwru"]},
        {"affiliations": []},
        {"affiliations": ["alumni", "alumni"]},
        {"affiliations": ["alumni", "current_student", "alumni"]},
        {"program": "Nursing, BSN"},
        {"affiliation": "alumni"},
    ],
    ids=["not-cwru", "not-cwru-too", "none", "twice", "three", "no-affiliation", "the-old-single-value"],
)
async def test_refused_answers_make_no_account(client, database, who):
    refused = await client.post("/auth/signup", json={**SAM, "who": who})
    assert refused.status_code == 422
    # Refused for the answers themselves, not because `who` is a field the server has never heard of.
    assert all(
        error["loc"][:2] == ["body", "who"] and len(error["loc"]) > 2 for error in refused.json()["detail"]
    )
    assert await database.users.count_documents({}) == 0


@pytest.mark.parametrize("by", ["sign-up code", "password reset"])
async def test_the_owner_reclaiming_an_address_drops_a_strangers_answers(client, database, monkeypatch, by):
    codes = []

    async def record(database, user_id, code, email):
        codes.append(code)

    monkeypatch.setattr(get_settings(), "verification_required", True)
    for name in ("router.notify_verification_code", "router.notify_password_reset_code"):
        monkeypatch.setattr(f"trove.auth.{name}", record)

    first = await client.post("/auth/signup", json={**SAM, "who": {**WHO, "city": "Akron"}})
    assert first.status_code == 201
    # An answer stored before `role` stopped being asked goes too.
    await database.users.update_one({"email": SAM["email"]}, {"$set": {"role": "student"}})
    await client.post("/auth/signup", json=OWNER)
    email = {"email": SAM["email"]}
    if by == "sign-up code":
        done = await client.post("/auth/verify", json={**email, "code": codes[-1]})
    else:
        await client.post("/auth/password/forgot", json=email)
        body = {**email, "code": codes[-1], "new_password": OWNER["password"]}
        done = await client.post("/auth/password/reset", json=body)
    assert done.is_success
    assert await stored(database) == {}


async def test_saving_a_place_without_founder_keeps_the_stored_value(client, database):
    await client.post("/auth/signup", json=SAM)
    signed_in = await client.post("/auth/login", json={k: SAM[k] for k in ("email", "password")})
    assert signed_in.status_code == 200
    await database.users.update_one({"email": SAM["email"]}, {"$set": {"founder": True}})
    changed = await client.put("/auth/me/context", json={"affiliations": ["current_student"]})
    assert changed.status_code == 200
    user = await database.users.find_one({"email": SAM["email"]})
    assert (user["affiliations"], user["founder"]) == (["current_student"], True)
