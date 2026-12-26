"""Rate limit básico en memoria (ventana deslizante) para login y registro.

Es por proceso: suficiente para la ejecución local de un solo worker. Si en el
futuro se corre con varios workers o réplicas, se reemplazará por un backend
compartido (por ejemplo Redis).
"""

import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import status

from app.core.errors import AppError


class SlidingWindowRateLimiter:
    """Registra intentos por clave y rechaza los que superan el límite."""

    def __init__(self) -> None:
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._clock: Callable[[], float] = time.monotonic

    def check(self, key: str, limit: int, window_seconds: int) -> int | None:
        """Registra un intento.

        Devuelve `None` si está permitido o los segundos de espera si se excede.
        """
        now = self._clock()
        cutoff = now - window_seconds
        with self._lock:
            events = self._events[key]
            while events and events[0] <= cutoff:
                events.popleft()
            if len(events) >= limit:
                retry_after = max(1, int(events[0] + window_seconds - now) + 1)
                return retry_after
            events.append(now)
            return None

    def clear(self, key: str) -> None:
        """Descarta los intentos fallidos de una clave (p. ej. tras un login correcto)."""
        with self._lock:
            self._events.pop(key, None)

    def reset(self) -> None:
        """Vacía todos los contadores (usado por las pruebas)."""
        with self._lock:
            self._events.clear()


rate_limiter = SlidingWindowRateLimiter()


def enforce_rate_limit(key: str, limit: int, window_seconds: int) -> None:
    """Lanza `429` con `Retry-After` si la clave superó el límite."""
    retry_after = rate_limiter.check(key, limit, window_seconds)
    if retry_after is not None:
        raise AppError(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "rate_limited",
            f"Demasiados intentos. Inténtalo de nuevo en {retry_after} segundos.",
            headers={"Retry-After": str(retry_after)},
        )
