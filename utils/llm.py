from __future__ import annotations

import json
import os
from http.client import HTTPException as HTTPClientException
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


DEFAULT_OLLAMA_MODEL = "llama3"
DEFAULT_OLLAMA_URL = "http://localhost:11434"


@dataclass(slots=True)
class LlmResponse:
    answer: str


def _build_prompt(question: str, context_chunks: list[str]) -> str:
    context = "\n\n".join(context_chunks)
    return (
        "You are a helpful document assistant. Answer the question using only the context below. "
        "If the answer is not present, say that you could not find it in the provided documents.\n\n"
        f"Context:\n{context}\n\nQuestion: {question}\n\nAnswer:"
    )


def generate_answer(question: str, context_chunks: list[str]) -> LlmResponse:
    model = os.getenv("OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL).strip() or DEFAULT_OLLAMA_MODEL
    base_url = os.getenv("OLLAMA_BASE_URL", DEFAULT_OLLAMA_URL).strip().rstrip("/") or DEFAULT_OLLAMA_URL
    try:
        timeout = max(1, int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "300")))
        max_tokens = max(1, int(os.getenv("OLLAMA_MAX_TOKENS", "512")))
    except ValueError:
        timeout, max_tokens = 300, 512
    payload = json.dumps({
        "model": model,
        "prompt": _build_prompt(question, context_chunks),
        "stream": False,
        "options": {"temperature": 0.2, "num_predict": max_tokens},
    }).encode("utf-8")
    request = Request(
        f"{base_url}/api/generate",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            answer = json.load(response).get("response", "").strip()
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise ValueError(f"Ollama request failed for model '{model}': {detail}") from exc
    except TimeoutError as exc:
        raise ValueError(f"Ollama did not finish within {timeout} seconds.") from exc
    except (URLError, OSError) as exc:
        if isinstance(getattr(exc, "reason", None), TimeoutError):
            raise ValueError(f"Ollama did not finish within {timeout} seconds.") from exc
        raise ValueError(f"Cannot connect to Ollama at {base_url}. Start Ollama with 'ollama serve'.") from exc
    except (ValueError, HTTPClientException) as exc:
        raise ValueError("Ollama returned an invalid response.") from exc
    return LlmResponse(answer=answer or "No answer was returned by Ollama.")
