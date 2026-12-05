import os
from fastapi.testclient import TestClient

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql://postgres:postgre@localhost:5433/aether_db",
)

from backend.main import app

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["database"] == "connected"


def test_documents_list():
    res = client.get("/api/documents")
    assert res.status_code == 200
    assert isinstance(res.json(), list)


def test_memory_crud_lifecycle():
    create_res = client.post(
        "/api/memories",
        json={
            "category": "project",
            "content": "AETHER automated verification memory check.",
            "confidence": 0.99,
        },
    )
    assert create_res.status_code == 200
    mem_id = create_res.json()["id"]

    del_res = client.delete(f"/api/memories/{mem_id}")
    assert del_res.status_code == 200

def test_research_benchmark():
    res = client.post(
        "/api/research/benchmark",
        json={
            "queries": ["What is Internet of Things architecture?"],
            "top_k": 3,
            "confidence_threshold": 0.35,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["summary"]["queries_evaluated"] == 1