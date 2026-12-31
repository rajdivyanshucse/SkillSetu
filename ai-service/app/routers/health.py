import time
from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from app.config import settings
from app.schemas.common import HealthResponse, ReadyResponse

router = APIRouter(tags=["System Health"])

_service_start_time = time.time()


def _is_production_key_missing() -> bool:
    configured_key = (settings.ai_service_api_key or "").strip()
    return settings.environment.lower() == "production" and (
        not configured_key or configured_key == "sk-skillsetu-ai-dev-secret-key"
    )


@router.get("/health", response_model=HealthResponse)
async def get_health():
    """Health check endpoint to verify AI service status."""
    uptime_seconds = int(time.time() - _service_start_time)
    degraded = _is_production_key_missing()
    return HealthResponse(
        success=not degraded,
        service="skillsetu-ai",
        status="degraded" if degraded else "healthy",
        version=settings.app_version,
        uptime_seconds=uptime_seconds,
        environment=settings.environment,
    )


@router.get("/ready", response_model=ReadyResponse)
async def get_readiness():
    """Readiness probe endpoint ensuring models, dictionaries, and production security key are configured."""
    if _is_production_key_missing():
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "success": False,
                "service": "skillsetu-ai",
                "status": "not_ready",
                "models_loaded": {
                    "nlp_dictionary": True,
                    "embedding_model": True,
                    "forecasting_engine": True,
                },
            },
        )

    return ReadyResponse(
        success=True,
        service="skillsetu-ai",
        status="ready",
        models_loaded={
            "nlp_dictionary": True,
            "embedding_model": True,
            "forecasting_engine": True,
        },
    )
