"""The unsubscribe page linked from every email.

GET only shows a button and POST makes the change, so email scanners that open links in
advance can't unsubscribe anyone by accident.
"""

from html import escape
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, Response
from pymongo.asynchronous.database import AsyncDatabase

from trove.auth.service import full_names_of, set_email_notifications
from trove.books.service import welcome_shelf_picture
from trove.core.database import get_database
from trove.notifications.images import art
from trove.notifications.links import user_id_from_unsubscribe_token

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def page(body: str) -> HTMLResponse:
    return HTMLResponse(
        "<!doctype html><meta charset='utf-8'><meta name='viewport' content='width=device-width'>"
        "<title>Trove</title>"
        f"<body style='font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem'>{body}</body>"
    )


def checked_user_id(token: str) -> str:
    user_id = user_id_from_unsubscribe_token(token)
    if user_id is None:
        raise HTTPException(status_code=400, detail="This unsubscribe link is not valid.")
    return user_id


@router.get("/unsubscribe", response_class=HTMLResponse)
async def unsubscribe_page(token: str = Query(max_length=200)) -> HTMLResponse:
    checked_user_id(token)
    return page(
        "<h2>Stop Trove emails?</h2>"
        # A bare query posts back to this page's own address: it is under /api where hosted (serve.py).
        f"<form method='post' action='?token={escape(quote(token))}'>"
        "<button type='submit'>Unsubscribe</button></form>"
    )


@router.post("/unsubscribe", response_class=HTMLResponse)
async def unsubscribe(
    token: str = Query(max_length=200),
    database: AsyncDatabase = Depends(get_database),
) -> HTMLResponse:
    user_id = checked_user_id(token)
    await set_email_notifications(database, user_id, enabled=False)
    return page("<h2>You're unsubscribed.</h2><p>You won't get these emails from Trove anymore.</p>")


@router.get("/art/{name}", response_class=Response, include_in_schema=False)
async def email_art(name: str) -> Response:
    """The pictures in emails (images.py): PNG, public, the same for everyone, cached for a year by name."""
    picture = art(name)
    if picture is None:
        raise HTTPException(status_code=404, detail="No such picture.")
    return Response(
        picture, media_type="image/png", headers={"Cache-Control": "public, max-age=31536000, immutable"}
    )


@router.get("/welcome/{user_id}.png", response_class=Response, include_in_schema=False)
async def welcome_shelf(
    user_id: str,
    books: str = Query("", max_length=200),
    database: AsyncDatabase = Depends(get_database),
) -> Response:
    """The welcome email's shelf (M3): two members' books with a slot between them, the new member's name at its
    foot. Public, as mail apps fetch it with no sign-in; the member's address is never in it, only their name."""
    names = await full_names_of(database, [user_id])
    if user_id not in names:
        raise HTTPException(status_code=404, detail="No such picture.")
    picture = await welcome_shelf_picture(
        database, names[user_id], [each for each in books.split(",") if each][:2]
    )
    return Response(picture, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})
