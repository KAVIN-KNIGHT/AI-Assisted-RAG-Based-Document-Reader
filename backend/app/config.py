import os
from pathlib import Path
from dotenv import load_dotenv

# Base directory of backend
BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from .env
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip().rstrip("/") or "http://localhost:11434"
EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "").strip() or "sentence-transformers/all-MiniLM-L6-v2"
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "").strip() or "llama3"


def positive_int(name: str, default: int) -> int:
    try:
        value = int(os.getenv(name, str(default)).strip())
        return value if value > 0 else default
    except ValueError:
        return default


configured_db_dir = os.getenv("CHROMA_DB_DIR", "").strip()
db_path = Path(configured_db_dir).expanduser() if configured_db_dir else BASE_DIR / "chroma_db"
if not db_path.is_absolute():
    db_path = BASE_DIR.parent / db_path
CHROMA_DB_DIR = str(db_path.resolve())
OLLAMA_TIMEOUT_SECONDS = positive_int("OLLAMA_TIMEOUT_SECONDS", 300)
OLLAMA_MAX_TOKENS = positive_int("OLLAMA_MAX_TOKENS", 512)
MAX_UPLOAD_SIZE_MB = positive_int("MAX_UPLOAD_SIZE_MB", 25)
CHUNK_SIZE = 800
CHUNK_OVERLAP = 150
