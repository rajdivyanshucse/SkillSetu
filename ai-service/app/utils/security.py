from fastapi import Header, HTTPException, status
from app.config import settings


async def verify_ai_service_key(
    x_ai_service_key: str = Header(
        None,
        alias="X-AI-Service-Key",
        description="Server-to-server security key for AI microservice",
    ),
) -> str:
    """
    Verifies that the incoming request contains a valid server-to-server API key.
    Rejects unauthorized or missing keys with HTTP 401 and fails closed in production
    if a default development key is still active.
    """
    configured_key = (settings.ai_service_api_key or "").strip()
    if settings.environment.lower() == "production" and (
        not configured_key or configured_key == "sk-skillsetu-ai-dev-secret-key"
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service API key is not configured for production",
        )

    if not x_ai_service_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication failed: Missing X-AI-Service-Key header",
        )

    if x_ai_service_key != configured_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication failed: Invalid X-AI-Service-Key",
        )

    return x_ai_service_key


verify_api_key = verify_ai_service_key
