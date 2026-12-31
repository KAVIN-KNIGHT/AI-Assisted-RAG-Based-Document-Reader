import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from docx import Document
from fastapi.testclient import TestClient
from pydantic import ValidationError
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.models.schemas import ChatRequest, validate_collection_name
from app.services.chroma_service import chroma_service
from app.services.doc_parser import clean_text, extract_text_from_docx
from app.main import app
from utils.vector_store import ChunkRecord, LocalFAISSStore


class RegressionTests(unittest.TestCase):
    def test_same_filename_with_different_hashes_remains_two_documents(self):
        collection = MagicMock()
        collection.get.return_value = {"metadatas": [
            {"source": "report.pdf", "file_hash": "a", "size_bytes": 10},
            {"source": "report.pdf", "file_hash": "a", "size_bytes": 10},
            {"source": "report.pdf", "file_hash": "b", "size_bytes": 20},
        ]}
        with patch.object(chroma_service, "get_collection", return_value=collection):
            documents = chroma_service.list_documents()
        self.assertEqual({doc["file_hash"]: doc["chunk_count"] for doc in documents}, {"a": 2, "b": 1})

    def test_paragraph_breaks_are_preserved(self):
        self.assertEqual(clean_text("First  line.\n\nSecond line."), "First line.\n\nSecond line.")

    def test_docx_includes_table_and_header_footer(self):
        document = Document()
        document.sections[0].header.paragraphs[0].text = "Header text"
        document.add_paragraph("Body text")
        document.add_table(rows=1, cols=2).rows[0].cells[0].text = "Table value"
        document.sections[0].footer.paragraphs[0].text = "Footer text"
        buffer = io.BytesIO()
        document.save(buffer)
        text = extract_text_from_docx(buffer.getvalue())
        for value in ("Header text", "Body text", "Table value", "Footer text"):
            self.assertIn(value, text)

    def test_chat_request_rejects_invalid_retrieval_and_collection(self):
        for top_k in (0, -1, 21):
            with self.assertRaises(ValidationError):
                ChatRequest(question="test", top_k=top_k)
        for name in ("a", "bad name", "1.2.3.4", "bad..name"):
            with self.assertRaises(ValueError):
                validate_collection_name(name)

    def test_http_validation_and_duplicate_upload_in_one_batch(self):
        client = TestClient(app)
        self.assertEqual(client.post("/chat", json={"question": "x", "top_k": -2}).status_code, 422)
        self.assertEqual(client.get("/documents", params={"collection": "bad name"}).status_code, 422)

        document = Document()
        document.add_paragraph("A test document with enough text to index.")
        buffer = io.BytesIO()
        document.save(buffer)
        content = buffer.getvalue()
        with patch.object(chroma_service, "reserve_file_hash", return_value=True), \
             patch.object(chroma_service, "release_file_hash"), \
             patch.object(chroma_service, "add_chunks"), \
             patch.object(chroma_service, "get_stats", return_value={"total_chunks": 1, "total_documents": 1}), \
             patch("app.routers.upload.embedding_service.embed_texts", return_value=[[0.0] * 384]):
            response = client.post("/upload", files=[
                ("files", ("report.docx", content, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")),
                ("files", ("report.docx", content, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")),
            ])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["documents"]), 1)
        self.assertEqual(len(response.json()["skipped"]), 1)

    def test_faiss_store_uses_complete_generation_and_detects_mismatch(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            store = LocalFAISSStore(root)
            store.add(np.ones((1, 384), dtype="float32"), [
                ChunkRecord(source="a.pdf", text="one", file_hash="a", chunk_index=0)
            ])
            self.assertEqual(LocalFAISSStore(root).stats()["chunks"], 1)
            manifest = json.loads((root / "current.json").read_text(encoding="utf-8"))
            (root / manifest["metadata"]).write_text("[]", encoding="utf-8")
            with self.assertRaises(ValueError):
                LocalFAISSStore(root)

    def test_similarity_score_is_clamped_to_one(self):
        collection = MagicMock()
        collection.count.return_value = 1
        collection.query.return_value = {
            "ids": [["chunk"]], "documents": [["Some text"]],
            "metadatas": [[{"source": "a.pdf", "chunk_index": 0}]],
            "distances": [[-0.01]], "embeddings": None,
        }
        with patch.object(chroma_service, "get_collection", return_value=collection):
            results = chroma_service.search_similar_chunks([0.0] * 384, use_mmr=False)
        self.assertEqual(results[0].score, 1.0)

    def test_chroma_writes_are_split_at_max_batch_size(self):
        collection = MagicMock()
        client = MagicMock()
        client.get_max_batch_size.return_value = 2
        with patch.object(chroma_service, "_client", client), \
             patch.object(chroma_service, "get_collection", return_value=collection):
            chroma_service.add_chunks(
                ["a", "b", "c", "d", "e"], [[0.0]] * 5,
                [{"source": "a.pdf"}] * 5, [str(index) for index in range(5)]
            )
        self.assertEqual(collection.add.call_count, 3)

    def test_health_reports_database_failure(self):
        client = TestClient(app)
        with patch.object(chroma_service, "get_stats", side_effect=RuntimeError("db unavailable")), \
             patch("app.routers.health.ollama_model_available", return_value=True):
            response = client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "unhealthy")
        self.assertFalse(response.json()["vector_db_connected"])


if __name__ == "__main__":
    unittest.main()
