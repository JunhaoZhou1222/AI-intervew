"""Read an uploaded PDF CV in memory; never save the file or its text."""
from io import BytesIO

from fastapi import HTTPException
from pypdf import PdfReader

MAX_CV_BYTES = 5 * 1024 * 1024
MAX_CV_PAGES = 10
MAX_CV_TEXT = 20_000


def read_cv(content: bytes, filename: str) -> dict:
    filename = filename.replace("\\", "/").rsplit("/", 1)[-1]
    if not filename.lower().endswith(".pdf") or len(filename) > 255:
        raise HTTPException(415, "Please upload your CV as a PDF.")
    if len(content) > MAX_CV_BYTES:
        raise HTTPException(413, "Your CV must be 5 MB or smaller.")
    if not content:
        raise HTTPException(422, "This file is empty. Please choose another PDF.")
    if not content.startswith(b"%PDF-"):
        raise HTTPException(415, "This file is not a valid PDF. Save your CV as a PDF and upload it again.")
    try:
        reader = PdfReader(BytesIO(content))
        if reader.is_encrypted:
            raise HTTPException(422, "This PDF is password-protected. Please upload a copy without a password.")
        page_count = len(reader.pages)
        if not 1 <= page_count <= MAX_CV_PAGES:
            raise HTTPException(422, "Please upload a CV with 1 to 10 pages.")
        parts = []
        for page in reader.pages:
            contents = page.get_contents()
            if contents is not None and len(contents.get_data()) > 5 * 1024 * 1024:
                raise HTTPException(422, "One page is too complex to read. Save your CV as a simpler, text-based PDF and try again.")
            parts.append((page.extract_text() or "").strip())
            if sum(map(len, parts)) + len(parts) - 1 > MAX_CV_TEXT:
                raise HTTPException(422, "Your CV is too long. Shorten it to 20,000 characters or fewer.")
        text = "\n".join(parts).strip()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, "This PDF could not be read. Save a new copy and upload it again.") from exc
    if not text:
        raise HTTPException(422, "No text was found. Upload a PDF with text you can select and copy.")
    return {"filename": filename, "text": text, "pages": page_count}
