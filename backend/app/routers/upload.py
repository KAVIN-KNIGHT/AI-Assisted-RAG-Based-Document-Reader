import hashlib
import logging
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from app.config import MAX_UPLOAD_SIZE_MB
from app.models.schemas import DocumentInfo, UploadResponse, validate_collection_name
from app.services.chroma_service import chroma_service
from app.services.chunker import chunker_service
from app.services.doc_parser import extract_document_text
from app.services.embedding_service import embedding_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Upload"])


@router.post("/upload", response_model=UploadResponse)
async def upload_documents(
    files: List[UploadFile] = File(...),
    collection_name: str = Form("documents"),
):
    try:
        collection_name = validate_collection_name(collection_name)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    documents_info: List[DocumentInfo] = []
    skipped: List[str] = []
    errors: List[str] = []
    seen_hashes: set[str] = set()
    new_chunks_count = 0
    max_bytes = MAX_UPLOAD_SIZE_MB * 1024 * 1024

    for file in files:
        filename = (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
        if not filename:
            errors.append("A file was skipped because it has no filename.")
            await file.close()
            continue
        if not filename.lower().endswith((".pdf", ".docx")):
            errors.append(f"'{filename}' skipped: Only PDF and DOCX files are allowed.")
            await file.close()
            continue

        reserved_hash: str | None = None
        try:
            content = await file.read(max_bytes + 1)
            size_bytes = len(content)
            if size_bytes > max_bytes:
                errors.append(f"'{filename}' skipped: File exceeds the {MAX_UPLOAD_SIZE_MB} MB limit.")
                continue

            file_hash = hashlib.sha256(content).hexdigest()
            if file_hash in seen_hashes or not await run_in_threadpool(
                chroma_service.reserve_file_hash, file_hash, collection_name
            ):
                skipped.append(f"'{filename}' was already indexed and skipped.")
                continue
            reserved_hash = file_hash

            cleaned_text = await run_in_threadpool(extract_document_text, filename, content)
            if not cleaned_text.strip():
                errors.append(f"'{filename}' skipped: No readable text was found.")
                continue
            chunks = await run_in_threadpool(chunker_service.split_text, cleaned_text)
            if not chunks:
                errors.append(f"'{filename}' skipped: Document could not be divided into sections.")
                continue

            embeddings = await run_in_threadpool(embedding_service.embed_texts, chunks)
            created_at = datetime.now(timezone.utc).isoformat()
            metadatas = [
                {"source": filename, "file_hash": file_hash, "chunk_index": index,
                 "total_chunks": len(chunks), "created_at": created_at, "size_bytes": size_bytes}
                for index in range(len(chunks))
            ]
            try:
                await run_in_threadpool(
                    chroma_service.add_chunks, chunks, embeddings, metadatas,
                    [f"{file_hash}_{index}" for index in range(len(chunks))], collection_name
                )
            except Exception:
                logger.exception("Failed to index %s", filename)
                try:
                    await run_in_threadpool(chroma_service.delete_file_hash, file_hash, collection_name)
                except Exception:
                    logger.exception("Failed to roll back partial index for %s", filename)
                errors.append(f"'{filename}' could not be indexed. Please retry.")
                continue

            documents_info.append(DocumentInfo(
                name=filename, chunk_count=len(chunks), file_hash=file_hash,
                created_at=created_at, size_bytes=size_bytes,
            ))
            new_chunks_count += len(chunks)
            seen_hashes.add(file_hash)
        except Exception:
            logger.exception("Error processing %s", filename)
            errors.append(f"'{filename}' could not be processed. Check the file and retry.")
        finally:
            if reserved_hash:
                await run_in_threadpool(chroma_service.release_file_hash, reserved_hash, collection_name)
            await file.close()

    try:
        stats = await run_in_threadpool(chroma_service.get_stats, collection_name)
    except Exception as exc:
        logger.exception("Failed to read document stats after upload")
        raise HTTPException(status_code=503, detail="Document index is unavailable.") from exc

    message = f"Indexed {len(documents_info)} document(s) and {new_chunks_count} section(s)."
    if skipped:
        message += f" {len(skipped)} duplicate(s) skipped."
    if errors:
        message += f" {len(errors)} error(s)."
    return UploadResponse(
        documents=documents_info, indexed_chunks=new_chunks_count,
        total_chunks=stats["total_chunks"], total_documents=stats["total_documents"],
        skipped=skipped, errors=errors, message=message,
    )
