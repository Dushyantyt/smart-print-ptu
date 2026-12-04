"""Server-side PDF inspection, page-range parsing, and print pricing."""
from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass

import pymupdf

from .config import PRICING_INR, SIDES


class ValidationError(ValueError):
    """Raised when an uploaded PDF or print option fails validation."""


@dataclass(frozen=True)
class PdfInspection:
    page_count: int
    file_size: int
    sha256: str


@dataclass(frozen=True)
class OrderQuote:
    selected_pages: int
    canonical_page_range: str
    sheets: int
    rate_inr: int
    amount_inr: int
    amount_paise: int


_RANGE_PART_RE = re.compile(r"^(\d+)(?:\s*[-–]\s*(\d+))?$")


def inspect_pdf_bytes(raw_bytes: bytes, max_bytes: int, max_pages: int) -> PdfInspection:
    """Validates PDF magic bytes, structure, encryption, size, and page count."""
    if not raw_bytes:
        raise ValidationError("The uploaded file is empty.")
    if len(raw_bytes) > max_bytes:
        max_mb = max_bytes // (1024 * 1024)
        raise ValidationError(f"File exceeds the maximum allowed size of {max_mb} MB.")
    if b"%PDF-" not in raw_bytes[:1024]:
        raise ValidationError("File does not appear to be a valid PDF.")

    try:
        doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
    except Exception as exc:
        raise ValidationError("PDF appears to be damaged or unreadable.") from exc

    try:
        if doc.needs_pass:
            raise ValidationError(
                "This PDF is password-protected. Remove the password and upload again."
            )
        page_count = int(doc.page_count)
    finally:
        doc.close()

    if page_count < 1:
        raise ValidationError("The PDF contains no pages.")
    if page_count > max_pages:
        raise ValidationError(f"PDF has {page_count} pages; maximum allowed is {max_pages}.")

    return PdfInspection(
        page_count=page_count,
        file_size=len(raw_bytes),
        sha256=hashlib.sha256(raw_bytes).hexdigest(),
    )


def _compress_pages(sorted_pages: list[int]) -> str:
    """Formats sorted page numbers compactly, e.g. [1, 2, 3, 5] -> '1-3,5'."""
    if not sorted_pages:
        return ""
    ranges: list[str] = []
    start = prev = sorted_pages[0]
    for page in sorted_pages[1:]:
        if page == prev + 1:
            prev = page
        else:
            ranges.append(f"{start}-{prev}" if start != prev else str(start))
            start = prev = page
    ranges.append(f"{start}-{prev}" if start != prev else str(start))
    return ",".join(ranges)


def parse_page_range(range_input: str | None, total_pages: int) -> tuple[int, str]:
    """Parses 'all' or ranges such as '1-3, 5' into (selected_count, canonical_range)."""
    if range_input is None:
        return total_pages, "all"
    if not isinstance(range_input, str):
        raise ValidationError("Page range must be text.")

    trimmed = range_input.strip()
    if not trimmed or trimmed.lower() == "all":
        return total_pages, "all"

    parts = [p.strip() for p in trimmed.split(",") if p.strip()]
    if not parts:
        raise ValidationError("Enter page numbers, for example 1-3, 5.")

    pages: set[int] = set()
    for part in parts:
        match = _RANGE_PART_RE.fullmatch(part)
        if not match:
            raise ValidationError(
                f'"{part}" is not valid. Use numbers and ranges such as 1-3, 5.'
            )
        start = int(match.group(1))
        end = int(match.group(2) or match.group(1))
        if start < 1 or start > total_pages or end > total_pages:
            raise ValidationError(f"Pages must be between 1 and {total_pages}.")
        if start > end:
            raise ValidationError(f'"{part}" is backwards. Write the smaller number first.')
        pages.update(range(start, end + 1))

    sorted_pages = sorted(pages)
    if len(sorted_pages) == total_pages:
        return total_pages, "all"

    canonical = _compress_pages(sorted_pages)
    if len(canonical) > 500:
        raise ValidationError("Page range expression is too long.")
    return len(sorted_pages), canonical


def calculate_order_quote(
    *,
    total_pages: int,
    color_mode: str,
    sides: str,
    copies: int,
    page_range: str | None,
    max_copies: int,
    max_printed_pages: int,
) -> OrderQuote:
    """Calculates authoritative server-side pages, sheets, and INR/paise amount."""
    if color_mode not in PRICING_INR:
        raise ValidationError("Unsupported colour mode. Choose 'bw' or 'color'.")
    if sides not in SIDES:
        raise ValidationError("Unsupported sides option. Choose 'single' or 'double'.")
    if not isinstance(copies, int) or isinstance(copies, bool) or not (1 <= copies <= max_copies):
        raise ValidationError(f"Copies must be a whole number from 1 to {max_copies}.")

    selected_pages, canonical = parse_page_range(page_range, total_pages)
    total_printed_pages = selected_pages * copies
    if total_printed_pages > max_printed_pages:
        raise ValidationError(
            f"Total printed pages ({total_printed_pages}) exceeds the limit of {max_printed_pages}."
        )

    pages_per_sheet = SIDES[sides]["pagesPerSheet"]
    sheets = math.ceil(selected_pages / pages_per_sheet) * copies
    rate_inr = PRICING_INR[color_mode]["rate"]
    amount_inr = total_printed_pages * rate_inr

    return OrderQuote(
        selected_pages=selected_pages,
        canonical_page_range=canonical,
        sheets=sheets,
        rate_inr=rate_inr,
        amount_inr=amount_inr,
        amount_paise=amount_inr * 100,
    )
