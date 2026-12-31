from fastapi import APIRouter, HTTPException, Query
from starlette.concurrency import run_in_threadpool
import logging
from app.models.schemas import HealthResponse, StatsResponse, validate_collection_name
from app.services.embedding_service import embedding_service
from app.services.chroma_service import chroma_service
from app.config import EMBEDDING_MODEL_NAME, OLLAMA_MODEL
from app.services.llm_service import ollama_model_available

router = APIRouter(tags=["Health & Stats"])
logger = logging.getLogger(__name__)

@router.get("/health", response_model=HealthResponse)
async def health_check():
    try:
        stats = await run_in_threadpool(chroma_service.get_stats)
        vector_db_connected = True
    except Exception:
        logger.exception("Vector database health check failed")
        stats = {"total_documents": 0, "total_chunks": 0}
        vector_db_connected = False
    ollama_available = await run_in_threadpool(ollama_model_available)
    embedding_loaded = embedding_service.model is not None

    return HealthResponse(
        status="healthy" if all((vector_db_connected, ollama_available, embedding_loaded)) else "unhealthy",
        embedding_model_loaded=embedding_loaded,
        ollama_available=ollama_available,
        vector_db_connected=vector_db_connected,
        total_documents=stats["total_documents"],
        total_chunks=stats["total_chunks"]
    )

@router.get("/stats", response_model=StatsResponse)
async def get_stats(collection: str = Query("documents")):
    try:
        collection = validate_collection_name(collection)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    stats = await run_in_threadpool(chroma_service.get_stats, collection)
    return StatsResponse(
        total_documents=stats["total_documents"],
        total_chunks=stats["total_chunks"],
        db_size_mb=stats["db_size_mb"],
        embedding_model=EMBEDDING_MODEL_NAME,
        llm_model=OLLAMA_MODEL,
        chroma_dir=stats["chroma_dir"]
    )
