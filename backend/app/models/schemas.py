import ipaddress
import re
from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Dict, Any

def validate_collection_name(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{1,510}[A-Za-z0-9]", value) or ".." in value:
        raise ValueError("Collection name must be 3-512 characters, start and end with a letter or number, and contain only letters, numbers, dots, underscores, or hyphens.")
    try:
        ipaddress.ip_address(value)
    except ValueError:
        return value
    raise ValueError("Collection name cannot be an IP address.")


class ChatRequest(BaseModel):
    question: str = Field(..., description="User's query string", min_length=1)
    collection_name: str = Field("documents", description="Chroma collection name")
    top_k: int = Field(5, ge=1, le=20, description="Number of top context chunks to retrieve")

    @field_validator("collection_name")
    @classmethod
    def valid_collection(cls, value: str) -> str:
        return validate_collection_name(value)

class SourceItem(BaseModel):
    id: str
    source: str
    score: float
    snippet: str
    chunk_index: int
    metadata: Dict[str, Any] = {}

class ChatResponse(BaseModel):
    answer: str
    sources: List[SourceItem]
    search_latency_ms: float
    answer_latency_ms: float
    total_latency_ms: float

class DocumentInfo(BaseModel):
    name: str
    chunk_count: int
    file_hash: str
    created_at: str
    size_bytes: int

class UploadResponse(BaseModel):
    documents: List[DocumentInfo]
    indexed_chunks: int
    total_chunks: int
    total_documents: int
    skipped: List[str] = []
    errors: List[str] = []
    message: str

class DeleteDocumentsResponse(BaseModel):
    message: str
    deleted_count: int

class HealthResponse(BaseModel):
    status: str
    embedding_model_loaded: bool
    ollama_available: bool
    vector_db_connected: bool
    total_documents: int
    total_chunks: int

class StatsResponse(BaseModel):
    total_documents: int
    total_chunks: int
    db_size_mb: float
    embedding_model: str
    llm_model: str
    chroma_dir: str
