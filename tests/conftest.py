import os
import tempfile
import pytest
from fastapi.testclient import TestClient
from pathlib import Path
from secrets import token_urlsafe

sandbox = tempfile.TemporaryDirectory()
os.environ["FOLIO_DATA"] = str(Path(sandbox.name) / "test")
from backend.main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app, headers={"X-Folio": "1"}) as c:
        yield c


@pytest.fixture(scope="session")
def admin(client):
    pw = token_urlsafe(20)
    assert client.post("/api/auth/init", json={"password": pw}).status_code == 200
    return client
