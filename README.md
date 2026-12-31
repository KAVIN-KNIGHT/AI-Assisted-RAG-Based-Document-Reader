# AI-Assisted RAG Document Reader (React + FastAPI + ChromaDB + Ollama)

A RAG (Retrieval-Augmented Generation) document reader with a **React 19 + TypeScript** frontend and a **Python FastAPI** backend powered by **ChromaDB**, **SentenceTransformers**, **LangChain**, and a local **Ollama Llama** model.

---

## 🌟 Features

- **Focused document workspace**: Responsive layout with light and dark themes.
- **Multi-Format Document Ingestion**: Upload PDF (`.pdf`) and Microsoft Word (`.docx`) files with drag-and-drop support and batch processing progress.
- **Persistent Vector Store (ChromaDB)**: Replaces legacy FAISS with persistent local storage in `backend/chroma_db/` supporting HNSW similarity search and metadata tracking.
- **Optimized Text Chunking**: Powered by LangChain's `RecursiveCharacterTextSplitter` (`chunk_size=800`, `chunk_overlap=150`) to preserve paragraph boundaries.
- **Advanced Retrieval**:
  - Cosine similarity + **Maximum Marginal Relevance (MMR)** search for diverse context retrieval.
  - Chunk deduplication and relevance score thresholding.
  - Context reranking prior to LLM answer generation.
- **Local Ollama Integration**: RAG answer generation with source attribution and connection error handling.
- **Rich Chat Features**:
  - Markdown rendering with code syntax highlighting and table formatting.
  - Source chunk inspector modal displaying similarity scores (%) and text previews.
  - Copy response to clipboard.
  - Export chat history to **Markdown (.md)** or **PDF (.pdf)**.
  - Quick suggested question prompt pills.
- **Live System Metrics**: Monitor vector store size (MB), total chunk counts, document listings, search latency, and LLM timing metrics.

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph Frontend["React 19 + TypeScript Frontend"]
        UI[Chat Interface & Sidebar]
        Dropzone[Drag & Drop File Upload]
        Exporter[Export .MD / .PDF]
    end

    subgraph Backend["FastAPI Python Backend"]
        API[FastAPI Routers]
        Parser[PDF & DOCX Parsers]
        Chunker[Recursive Text Splitter]
        Embedder[SentenceTransformers Singleton]
        Chroma[(ChromaDB Persistent Store)]
        LLM[Local Ollama Llama Engine]
    end

    Dropzone -->|POST /upload| API
    API --> Parser --> Chunker --> Embedder --> Chroma
    UI -->|POST /chat| API
    API -->|MMR Search| Chroma
    Chroma -->|Top-K Chunks| LLM
    LLM -->|RAG Response + Sources| UI
```

---

## 📁 Directory Structure

```text
Ai-doc-reader/
├── backend/                  # FastAPI Application
│   ├── app/
│   │   ├── main.py           # FastAPI entrypoint & startup lifespan
│   │   ├── config.py         # App configuration & .env loader
│   │   ├── routers/
│   │   │   ├── health.py     # GET /health & GET /stats
│   │   │   ├── documents.py  # GET /documents & DELETE /documents
│   │   │   ├── upload.py     # POST /upload
│   │   │   └── chat.py       # POST /chat
│   │   ├── services/
│   │   │   ├── embedding_service.py # Singleton sentence-transformers loader
│   │   │   ├── chroma_service.py    # ChromaDB persistent vector manager
│   │   │   ├── doc_parser.py        # PDF & DOCX text extractors
│   │   │   ├── chunker.py           # Recursive text chunker
│   │   │   └── llm_service.py       # Ollama RAG engine
│   │   └── models/
│   │       └── schemas.py    # Pydantic data schemas
│   ├── chroma_db/            # Persistent ChromaDB storage
│   ├── requirements.txt      # Python dependencies
│   └── .env                  # Optional local configuration
│
└── frontend/                 # React 19 + Vite Application
    ├── src/
    │   ├── components/
    │   │   ├── layout/       # Sidebar & Top Bar
    │   │   ├── chat/         # MessageItem, ChatInput, SourcesModal
    │   │   ├── upload/       # FileDropzone
    │   │   └── stats/        # DocumentStatsModal
    │   ├── services/         # Axios API client
    │   ├── contexts/         # ThemeContext (Dark/Light mode)
    │   ├── types/            # TypeScript interfaces
    │   └── utils/            # Export utilities (.md & .pdf)
    ├── package.json
    ├── vite.config.ts
    └── vite.config.ts
```

---

## Getting started on Windows (PowerShell)

### Prerequisites

- **Python**: 3.10+
- **Node.js**: 18+ and `npm`
- **Ollama**: Installed locally

---

### 1. Check Ollama

Open PowerShell and check whether Ollama is running and which models are installed:

```powershell
ollama list
```

Ollama normally runs in the background on Windows. If `ollama list` cannot connect, start Ollama in a separate PowerShell window and leave that window open:

```powershell
ollama serve
```

If `ollama serve` reports that port `11434` is already in use, Ollama is already running. Skip that command and run `ollama list` again. The default model is `llama3`; if it is not listed, download it:

```powershell
ollama pull llama3
```

### 2. Start the backend

Open another PowerShell window. From the project folder, install the Python packages and start FastAPI:

```powershell
cd D:\projects\Ai-doc-reader\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

The isolated environment avoids conflicts with packages in a global or Conda user site. If your embedding model is already cached and network access is restricted, set `$env:HF_HUB_OFFLINE='1'` before starting Uvicorn. Leave the backend window open. The API is at `http://localhost:8000`, with interactive docs at `http://localhost:8000/docs`.

The app defaults to `http://localhost:11434` and `llama3`. No API key or `.env` file is required. To use another local model or Ollama address, create `backend/.env` or edit the project root `.env`:

```env
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3
OLLAMA_TIMEOUT_SECONDS=300
OLLAMA_MAX_TOKENS=512
```

### 3. Start the frontend

Open a third PowerShell window:

```powershell
cd D:\projects\Ai-doc-reader\frontend
npm install
npm run dev
```

Open the **Local** URL printed by Vite, usually `http://localhost:5173`. Add a PDF or DOCX file, then ask a question about it. Keep the backend and frontend windows open while using the app.

If an answer times out, check `ollama ps`. A model shown as `100% CPU` can respond slowly, especially to long questions or large document context. The backend defaults to a 300-second Ollama timeout and limits answers to 512 tokens. These values can be changed in `.env` with `OLLAMA_TIMEOUT_SECONDS` and `OLLAMA_MAX_TOKENS`.

The alternative Streamlit app can be started from the project root with `streamlit run app.py` after installing the root `requirements.txt`. It uses the same Ollama defaults and reads settings from the root `.env`.

---

## 🔌 API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/health` | `GET` | Server health check and model loading status |
| `/stats` | `GET` | System metrics, document counts, and DB size (MB) |
| `/upload` | `POST` | Ingest multiple PDF/DOCX files into ChromaDB |
| `/chat` | `POST` | Ask context-aware questions and retrieve RAG answer + sources |
| `/documents` | `GET` | List all indexed document names and metadata |
| `/documents` | `DELETE` | Purge all indexed documents from ChromaDB |

---

## ⚙️ Key Configuration Options

- `OLLAMA_BASE_URL`: Local Ollama server (default: `http://localhost:11434`).
- `OLLAMA_MODEL`: Downloaded local model (default: `llama3`). No API key is needed.
- `OLLAMA_TIMEOUT_SECONDS`: Maximum wait for an Ollama answer (default: `300`).
- `OLLAMA_MAX_TOKENS`: Maximum answer length (default: `512`).
- `EMBEDDING_MODEL_NAME`: HuggingFace embedding model (Default: `sentence-transformers/all-MiniLM-L6-v2`).
- `CHUNK_SIZE` & `CHUNK_OVERLAP`: Text chunking parameters (Default: 800 characters / 150 overlap).
