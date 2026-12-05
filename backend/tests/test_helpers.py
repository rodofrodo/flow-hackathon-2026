from dataclasses import dataclass
from http.cookies import SimpleCookie
import json
import os
import unittest
from urllib.parse import urlencode
import anyio
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

from db.database import Base, create_db_engine, get_db
from db.seed import seed_initial_data
from main import create_app


@dataclass
class TestResponse:
    status_code: int
    headers: dict[str, str]
    cookies: dict[str, str]
    text: str

    def json(self):
        return json.loads(self.text) if self.text else None


class ASGITestClient:
    """Minimal in-process ASGI test client with zero extra external dependencies."""

    def __init__(self, app):
        self.app = app
        self.cookies: dict[str, str] = {}

    def request(
        self,
        method: str,
        path: str,
        json_body=None,
        params: dict[str, str] | None = None,
        headers: dict[str, str] | None = None,
    ) -> TestResponse:
        body_bytes = b""
        raw_headers: list[tuple[bytes, bytes]] = [(b"host", b"testserver")]

        if headers:
            for k, v in headers.items():
                raw_headers.append((k.lower().encode("latin-1"), v.encode("latin-1")))

        if self.cookies and not (headers and any(k.lower() == "cookie" for k in headers)):
            cookie_val = "; ".join(f"{k}={v}" for k, v in self.cookies.items())
            raw_headers.append((b"cookie", cookie_val.encode("latin-1")))

        if json_body is not None:
            body_bytes = json.dumps(json_body).encode("utf-8")
            raw_headers.append((b"content-type", b"application/json"))
            raw_headers.append((b"content-length", str(len(body_bytes)).encode("latin-1")))

        query_bytes = urlencode(params).encode("latin-1") if params else b""
        scope = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": method.upper(),
            "scheme": "http",
            "path": path,
            "raw_path": path.encode("latin-1"),
            "query_string": query_bytes,
            "headers": raw_headers,
            "client": ("127.0.0.1", 12345),
            "server": ("testserver", 80),
        }

        async def _call():
            sent_request = False
            status_code = 500
            resp_headers_list: list[tuple[bytes, bytes]] = []
            resp_body_chunks: list[bytes] = []

            async def receive():
                nonlocal sent_request
                if not sent_request:
                    sent_request = True
                    return {"type": "http.request", "body": body_bytes, "more_body": False}
                return {"type": "http.disconnect"}

            async def send(message):
                nonlocal status_code, resp_headers_list
                if message["type"] == "http.response.start":
                    status_code = message["status"]
                    resp_headers_list = message.get("headers", [])
                elif message["type"] == "http.response.body":
                    resp_body_chunks.append(message.get("body", b""))

            await self.app(scope, receive, send)
            return status_code, resp_headers_list, b"".join(resp_body_chunks)

        status_code, resp_headers_list, resp_body = anyio.run(_call)

        resp_headers: dict[str, str] = {}
        set_cookies: dict[str, str] = {}
        for k_b, v_b in resp_headers_list:
            k = k_b.decode("latin-1").lower()
            v = v_b.decode("latin-1")
            if k == "set-cookie":
                parsed = SimpleCookie()
                parsed.load(v)
                for name, morsel in parsed.items():
                    set_cookies[name] = morsel.value
                    if morsel.value == "" or morsel.get("max-age") == "0":
                        self.cookies.pop(name, None)
                    else:
                        self.cookies[name] = morsel.value
            resp_headers[k] = v

        return TestResponse(
            status_code=status_code,
            headers=resp_headers,
            cookies=set_cookies,
            text=resp_body.decode("utf-8"),
        )

    def get(self, path: str, **kwargs) -> TestResponse:
        return self.request("GET", path, **kwargs)

    def post(self, path: str, **kwargs) -> TestResponse:
        return self.request("POST", path, **kwargs)

    def put(self, path: str, **kwargs) -> TestResponse:
        return self.request("PUT", path, **kwargs)

    def delete(self, path: str, **kwargs) -> TestResponse:
        return self.request("DELETE", path, **kwargs)


class BackendTestCase(unittest.TestCase):
    """Base TestCase provisioning an isolated in-memory SQLite database per test."""

    def setUp(self):
        self.test_engine = create_db_engine("sqlite:///:memory:")
        Base.metadata.create_all(bind=self.test_engine)
        self.TestSessionLocal = sessionmaker(
            bind=self.test_engine, autocommit=False, autoflush=False
        )
        seed_db = self.TestSessionLocal()
        try:
            seed_initial_data(seed_db)
        finally:
            seed_db.close()

        self.app = create_app(
            db_engine=self.test_engine,
            session_factory=self.TestSessionLocal,
            enable_seed=False,
        )

        def _override_get_db():
            db = self.TestSessionLocal()
            try:
                yield db
            finally:
                db.close()

        self.app.dependency_overrides[get_db] = _override_get_db
        self.client = ASGITestClient(self.app)

    def tearDown(self):
        self.app.dependency_overrides.clear()
        self.test_engine.dispose()

    def auth_headers(self, email: str = "marek@barter.local", password: str = "demo1234") -> dict[str, str]:
        resp = self.client.post(
            "/api/v1/auth/login",
            json_body={"email": email, "password": password},
        )
        self.assertEqual(resp.status_code, 200, resp.text)
        token = resp.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}
