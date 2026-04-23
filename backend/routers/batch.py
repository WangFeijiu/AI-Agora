"""
Batch Q&A — upload CSV, process questions serially, return results
"""
import asyncio
import csv
import io
import logging
import uuid
from typing import Optional

from fastapi import APIRouter, HTTPException, Request, UploadFile, File, Form
from pydantic import BaseModel

from ..security import InputFilter

logger = logging.getLogger(__name__)
router = APIRouter()


class BatchStatus(BaseModel):
    batch_id: str
    total: int
    completed: int
    status: str  # pending | running | completed | failed
    results: list


# In-memory batch tracking
_batches: dict[str, BatchStatus] = {}


@router.post("/api/batch/upload")
async def upload_batch(
    file: UploadFile = File(...),
    model_ids: str = Form(""),
    request: Request = None,
):
    """Upload CSV with questions column, process serially."""
    if not file.filename.endswith(".csv"):
        raise HTTPException(400, "Please upload a CSV file")

    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = content.decode("gbk", errors="replace")

    reader = csv.DictReader(io.StringIO(text))
    questions = []
    for row in reader:
        q = row.get("question") or row.get("Question") or row.get("问题") or ""
        q = q.strip()
        if q:
            questions.append(q)

    if not questions:
        raise HTTPException(400, "No valid questions found in CSV. Ensure column header is 'question' or '问题'")

    ids = [m.strip() for m in model_ids.split(",") if m.strip()]
    if not ids:
        raise HTTPException(400, "Please select at least one model")

    adapters = request.app.state.session_svc.scaler.adapters
    ids = [m for m in ids if m in adapters]
    if not ids:
        raise HTTPException(400, "No valid models selected")

    # Check all questions for safety
    input_filter = InputFilter()
    for q in questions:
        is_safe, reason = input_filter.check(q)
        if not is_safe:
            raise HTTPException(400, f"Unsafe question detected: {reason}")

    batch_id = str(uuid.uuid4())[:8]
    batch = BatchStatus(batch_id=batch_id, total=len(questions), completed=0, status="pending", results=[])
    _batches[batch_id] = batch

    # Start background processing
    asyncio.create_task(_process_batch(batch_id, questions, ids, request.app))

    return {"batchId": batch_id, "total": len(questions), "models": ids}


@router.get("/api/batch/{batch_id}/status")
async def get_batch_status(batch_id: str):
    batch = _batches.get(batch_id)
    if not batch:
        raise HTTPException(404, "Batch not found")
    return batch.model_dump()


@router.get("/api/batch/{batch_id}/export")
async def export_batch(batch_id: str, format: str = "csv"):
    batch = _batches.get(batch_id)
    if not batch:
        raise HTTPException(404, "Batch not found")
    if batch.status != "completed":
        raise HTTPException(400, "Batch not yet completed")

    if format == "json":
        from fastapi.responses import JSONResponse
        return JSONResponse(content={"batchId": batch_id, "results": batch.results})

    # CSV export
    output = io.StringIO()
    writer = csv.writer(output)
    headers = ["question", "model_id", "answer", "tokens"]
    writer.writerow(headers)
    for r in batch.results:
        answer = r.get("answer", "").replace("\n", "\\n")
        writer.writerow([r.get("question", ""), r.get("model_id", ""), answer, r.get("tokens", 0)])

    from fastapi.responses import Response
    return Response(
        content=output.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename=batch-{batch_id}.csv"},
    )


async def _process_batch(batch_id: str, questions: list[str], model_ids: list[str], app):
    """Process questions one by one, collecting results."""
    batch = _batches[batch_id]
    batch.status = "running"
    svc = app.state.session_svc
    system_prompt = app.state.system_prompt
    adapters = svc.scaler.adapters

    for i, question in enumerate(questions):
        try:
            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": InputFilter.wrap_user_input(question)},
            ]

            for model_id in model_ids:
                adapter = adapters.get(model_id)
                if not adapter:
                    batch.results.append({
                        "question": question, "model_id": model_id,
                        "answer": f"[Model {model_id} not available]", "tokens": 0,
                    })
                    continue

                full_text = []
                try:
                    async for chunk in adapter.stream_generate(messages):
                        full_text.append(chunk.chunk)
                except Exception as e:
                    logger.warning(f"Batch {batch_id} model {model_id} error: {e}")
                    batch.results.append({
                        "question": question, "model_id": model_id,
                        "answer": f"[Error: {str(e)[:100]}]", "tokens": 0,
                    })
                    continue

                answer = "".join(full_text)
                tokens = len(answer) // 4
                batch.results.append({
                    "question": question, "model_id": model_id,
                    "answer": answer, "tokens": tokens,
                })

        except Exception as e:
            logger.error(f"Batch {batch_id} question {i} failed: {e}")
            for model_id in model_ids:
                batch.results.append({
                    "question": question, "model_id": model_id,
                    "answer": f"[Failed: {str(e)[:100]}]", "tokens": 0,
                })

        batch.completed = i + 1

    batch.status = "completed"
