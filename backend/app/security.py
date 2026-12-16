"""Authentication and usage limiting.

* Supabase access tokens are verified by asking Supabase Auth (`/auth/v1/user`).
  Results are cached briefly so we do not call Supabase on every request.
* Guests (no token) are identified by IP and receive a smaller daily AI budget.
* A sliding-window rate limiter protects every AI endpoint.
In-memory state is fine for a single free-tier instance; swap for Redis to scale.
"""
from __future__ import annotations

import hashlib
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import date

import httpx
from fastapi import BackgroundTasks, Depends, HTTPException, Request

from app.config import Settings, get_settings


@dataclass
class Caller:
    id: str
    is_guest: bool
    email: str | None = None
    token: str | None = None


_token_cache: dict[str, tuple[float, Caller]] = {}


async def get_caller(request: Request, settings: Settings = Depends(get_settings)) -> Caller:
    auth = request.headers.get("authorization", "")
    ip = (request.headers.get("x-forwarded-for", "").split(",")[0].strip() or
          (request.client.host if request.client else "unknown"))
    if not auth.lower().startswith("bearer "):
        return Caller(id=f"guest:{ip}", is_guest=True)
    token = auth[7:].strip()
    if not settings.supabase_url or not settings.supabase_anon_key:
        # Backend not connected to Supabase: treat as guest rather than trusting the token.
        return Caller(id=f"guest:{ip}", is_guest=True)
    key = hashlib.sha256(token.encode()).hexdigest()
    hit = _token_cache.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get(f"{settings.supabase_url}/auth/v1/user",
                                 headers={"Authorization": f"Bearer {token}", "apikey": settings.supabase_anon_key})
    except httpx.HTTPError:
        raise HTTPException(503, "Authentication service unavailable")
    if r.status_code != 200:
        raise HTTPException(401, "Invalid or expired session")
    data = r.json()
    caller = Caller(id=data["id"], is_guest=False, email=data.get("email"), token=token)
    _token_cache[key] = (time.time() + 300, caller)
    if len(_token_cache) > 5000:
        _token_cache.clear()
    return caller


class UsageLimiter:
    def __init__(self) -> None:
        self.minute: dict[str, deque[float]] = defaultdict(deque)
        self.daily: dict[tuple[str, date], int] = defaultdict(int)
        self.global_daily: dict[date, int] = defaultdict(int)

    def check(self, caller: Caller, s: Settings, cost: int = 1) -> None:
        now = time.time()
        q = self.minute[caller.id]
        while q and q[0] < now - 60:
            q.popleft()
        if len(q) >= s.requests_per_minute:
            raise HTTPException(429, "Too many requests. Please slow down for a moment.")
        today = date.today()
        limit = s.guest_daily_ai_requests if caller.is_guest else s.user_daily_ai_requests
        if self.daily[(caller.id, today)] + cost > limit:
            raise HTTPException(429, "Daily AI budget reached. "
                                + ("Sign in for a larger allowance." if caller.is_guest else "It resets at midnight UTC."))
        if self.global_daily[today] + cost > s.global_daily_ai_requests:
            raise HTTPException(429, "InterviewX has reached today's AI capacity. Demo evaluation remains available.")
        q.append(now)
        self.daily[(caller.id, today)] += cost
        self.global_daily[today] += cost

    def usage(self, caller: Caller, s: Settings) -> dict[str, int]:
        today = date.today()
        limit = s.guest_daily_ai_requests if caller.is_guest else s.user_daily_ai_requests
        used = self.daily[(caller.id, today)]
        return {"used": used, "limit": limit, "remaining": max(0, limit - used)}


limiter = UsageLimiter()


async def _record_usage(caller: Caller, s: Settings) -> None:
    """Best-effort persistent usage counter (Supabase RPC executed with the user's own token)."""
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            await client.post(f"{s.supabase_url}/rest/v1/rpc/increment_api_usage", json={},
                              headers={"Authorization": f"Bearer {caller.token}", "apikey": s.supabase_anon_key})
    except httpx.HTTPError:
        pass


async def ai_quota(background: BackgroundTasks, caller: Caller = Depends(get_caller),
                   settings: Settings = Depends(get_settings)) -> Caller:
    limiter.check(caller, settings)
    if not caller.is_guest and caller.token and settings.supabase_url:
        background.add_task(_record_usage, caller, settings)
    return caller
