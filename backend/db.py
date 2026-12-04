"""SQLite storage for uploaded documents, print orders, and agent heartbeats."""
from __future__ import annotations

import sqlite3
import time
from pathlib import Path

AGENT_REPORTABLE_STATUSES = {
    "DOWNLOADING",
    "PROCESSING",
    "PRINT_SUBMITTED",
    "COMPLETED",
    "FAILED",
}

CLAIMABLE_REPEAT_STATUSES = ("QUEUED", "DOWNLOADING", "PROCESSING")
FILE_SERVABLE_STATUSES = ("QUEUED", "DOWNLOADING", "PROCESSING")


class ClaimConflict(Exception):
    """Raised when a job cannot be claimed in its current state."""


class Database:
    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=15, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute("PRAGMA journal_mode = WAL;")
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    original_name TEXT NOT NULL,
                    stored_path TEXT NOT NULL,
                    file_size INTEGER NOT NULL,
                    sha256 TEXT NOT NULL,
                    page_count INTEGER NOT NULL,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS orders (
                    job_id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL REFERENCES documents(id),
                    color_mode TEXT NOT NULL,
                    sides TEXT NOT NULL,
                    copies INTEGER NOT NULL,
                    page_range TEXT NOT NULL,
                    paper_size TEXT NOT NULL,
                    orientation TEXT NOT NULL,
                    selected_pages INTEGER NOT NULL,
                    sheets INTEGER NOT NULL,
                    rate_inr INTEGER NOT NULL,
                    amount_inr INTEGER NOT NULL,
                    amount_paise INTEGER NOT NULL,
                    currency TEXT NOT NULL,
                    status TEXT NOT NULL,
                    payment_verified INTEGER NOT NULL DEFAULT 0,
                    razorpay_order_id TEXT UNIQUE,
                    razorpay_payment_id TEXT,
                    razorpay_signature TEXT,
                    agent_message TEXT NOT NULL DEFAULT '',
                    spooler_job_id TEXT,
                    claimed_at REAL,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_orders_status_created
                    ON orders(status, created_at);

                CREATE TABLE IF NOT EXISTS agent_heartbeats (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    printer TEXT NOT NULL,
                    printer_status TEXT NOT NULL,
                    dry_run INTEGER NOT NULL,
                    updated_at REAL NOT NULL
                );
                """
            )

    def create_document(
        self,
        *,
        doc_id: str,
        original_name: str,
        stored_path: str,
        file_size: int,
        sha256: str,
        page_count: int,
    ) -> dict:
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO documents (id, original_name, stored_path, file_size, sha256, page_count, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (doc_id, original_name, stored_path, file_size, sha256, page_count, now),
            )
        return self.get_document(doc_id)  # type: ignore[return-value]

    def get_document(self, doc_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return dict(row) if row else None

    def create_order(
        self,
        *,
        job_id: str,
        document_id: str,
        color_mode: str,
        sides: str,
        copies: int,
        page_range: str,
        paper_size: str,
        orientation: str,
        selected_pages: int,
        sheets: int,
        rate_inr: int,
        amount_inr: int,
        amount_paise: int,
        currency: str,
        razorpay_order_id: str,
    ) -> dict:
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO orders (
                    job_id, document_id, color_mode, sides, copies, page_range,
                    paper_size, orientation, selected_pages, sheets, rate_inr,
                    amount_inr, amount_paise, currency, status, payment_verified,
                    razorpay_order_id, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?, ?)
                """,
                (
                    job_id,
                    document_id,
                    color_mode,
                    sides,
                    copies,
                    page_range,
                    paper_size,
                    orientation,
                    selected_pages,
                    sheets,
                    rate_inr,
                    amount_inr,
                    amount_paise,
                    currency,
                    razorpay_order_id,
                    now,
                    now,
                ),
            )
        return self.get_order(job_id)  # type: ignore[return-value]

    def get_order(self, job_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT o.*, d.original_name, d.stored_path, d.file_size, d.sha256, d.page_count
                FROM orders o
                JOIN documents d ON d.id = o.document_id
                WHERE o.job_id = ?
                """,
                (job_id,),
            ).fetchone()
        return dict(row) if row else None

    def get_order_by_razorpay_order_id(self, razorpay_order_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT o.*, d.original_name, d.stored_path, d.file_size, d.sha256, d.page_count
                FROM orders o
                JOIN documents d ON d.id = o.document_id
                WHERE o.razorpay_order_id = ?
                """,
                (razorpay_order_id,),
            ).fetchone()
        return dict(row) if row else None

    def mark_order_paid(
        self,
        *,
        job_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str = "",
    ) -> dict | None:
        now = time.time()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT status, payment_verified FROM orders WHERE job_id = ?", (job_id,)
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK")
                return None
            if row["status"] == "PENDING":
                conn.execute(
                    """
                    UPDATE orders
                    SET status = 'PAID',
                        payment_verified = 1,
                        razorpay_payment_id = ?,
                        razorpay_signature = ?,
                        updated_at = ?
                    WHERE job_id = ? AND status = 'PENDING'
                    """,
                    (razorpay_payment_id, razorpay_signature, now, job_id),
                )
            conn.execute("COMMIT")
        return self.get_order(job_id)

    def list_agent_jobs(self) -> list[dict]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT job_id
                FROM orders
                WHERE payment_verified = 1
                  AND status IN ('PAID', 'QUEUED')
                ORDER BY created_at ASC
                """
            ).fetchall()
        return [{"job_id": r["job_id"]} for r in rows]

    def claim_job(self, job_id: str) -> dict | None:
        """Atomically verifies payment and transitions PAID -> QUEUED (or allows active repeat)."""
        now = time.time()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT status, payment_verified FROM orders WHERE job_id = ?",
                (job_id,),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK")
                return None

            if row["payment_verified"] != 1:
                conn.execute("ROLLBACK")
                raise ClaimConflict("Payment has not been verified for this job.")

            status = row["status"]
            if status == "PAID":
                updated = conn.execute(
                    """
                    UPDATE orders
                    SET status = 'QUEUED', claimed_at = ?, updated_at = ?
                    WHERE job_id = ? AND status = 'PAID' AND payment_verified = 1
                    """,
                    (now, now, job_id),
                )
                if updated.rowcount != 1:
                    conn.execute("ROLLBACK")
                    raise ClaimConflict("Job could not be claimed.")
            elif status not in CLAIMABLE_REPEAT_STATUSES:
                conn.execute("ROLLBACK")
                raise ClaimConflict(f"Job is already in status {status}.")

            conn.execute("COMMIT")

        return self.get_order(job_id)

    def update_job_status(
        self,
        *,
        job_id: str,
        status: str,
        message: str = "",
        spooler_job_id: str | None = None,
    ) -> dict | None:
        if status not in AGENT_REPORTABLE_STATUSES:
            raise ValueError(f"Unsupported status: {status}")

        now = time.time()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT status, payment_verified FROM orders WHERE job_id = ?",
                (job_id,),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK")
                return None
            if row["payment_verified"] != 1:
                conn.execute("ROLLBACK")
                raise ClaimConflict("Cannot update unpaid job.")

            conn.execute(
                """
                UPDATE orders
                SET status = ?,
                    agent_message = ?,
                    spooler_job_id = COALESCE(?, spooler_job_id),
                    updated_at = ?
                WHERE job_id = ?
                """,
                (
                    status,
                    (message or "")[:500],
                    str(spooler_job_id) if spooler_job_id is not None else None,
                    now,
                    job_id,
                ),
            )
            conn.execute("COMMIT")
        return self.get_order(job_id)

    def save_heartbeat(self, *, printer: str, printer_status: str, dry_run: bool) -> None:
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO agent_heartbeats (id, printer, printer_status, dry_run, updated_at)
                VALUES (1, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    printer = excluded.printer,
                    printer_status = excluded.printer_status,
                    dry_run = excluded.dry_run,
                    updated_at = excluded.updated_at
                """,
                (printer[:200], printer_status[:200], 1 if dry_run else 0, now),
            )

    def get_heartbeat(self) -> dict | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM agent_heartbeats WHERE id = 1").fetchone()
        if not row:
            return None
        return {
            "printer": row["printer"],
            "printerStatus": row["printer_status"],
            "dryRun": bool(row["dry_run"]),
            "updatedAt": row["updated_at"],
        }

    def cleanup_expired_documents(self, retention_hours: float) -> int:
        """Removes expired unreferenced or finished document PDFs from disk."""
        cutoff = time.time() - retention_hours * 3600
        removed = 0
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT d.id, d.stored_path
                FROM documents d
                WHERE d.created_at < ?
                  AND NOT EXISTS (
                    SELECT 1 FROM orders o
                    WHERE o.document_id = d.id
                      AND o.status IN ('PENDING', 'PAID', 'QUEUED', 'DOWNLOADING', 'PROCESSING', 'PRINT_SUBMITTED')
                  )
                """,
                (cutoff,),
            ).fetchall()

        for row in rows:
            path = Path(row["stored_path"])
            if path.exists():
                try:
                    path.unlink()
                    removed += 1
                except OSError:
                    pass
        return removed
