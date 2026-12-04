"""End-to-end tests for the SmartPrint Flask backend (frontend + print agent APIs)."""
from __future__ import annotations

import hashlib
import hmac
import io
import json

import pymupdf
import pytest

from backend.app import create_app
from backend.config import Config


def make_pdf_bytes(page_count: int = 3) -> bytes:
    doc = pymupdf.open()
    for index in range(page_count):
        page = doc.new_page()
        page.insert_text((72, 72), f"SmartPrint Test Page {index + 1}")
    data = doc.tobytes()
    doc.close()
    return data


class FakeRazorpay:
    def __init__(self, key_id: str = "rzp_test_key", key_secret: str = "rzp_test_secret_123", webhook_secret: str = "whsec_test_123"):
        self.key_id = key_id
        self.key_secret = key_secret
        self.webhook_secret = webhook_secret
        self.orders: dict[str, dict] = {}
        self.payments: dict[str, dict] = {}
        self._seq = 0

    @property
    def is_configured(self) -> bool:
        return bool(self.key_id and self.key_secret)

    def create_order(self, *, amount_paise: int, currency: str, receipt: str, notes=None) -> dict:
        self._seq += 1
        order_id = f"order_test_{self._seq}"
        record = {"id": order_id, "amount": amount_paise, "currency": currency, "receipt": receipt}
        self.orders[order_id] = record
        return record

    def sign_checkout(self, rzp_order_id: str, rzp_payment_id: str) -> str:
        payload = f"{rzp_order_id}|{rzp_payment_id}".encode("utf-8")
        return hmac.new(self.key_secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()

    def verify_checkout_signature(self, *, razorpay_order_id: str, razorpay_payment_id: str, razorpay_signature: str) -> bool:
        expected = self.sign_checkout(razorpay_order_id, razorpay_payment_id)
        return hmac.compare_digest(expected, razorpay_signature)

    def fetch_payment(self, payment_id: str) -> dict:
        return self.payments[payment_id]

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> bool:
        expected = hmac.new(self.webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature_header)


@pytest.fixture
def env(tmp_path):
    token = "agent_secret_token_with_24_plus_chars"
    cfg = Config(
        agent_api_token=token,
        razorpay_key_id="rzp_test_key",
        razorpay_key_secret="rzp_test_secret_123",
        razorpay_webhook_secret="whsec_test_123",
        frontend_origins=["http://localhost:5173"],
        db_path=tmp_path / "smartprint.db",
        uploads_dir=tmp_path / "uploads",
        max_file_mb=1,
        max_pages=20,
        max_copies=10,
        max_printed_pages=50,
    )
    rzp = FakeRazorpay()
    app = create_app(cfg, razorpay=rzp)
    app.config["TESTING"] = True
    return app.test_client(), rzp, token


def test_upload_rejects_invalid_and_accepts_valid_pdf(env):
    client, _, _ = env

    # Non-PDF rejected
    bad = client.post(
        "/api/documents",
        data={"file": (io.BytesIO(b"not a pdf"), "notes.txt")},
        content_type="multipart/form-data",
    )
    assert bad.status_code == 400

    # Valid 4-page PDF accepted with server-verified page count
    pdf = make_pdf_bytes(4)
    ok = client.post(
        "/api/documents",
        data={"file": (io.BytesIO(pdf), "assignment.pdf")},
        content_type="multipart/form-data",
    )
    assert ok.status_code == 201
    body = ok.get_json()
    assert body["pageCount"] == 4
    assert body["documentId"].startswith("doc_")


def test_full_order_payment_and_agent_flow(env):
    client, rzp, token = env
    auth = {"Authorization": f"Bearer {token}"}
    pdf = make_pdf_bytes(5)

    # 1. Upload document
    up = client.post(
        "/api/documents",
        data={"file": (io.BytesIO(pdf), "lab.pdf")},
        content_type="multipart/form-data",
    )
    doc_id = up.get_json()["documentId"]

    # 2. Create order (pages 1-3,5 -> 4 pages * 2 copies * ₹5 color = ₹40 = 4000 paise)
    ord_resp = client.post(
        "/api/orders",
        json={
            "documentId": doc_id,
            "colorMode": "color",
            "sides": "double",
            "copies": 2,
            "pageRange": "1-3, 5",
        },
    )
    assert ord_resp.status_code == 201
    order = ord_resp.get_json()
    assert order["amount"] == 40
    assert order["amountPaise"] == 4000
    assert order["selectedPages"] == 4
    assert order["sheets"] == 4  # ceil(4/2) * 2
    assert order["status"] == "PENDING"

    job_id = order["orderId"]
    rzp_order_id = order["razorpayOrderId"]

    # 3. Unpaid job MUST NOT appear in agent queue or be claimable
    assert client.get("/api/agent/jobs", headers=auth).get_json()["jobs"] == []
    assert client.post(f"/api/agent/jobs/{job_id}/claim", headers=auth).status_code == 409
    assert client.get(f"/api/agent/jobs/{job_id}/file", headers=auth).status_code == 409

    # 4. Verify Razorpay payment
    pay_id = "pay_test_999"
    rzp.payments[pay_id] = {
        "id": pay_id,
        "order_id": rzp_order_id,
        "amount": 4000,
        "currency": "INR",
        "status": "captured",
    }
    sig = rzp.sign_checkout(rzp_order_id, pay_id)
    verify = client.post(
        f"/api/orders/{job_id}/verify-payment",
        json={
            "razorpay_order_id": rzp_order_id,
            "razorpay_payment_id": pay_id,
            "razorpay_signature": sig,
        },
    )
    assert verify.status_code == 200
    assert verify.get_json()["status"] == "PAID"
    assert verify.get_json()["paymentVerified"] is True

    # 5. Agent polls, claims, downloads, and updates status
    jobs = client.get("/api/agent/jobs", headers=auth).get_json()["jobs"]
    assert jobs == [{"job_id": job_id}]

    claim = client.post(f"/api/agent/jobs/{job_id}/claim", headers=auth)
    assert claim.status_code == 200
    job = claim.get_json()["job"]
    assert job["payment_verified"] is True
    assert job["status"] == "QUEUED"
    assert job["page_range"] == "1-3,5"
    assert job["file_size"] == len(pdf)
    assert job["sha256"] == hashlib.sha256(pdf).hexdigest()

    # Repeat claim while QUEUED succeeds
    assert client.post(f"/api/agent/jobs/{job_id}/claim", headers=auth).status_code == 200

    # File download returns exact PDF bytes
    dl = client.get(f"/api/agent/jobs/{job_id}/file", headers=auth)
    assert dl.status_code == 200
    assert dl.data == pdf

    # Agent updates statuses
    for st in ("DOWNLOADING", "PROCESSING", "PRINT_SUBMITTED", "COMPLETED"):
        rep = client.post(
            f"/api/agent/jobs/{job_id}/status",
            headers=auth,
            json={"status": st, "message": f"state {st}", "spooler_job_id": "42"},
        )
        assert rep.status_code == 200

    # Completed job can no longer be claimed or listed
    assert client.get("/api/agent/jobs", headers=auth).get_json()["jobs"] == []
    assert client.post(f"/api/agent/jobs/{job_id}/claim", headers=auth).status_code == 409

    # Frontend status check sees COMPLETED
    status_resp = client.get(f"/api/orders/{job_id}")
    assert status_resp.status_code == 200
    assert status_resp.get_json()["status"] == "COMPLETED"


def test_agent_requires_valid_token_and_webhook_verifies_amount(env):
    client, rzp, _ = env
    assert client.get("/api/agent/jobs").status_code == 401
    assert client.get("/api/agent/jobs", headers={"Authorization": "Bearer wrong"}).status_code == 401

    pdf = make_pdf_bytes(2)
    doc_id = client.post(
        "/api/documents",
        data={"file": (io.BytesIO(pdf), "a.pdf")},
        content_type="multipart/form-data",
    ).get_json()["documentId"]

    order = client.post(
        "/api/orders",
        json={"documentId": doc_id, "colorMode": "bw", "sides": "single", "copies": 1, "pageRange": "all"},
    ).get_json()

    # Webhook with mismatched amount is rejected
    bad_body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": "pay_1", "order_id": order["razorpayOrderId"], "amount": 100, "currency": "INR"}}},
    }).encode("utf-8")
    bad_sig = hmac.new(rzp.webhook_secret.encode("utf-8"), bad_body, hashlib.sha256).hexdigest()
    assert client.post("/api/webhooks/razorpay", data=bad_body, headers={"X-Razorpay-Signature": bad_sig}).status_code == 400

    # Webhook with exact amount marks order PAID
    good_body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": "pay_1", "order_id": order["razorpayOrderId"], "amount": 400, "currency": "INR"}}},
    }).encode("utf-8")
    good_sig = hmac.new(rzp.webhook_secret.encode("utf-8"), good_body, hashlib.sha256).hexdigest()
    assert client.post("/api/webhooks/razorpay", data=good_body, headers={"X-Razorpay-Signature": good_sig}).status_code == 200
    assert client.get(f"/api/orders/{order['orderId']}").get_json()["status"] == "PAID"


def test_cors_headers_for_configured_frontend_origin(env):
    client, _, _ = env
    resp = client.get("/api/pricing", headers={"Origin": "http://localhost:5173"})
    assert resp.status_code == 200
    assert resp.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"


def test_verify_payment_rejects_missing_fields_and_signature_mismatch(env):
    client, rzp, _ = env
    pdf = make_pdf_bytes(2)
    doc_id = client.post(
        "/api/documents",
        data={"file": (io.BytesIO(pdf), "check.pdf")},
        content_type="multipart/form-data",
    ).get_json()["documentId"]

    order = client.post(
        "/api/orders",
        json={"documentId": doc_id, "colorMode": "bw", "sides": "single", "copies": 1, "pageRange": "all"},
    ).get_json()
    job_id = order["orderId"]
    rzp_order_id = order["razorpayOrderId"]

    # Missing fields -> 400
    missing = client.post(
        f"/api/orders/{job_id}/verify-payment",
        json={"razorpay_order_id": rzp_order_id},
    )
    assert missing.status_code == 400

    # Signature mismatch -> 400 and order remains PENDING (not PAID)
    mismatch = client.post(
        f"/api/orders/{job_id}/verify-payment",
        json={
            "razorpay_order_id": rzp_order_id,
            "razorpay_payment_id": "pay_bad_1",
            "razorpay_signature": "invalid_sig",
        },
    )
    assert mismatch.status_code == 400
    status_resp = client.get(f"/api/orders/{job_id}").get_json()
    assert status_resp["status"] == "PENDING"
    assert status_resp["paymentVerified"] is False


def test_razorpay_sdk_client_signature_and_error_mapping(tmp_path):
    from backend.razorpay_client import RazorpayClient, RazorpayError

    unconfigured = RazorpayClient("", "")
    with pytest.raises(RazorpayError) as exc_info:
        unconfigured.create_order(amount_paise=200, currency="INR", receipt="r1")
    assert exc_info.value.status_code == 401

    client = RazorpayClient("rzp_test_key", "rzp_test_secret_123")
    with pytest.raises(RazorpayError) as min_exc:
        client.create_order(amount_paise=50, currency="INR", receipt="r2")
    assert min_exc.value.status_code == 400

    sig = hmac.new(b"rzp_test_secret_123", b"order_1|pay_1", hashlib.sha256).hexdigest()
    assert client.verify_checkout_signature(
        razorpay_order_id="order_1",
        razorpay_payment_id="pay_1",
        razorpay_signature=sig,
    ) is True
    assert client.verify_checkout_signature(
        razorpay_order_id="order_1",
        razorpay_payment_id="pay_1",
        razorpay_signature="wrong",
    ) is False
