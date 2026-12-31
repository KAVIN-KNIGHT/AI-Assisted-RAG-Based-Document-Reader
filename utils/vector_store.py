from __future__ import annotations

import json
import os
import uuid
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any

import faiss
import numpy as np


@dataclass(slots=True)
class ChunkRecord:
    source: str
    text: str
    file_hash: str
    chunk_index: int


@dataclass(slots=True)
class SearchResult:
    source: str
    snippet: str
    score: float
    text: str


class LocalFAISSStore:
    def __init__(self, storage_dir: Path, dimension: int = 384) -> None:
        self.storage_dir = storage_dir
        self.index_path = self.storage_dir / "index.faiss"
        self.metadata_path = self.storage_dir / "metadata.json"
        self.manifest_path = self.storage_dir / "current.json"
        self.dimension = dimension
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        if self.manifest_path.exists():
            manifest = json.loads(self.manifest_path.read_text(encoding="utf-8"))
            self.index_path = self.storage_dir / manifest["index"]
            self.metadata_path = self.storage_dir / manifest["metadata"]
            if not self.index_path.exists() or not self.metadata_path.exists():
                raise ValueError("Vector store generation is incomplete; restore a matching backup.")
        self.index = self._load_index()
        self.records = self._load_records()
        if self.index.ntotal != len(self.records):
            raise ValueError("Vector index and document metadata are out of sync; restore a matching backup.")

    def _empty_index(self) -> faiss.Index:
        return faiss.IndexFlatIP(self.dimension)

    def _load_index(self) -> faiss.Index:
        if self.index_path.exists():
            return faiss.read_index(str(self.index_path))
        return self._empty_index()

    def _load_records(self) -> list[dict[str, Any]]:
        if self.metadata_path.exists():
            with self.metadata_path.open("r", encoding="utf-8") as handle:
                return json.load(handle)
        return []

    def _save(self, index: faiss.Index, records: list[dict[str, Any]]) -> None:
        generation = uuid.uuid4().hex
        index_name = f"index-{generation}.faiss"
        metadata_name = f"metadata-{generation}.json"
        index_path = self.storage_dir / index_name
        metadata_path = self.storage_dir / metadata_name
        manifest_tmp = self.storage_dir / f"current-{generation}.tmp"
        faiss.write_index(index, str(index_path))
        with index_path.open("r+b") as handle:
            os.fsync(handle.fileno())
        with metadata_path.open("w", encoding="utf-8") as handle:
            json.dump(records, handle, ensure_ascii=False, indent=2)
            handle.flush()
            os.fsync(handle.fileno())
        with manifest_tmp.open("w", encoding="utf-8") as handle:
            json.dump({"index": index_name, "metadata": metadata_name}, handle)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(manifest_tmp, self.manifest_path)
        self.index_path = index_path
        self.metadata_path = metadata_path

    def contains_file_hash(self, file_hash: str) -> bool:
        return any(record["file_hash"] == file_hash for record in self.records)

    def add(self, embeddings: np.ndarray, chunk_records: list[ChunkRecord]) -> None:
        if embeddings.size == 0:
            return

        if embeddings.shape[1] != self.dimension:
            raise ValueError(f"Expected embeddings with dimension {self.dimension}, got {embeddings.shape[1]}.")

        updated_index = faiss.clone_index(self.index)
        updated_index.add(np.asarray(embeddings, dtype="float32"))
        updated_records = self.records + [asdict(record) for record in chunk_records]
        self._save(updated_index, updated_records)
        self.index = updated_index
        self.records = updated_records

    def list_documents(self) -> list[dict[str, Any]]:
        grouped: dict[str, dict[str, Any]] = {}
        for record in self.records:
            file_hash = record["file_hash"]
            if file_hash not in grouped:
                grouped[file_hash] = {"name": record["source"], "chunks": 0, "file_hash": file_hash}
            grouped[file_hash]["chunks"] += 1
        return list(grouped.values())

    def search(self, query_embedding: np.ndarray, top_k: int = 5) -> list[SearchResult]:
        if self.index.ntotal == 0:
            return []

        scores, indices = self.index.search(np.asarray(query_embedding, dtype="float32"), top_k)
        results: list[SearchResult] = []
        for score, index in zip(scores[0], indices[0], strict=False):
            if index < 0 or index >= len(self.records):
                continue
            record = self.records[index]
            snippet = record["text"][:300]
            results.append(
                SearchResult(
                    source=record["source"],
                    snippet=snippet,
                    score=float(score),
                    text=record["text"],
                )
            )
        return results

    def stats(self) -> dict[str, int]:
        return {
            "chunks": len(self.records),
            "documents": len({record["file_hash"] for record in self.records}),
        }
