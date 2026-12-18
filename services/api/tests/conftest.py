import os

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SEED_DEMO_DATA"] = "false"
os.environ["ENVIRONMENT"] = "test"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from anciana import db as dbmod  # noqa: E402


@pytest.fixture()
def db():
    dbmod.init_engine("sqlite://")
    factory = dbmod.session_factory()
    with factory() as session:
        yield session


@pytest.fixture()
def client():
    from anciana.config import get_settings
    from anciana.main import app

    get_settings.cache_clear()
    with TestClient(app) as c:
        dbmod.init_engine("sqlite://")  # fresh in-memory database per test
        yield c


def register(client, email="ada@example.com", role="senior", name="Ada Lovelace"):
    r = client.post("/auth/register", json={"email": email, "pin": "1234", "name": name, "role": role, "consent": True})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
