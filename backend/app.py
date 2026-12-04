"""Flask backend connecting the SmartPrint React frontend and Windows Print Agent."""
from __future__ import annotations

import hmac
import json
import re
import uuid
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_file
from werkzeug.exceptions import HTTPException

from .config import (
    ALLOWED_ORIENTATIONS,
    ALLOWED_PAPER_SIZES,
    PRICING_INR,
    SIDES,
    Config,
    load_config,
)
from .db import AGENT_REPORTABLE_STATUSES, FILE_SERVABLE_STATUSES, ClaimConflict, Database
from .pdf_utils import ValidationError, calculate_order_quote, inspect_pdf_bytes
from .razorpay_client import RazorpayClient, RazorpayError


_LOCAL_DEV_ORIGIN_RE = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")


def _is_allowed_origin(origin: str, configured: list[str]) -> bool:
    if not origin:
        return False
    return origin in configured or bool(_LOCAL_DEV_ORIGIN_RE.fullmatch(origin))
def _serialize_order_for_client(order: dict) -> dict:
    return {
        "orderId": order["job_id"],
        "documentId": order["document_id"],
        "fileName": order["original_name"],
        "status": order["status"],
        "paymentVerified": bool(order["payment_verified"]),
        "amount": order["amount_inr"],
        "amountPaise": order["amount_paise"],
        "currency": order["currency"],
        "selectedPages": order["selected_pages"],
        "sheets": order["sheets"],
        "copies": order["copies"],
        "colorMode": order["color_mode"],
        "sides": order["sides"],
        "pageRange": order["page_range"],
        "message": order["agent_message"],
        "updatedAt": order["updated_at"],
    }


def _serialize_job_for_agent(order: dict) -> dict:
    return {
        "job_id": order["job_id"],
        "status": order["status"],
        "payment_verified": bool(order["payment_verified"]),
        "file_size": order["file_size"],
        "sha256": order["sha256"],
        "page_range": order["page_range"],
        "copies": order["copies"],
        "color_mode": order["color_mode"],
        "sides": order["sides"],
        "paper_size": order["paper_size"],
        "orientation": order["orientation"],
    }


def create_app(
    config: Config | None = None,
    razorpay: RazorpayClient | None = None,
) -> Flask:
    cfg = config or load_config()
    cfg.uploads_dir.mkdir(parents=True, exist_ok=True)
    db = Database(cfg.db_path)
    rzp = razorpay or RazorpayClient(
        cfg.razorpay_key_id,
        cfg.razorpay_key_secret,
        cfg.razorpay_webhook_secret,
    )

    app = Flask(__name__)
    # Allow slight overhead for multipart form boundary alongside the PDF.
    app.config["MAX_CONTENT_LENGTH"] = cfg.max_file_bytes + 1024 * 1024
    app.config["DB"] = db
    app.config["CONFIG"] = cfg

    @app.before_request
    def handle_preflight_and_agent_auth():
        if request.path.startswith("/api/agent/"):
            if not cfg.agent_api_token or len(cfg.agent_api_token) < 24:
                return jsonify(error="Agent API token is not configured on server."), 401
            expected = f"Bearer {cfg.agent_api_token}".encode("utf-8")
            actual = request.headers.get("Authorization", "").encode("utf-8")
            if not hmac.compare_digest(actual, expected):
                return jsonify(error="Unauthorized agent token."), 401
            return None

        if request.method == "OPTIONS" and request.path.startswith("/api/"):
            return app.make_default_options_response()
        return None

    @app.after_request
    def add_cors_headers(response):
        origin = request.headers.get("Origin", "").rstrip("/")
        if (
            request.path.startswith("/api/")
            and not request.path.startswith("/api/agent/")
            and not request.path.startswith("/api/webhooks/")
            and _is_allowed_origin(origin, cfg.frontend_origins)
        ):
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Vary"] = "Origin"
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        return response

    @app.errorhandler(HTTPException)
    def handle_http_error(error: HTTPException):
        if request.path.startswith("/api/"):
            message = error.description or error.name
            if error.code == 413:
                message = f"File exceeds the maximum allowed size of {cfg.max_file_mb} MB."
            return jsonify(error=message), error.code
        return error

    # --- Public / Frontend endpoints ---

    @app.get("/api/health")
    def health():
        return jsonify(
            ok=True,
            razorpayConfigured=rzp.is_configured,
            agentHeartbeat=db.get_heartbeat(),
        )

    @app.get("/api/pricing")
    def pricing():
        return jsonify(
            currency="INR",
            colorModes=PRICING_INR,
            sides=SIDES,
            maxCopies=cfg.max_copies,
            maxFileSize=cfg.max_file_bytes,
            maxPages=cfg.max_pages,
            maxPrintedPages=cfg.max_printed_pages,
        )

    @app.post("/api/documents")
    def upload_document():
        db.cleanup_expired_documents(cfg.file_retention_hours)

        uploaded = request.files.get("file")
        if not uploaded or not uploaded.filename:
            return jsonify(error="Please choose a PDF file to upload."), 400

        if not uploaded.filename.lower().endswith(".pdf"):
            return jsonify(error="Only .pdf files are allowed."), 400

        raw_bytes = uploaded.read()
        try:
            info = inspect_pdf_bytes(raw_bytes, cfg.max_file_bytes, cfg.max_pages)
        except ValidationError as exc:
            return jsonify(error=str(exc)), 400

        doc_id = f"doc_{uuid.uuid4().hex[:16]}"
        stored_path = cfg.uploads_dir / f"{doc_id}.pdf"
        stored_path.write_bytes(raw_bytes)

        doc = db.create_document(
            doc_id=doc_id,
            original_name=Path(uploaded.filename).name[:200],
            stored_path=str(stored_path),
            file_size=info.file_size,
            sha256=info.sha256,
            page_count=info.page_count,
        )

        return (
            jsonify(
                documentId=doc["id"],
                fileName=doc["original_name"],
                fileSize=doc["file_size"],
                pageCount=doc["page_count"],
            ),
            201,
        )

    @app.post("/api/orders")
    def create_order():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify(error="Invalid JSON request body."), 400

        doc_id = payload.get("documentId")
        if not isinstance(doc_id, str) or not doc_id.strip():
            return jsonify(error="documentId is required."), 400

        doc = db.get_document(doc_id.strip())
        if not doc or not Path(doc["stored_path"]).is_file():
            return jsonify(error="Uploaded document was not found. Please upload your PDF again."), 404

        color_mode = str(payload.get("colorMode", "bw"))
        sides = str(payload.get("sides", "single"))
        raw_copies = payload.get("copies", 1)
        page_range = payload.get("pageRange", "all")
        paper_size = str(payload.get("paperSize", "A4")).upper()
        orientation = str(payload.get("orientation", "auto")).lower()

        if paper_size not in ALLOWED_PAPER_SIZES:
            return jsonify(error="Unsupported paper size."), 400
        if orientation not in ALLOWED_ORIENTATIONS:
            return jsonify(error="Unsupported page orientation."), 400

        try:
            quote = calculate_order_quote(
                total_pages=doc["page_count"],
                color_mode=color_mode,
                sides=sides,
                copies=raw_copies,
                page_range=page_range,
                max_copies=cfg.max_copies,
                max_printed_pages=cfg.max_printed_pages,
            )
        except ValidationError as exc:
            return jsonify(error=str(exc)), 400

        if quote.amount_paise < 100:
            return jsonify(error="Order amount must be at least 100 paise (₹1)."), 400

        job_id = f"sp_{uuid.uuid4().hex[:16]}"
        try:
            rzp_order = rzp.create_order(
                amount_paise=quote.amount_paise,
                currency="INR",
                receipt=job_id,
                notes={"job_id": job_id, "document_id": doc["id"]},
            )
        except RazorpayError as exc:
            return jsonify(error=str(exc)), exc.status_code

        razorpay_order_id = rzp_order.get("id")
        if not razorpay_order_id or rzp_order.get("amount") != quote.amount_paise:
            return jsonify(error="Payment gateway returned an unexpected order response."), 500

        order = db.create_order(
            job_id=job_id,
            document_id=doc["id"],
            color_mode=color_mode,
            sides=sides,
            copies=raw_copies,
            page_range=quote.canonical_page_range,
            paper_size=paper_size,
            orientation=orientation,
            selected_pages=quote.selected_pages,
            sheets=quote.sheets,
            rate_inr=quote.rate_inr,
            amount_inr=quote.amount_inr,
            amount_paise=quote.amount_paise,
            currency="INR",
            razorpay_order_id=razorpay_order_id,
        )

        return (
            jsonify(
                orderId=order["job_id"],
                amount=order["amount_inr"],
                amountPaise=order["amount_paise"],
                currency=order["currency"],
                razorpayOrderId=order["razorpay_order_id"],
                razorpayKeyId=cfg.razorpay_key_id,
                selectedPages=order["selected_pages"],
                sheets=order["sheets"],
                status=order["status"],
            ),
            201,
        )

    @app.post("/api/orders/<order_id>/verify-payment")
    def verify_payment(order_id: str):
        order = db.get_order(order_id)
        if not order:
            return jsonify(error="Order not found."), 404

        payload = request.get_json(silent=True) or {}
        rzp_order_id = str(payload.get("razorpay_order_id", "")).strip()
        rzp_payment_id = str(payload.get("razorpay_payment_id", "")).strip()
        rzp_signature = str(payload.get("razorpay_signature", "")).strip()

        if not rzp_order_id or not rzp_payment_id or not rzp_signature:
            return jsonify(error="Missing required payment verification fields."), 400

        if rzp_order_id != order["razorpay_order_id"]:
            return jsonify(error="Payment order ID does not match this order."), 400

        if not rzp.verify_checkout_signature(
            razorpay_order_id=rzp_order_id,
            razorpay_payment_id=rzp_payment_id,
            razorpay_signature=rzp_signature,
        ):
            return jsonify(error="Invalid payment signature."), 400

        try:
            payment = rzp.fetch_payment(rzp_payment_id)
        except RazorpayError as exc:
            return jsonify(error=str(exc)), exc.status_code

        if (
            payment.get("order_id") != order["razorpay_order_id"]
            or payment.get("amount") != order["amount_paise"]
            or payment.get("currency") != order["currency"]
            or payment.get("status") not in ("captured", "authorized")
        ):
            return jsonify(error="Payment amount or status did not match the order."), 400

        updated = db.mark_order_paid(
            job_id=order_id,
            razorpay_payment_id=rzp_payment_id,
            razorpay_signature=rzp_signature,
        )
        return jsonify(_serialize_order_for_client(updated))

    @app.get("/api/orders/<order_id>")
    def get_order_status(order_id: str):
        order = db.get_order(order_id)
        if not order:
            return jsonify(error="Order not found."), 404
        return jsonify(_serialize_order_for_client(order))

    @app.post("/api/webhooks/razorpay")
    def razorpay_webhook():
        raw_body = request.get_data()
        signature = request.headers.get("X-Razorpay-Signature", "")
        if not rzp.verify_webhook_signature(raw_body, signature):
            return jsonify(error="Invalid webhook signature."), 400

        try:
            event = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return jsonify(error="Invalid webhook JSON."), 400

        event_name = event.get("event")
        if event_name not in ("payment.captured", "order.paid"):
            return jsonify(ok=True, ignored=True)

        payment_entity = (
            event.get("payload", {}).get("payment", {}).get("entity", {})
        )
        rzp_order_id = payment_entity.get("order_id")
        rzp_payment_id = payment_entity.get("id", "")
        if not rzp_order_id:
            return jsonify(ok=True, ignored=True)

        order = db.get_order_by_razorpay_order_id(rzp_order_id)
        if not order:
            return jsonify(ok=True, ignored=True)

        if (
            payment_entity.get("amount") != order["amount_paise"]
            or payment_entity.get("currency") != order["currency"]
        ):
            return jsonify(error="Payment amount mismatch."), 400

        db.mark_order_paid(job_id=order["job_id"], razorpay_payment_id=rzp_payment_id)
        return jsonify(ok=True)

    # --- Windows Print Agent endpoints (see SmartPrint_Print_Agent/docs/BACKEND_API.md) ---

    @app.get("/api/agent/jobs")
    def agent_jobs():
        return jsonify(jobs=db.list_agent_jobs())

    @app.post("/api/agent/jobs/<job_id>/claim")
    def agent_claim_job(job_id: str):
        try:
            job = db.claim_job(job_id)
        except ClaimConflict as exc:
            return jsonify(error=str(exc)), 409
        if not job:
            return jsonify(error="Job not found."), 404
        return jsonify(job=_serialize_job_for_agent(job))

    @app.get("/api/agent/jobs/<job_id>/file")
    def agent_download_file(job_id: str):
        order = db.get_order(job_id)
        if not order:
            abort(404)
        if order["payment_verified"] != 1 or order["status"] not in FILE_SERVABLE_STATUSES:
            abort(409)
        file_path = Path(order["stored_path"])
        if not file_path.is_file():
            abort(404)
        return send_file(file_path, mimetype="application/pdf")

    @app.post("/api/agent/jobs/<job_id>/status")
    def agent_update_status(job_id: str):
        payload = request.get_json(silent=True) or {}
        status = payload.get("status")
        if status not in AGENT_REPORTABLE_STATUSES:
            return jsonify(error="Invalid job status."), 400
        try:
            updated = db.update_job_status(
                job_id=job_id,
                status=status,
                message=str(payload.get("message", "")),
                spooler_job_id=payload.get("spooler_job_id"),
            )
        except ClaimConflict as exc:
            return jsonify(error=str(exc)), 409
        if not updated:
            return jsonify(error="Job not found."), 404
        return jsonify(ok=True)

    @app.post("/api/agent/heartbeat")
    def agent_heartbeat():
        payload = request.get_json(silent=True) or {}
        db.save_heartbeat(
            printer=str(payload.get("printer", "")),
            printer_status=str(payload.get("printer_status", "")),
            dry_run=bool(payload.get("dry_run", True)),
        )
        return jsonify(ok=True)

    return app


def main() -> None:
    cfg = load_config()
    app = create_app(cfg)
    print(f"SmartPrint Flask backend listening on http://{cfg.host}:{cfg.port}")
    app.run(host=cfg.host, port=cfg.port, debug=cfg.debug)


if __name__ == "__main__":
    main()
