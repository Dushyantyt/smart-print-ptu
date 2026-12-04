"""Razorpay SDK wrapper for order creation, payment lookup, and HMAC-SHA256 verification."""
from __future__ import annotations

import razorpay
import requests
from razorpay.errors import (
    BadRequestError,
    GatewayError,
    ServerError,
    SignatureVerificationError,
)


class RazorpayError(Exception):
    """Raised when Razorpay API communication or authentication fails."""

    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.status_code = status_code


class RazorpayClient:
    def __init__(self, key_id: str, key_secret: str, webhook_secret: str = ""):
        self.key_id = key_id
        self.key_secret = key_secret
        self.webhook_secret = webhook_secret
        self._client = (
            razorpay.Client(auth=(key_id, key_secret)) if self.is_configured else None
        )

    @property
    def is_configured(self) -> bool:
        return bool(self.key_id and self.key_secret)

    def _require_client(self) -> razorpay.Client:
        if not self._client:
            raise RazorpayError(
                "Razorpay credentials are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env.",
                status_code=401,
            )
        return self._client

    @staticmethod
    def _map_sdk_error(exc: Exception, fallback: str) -> RazorpayError:
        message = str(exc).strip() or fallback
        lower = message.lower()
        if isinstance(exc, BadRequestError) and (
            "authentication" in lower or "unauthorized" in lower or "key" in lower
        ):
            return RazorpayError(message, status_code=401)
        return RazorpayError(message, status_code=500)

    def create_order(
        self,
        *,
        amount_paise: int,
        currency: str,
        receipt: str,
        notes: dict | None = None,
    ) -> dict:
        if amount_paise < 100:
            raise RazorpayError("Minimum order amount is 100 paise (₹1).", status_code=400)

        client = self._require_client()
        try:
            return client.order.create(
                {
                    "amount": amount_paise,
                    "currency": currency,
                    "receipt": receipt,
                    "notes": notes or {},
                }
            )
        except (BadRequestError, GatewayError, ServerError, requests.RequestException, ValueError) as exc:
            raise self._map_sdk_error(exc, "Failed to create Razorpay order.") from exc

    def fetch_payment(self, payment_id: str) -> dict:
        client = self._require_client()
        try:
            return client.payment.fetch(payment_id)
        except (BadRequestError, GatewayError, ServerError, requests.RequestException, ValueError) as exc:
            raise self._map_sdk_error(exc, "Could not fetch payment details from Razorpay.") from exc

    def verify_checkout_signature(
        self,
        *,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
    ) -> bool:
        if (
            not self._client
            or not razorpay_order_id
            or not razorpay_payment_id
            or not razorpay_signature
        ):
            return False
        try:
            self._client.utility.verify_payment_signature(
                {
                    "razorpay_order_id": razorpay_order_id,
                    "razorpay_payment_id": razorpay_payment_id,
                    "razorpay_signature": razorpay_signature,
                }
            )
            return True
        except SignatureVerificationError:
            return False

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> bool:
        if not self._client or not self.webhook_secret or not signature_header:
            return False
        try:
            body_text = raw_body.decode("utf-8")
            self._client.utility.verify_webhook_signature(
                body_text, signature_header, self.webhook_secret
            )
            return True
        except (SignatureVerificationError, UnicodeDecodeError):
            return False
