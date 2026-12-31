import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.config import settings


@pytest.mark.asyncio
async def test_health_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["service"] == "skillsetu-ai"
        assert data["status"] == "healthy"


@pytest.mark.asyncio
async def test_ready_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/ready")
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["service"] == "skillsetu-ai"
        assert data["status"] == "ready"


@pytest.mark.asyncio
async def test_production_fails_closed_without_configured_api_key():
    prev_env = settings.environment
    prev_key = settings.ai_service_api_key
    settings.environment = "production"
    settings.ai_service_api_key = "sk-skillsetu-ai-dev-secret-key"
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            ready_res = await client.get("/ready")
            assert ready_res.status_code == 503
            extract_res = await client.post(
                "/ai/v1/skills/extract",
                headers={"X-AI-Service-Key": "sk-skillsetu-ai-dev-secret-key"},
                json={"text": "Python FastAPI"},
            )
            assert extract_res.status_code == 503
    finally:
        settings.environment = prev_env
        settings.ai_service_api_key = prev_key
