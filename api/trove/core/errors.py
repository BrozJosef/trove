"""Error responses that never leak private details."""

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from trove.core.database import DATABASE_RETRY_AFTER

# The one code the web reads to show the Librarian away instead of an error.
AI_UNAVAILABLE = "ai_unavailable"
AI_AWAY_DETAIL = "The Librarian has stepped away for a little while. Nothing you\u2019ve written is lost."


class AIUnavailable(HTTPException):
    """503 `{"detail", "code": "ai_unavailable", "reason"}`, with Retry-After when known: anything that can't work
    without the AI says so this way. ai.client.AIAway is one; raise this directly for other reasons. `reason` is
    one of ai.client.REASONS, so the web can say in plain words what's wrong; unset, it's the key that's missing."""

    def __init__(self, detail: str = AI_AWAY_DETAIL, retry_after: float | None = None, reason: str = "auth"):
        headers = {"Retry-After": str(max(1, round(retry_after)))} if retry_after is not None else None
        super().__init__(status_code=503, detail=detail, headers=headers)
        self.reason = reason


class CodedError(HTTPException):
    """`{"detail", "code"}` with this status: for a refusal the web routes on (by `code`, never the text)."""

    def __init__(self, status_code: int, detail: str, code: str):
        super().__init__(status_code=status_code, detail=detail)
        self.code = code


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(CodedError)
    async def coded_error(request: Request, error: CodedError) -> JSONResponse:
        return JSONResponse(
            status_code=error.status_code, content={"detail": error.detail, "code": error.code}
        )

    @app.exception_handler(AIUnavailable)
    async def ai_unavailable(request: Request, error: AIUnavailable) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"detail": error.detail, "code": AI_UNAVAILABLE, "reason": error.reason},
            headers=error.headers,
        )

    @app.exception_handler(PyMongoError)
    async def database_error(request: Request, error: PyMongoError) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"detail": "Something\u2019s wrong on our side. Nothing you said is lost."},
            # Mostly a dropped connection mid-request, gone in a moment.
            headers={"Retry-After": str(DATABASE_RETRY_AFTER)},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
        # Never echo submitted values (passwords, answers) back in validation errors.
        details = [{key: item[key] for key in ("type", "loc", "msg")} for item in error.errors()]
        return JSONResponse(status_code=422, content={"detail": details})
