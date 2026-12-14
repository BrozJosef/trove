from datetime import UTC, datetime

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pymongo.asynchronous.database import AsyncDatabase

from trove.auth.models import (
    ResendRequest,
    VerifyRequest,
    VerifyResponse,
)
from trove.auth.service import (
    SESSION_SECONDS,
    create_session,
    forgive_attempt,
    limit_attempts,
    require_csrf_header,
    set_session_cookie,
)
from trove.auth.verification import check_code, resend_code, start_password_reset
from trove.core.database import get_database
from trove.notifications.service import notify_password_reset_code, notify_verification_code, notify_welcome

router = APIRouter(prefix="/auth", tags=["Verification"])


@router.post("/verify", response_model=VerifyResponse)
async def verify(
    data: VerifyRequest,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    database: AsyncDatabase = Depends(get_database),
) -> VerifyResponse:
    """Confirm an email address with the 6-digit code we sent. Signs the member in, as POST /auth/login does.
    `needs_password` means the account has no password now: a reset code has been emailed, to set one with
    POST /auth/password/reset."""
    require_csrf_header(request)
    await limit_attempts(request, database, "verify", limit=10, seconds=900)
    now = datetime.now(UTC)
    verified = await check_code(database, data.email, data.code, now)
    if verified is None:
        raise HTTPException(status_code=400, detail="That code isn\u2019t right, or it has expired.")
    await forgive_attempt(request, database, "verify", seconds=900)
    user_id, needs_password = verified
    if needs_password:
        sent = await start_password_reset(database, data.email, now)
        if sent is not None:
            background_tasks.add_task(notify_password_reset_code, database, sent[0], sent[1], data.email)
    user = await database.users.find_one({"_id": user_id}, {"first_name": 1})
    background_tasks.add_task(notify_welcome, database, user_id, user["first_name"])
    token = await create_session(database, user_id)
    set_session_cookie(response, token)
    return VerifyResponse(access_token=token, expires_in=SESSION_SECONDS, needs_password=needs_password)


@router.post("/verify/resend", status_code=204, response_class=Response)
async def resend(
    data: ResendRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    database: AsyncDatabase = Depends(get_database),
) -> Response:
    """Send a new code. Answers the same whether or not the email has an account, and at most one a minute."""
    await limit_attempts(request, database, "resend", limit=5, seconds=3600)
    sent = await resend_code(database, data.email, datetime.now(UTC))
    if sent is not None:
        user_id, code = sent
        background_tasks.add_task(notify_verification_code, database, user_id, code, data.email)
    return Response(status_code=204)
