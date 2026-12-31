import io
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import OLLAMA_MAX_TOKENS
from app.models.schemas import SourceItem
from app.services.llm_service import LLMService, OllamaServiceError, ollama_model_available


SOURCE = SourceItem(
    id="test", source="notes.txt", score=0.9, snippet="The answer is 42.", chunk_index=0
)


class OllamaServiceTests(unittest.TestCase):
    def test_generates_answer_with_bounded_output(self):
        response = io.BytesIO(json.dumps({"response": "42"}).encode())
        with patch("app.services.llm_service.urlopen", return_value=response) as open_url:
            answer, elapsed = LLMService().generate_rag_answer("What is the answer?", [SOURCE])

        self.assertEqual(answer, "42")
        self.assertGreaterEqual(elapsed, 0)
        request = open_url.call_args.args[0]
        body = json.loads(request.data)
        self.assertEqual(body["options"]["num_predict"], OLLAMA_MAX_TOKENS)
        self.assertFalse(body["stream"])

    def test_timeout_reports_gateway_timeout(self):
        with patch("app.services.llm_service.urlopen", side_effect=TimeoutError("timed out")):
            with self.assertRaises(OllamaServiceError) as raised:
                LLMService().generate_rag_answer("What is the answer?", [SOURCE])

        self.assertEqual(raised.exception.status_code, 504)
        self.assertIn("did not finish", str(raised.exception))

    def test_health_requires_exact_model_or_latest_tag(self):
        response = io.BytesIO(json.dumps({"models": [{"name": "llama3:8b"}]}).encode())
        with patch("app.services.llm_service.OLLAMA_MODEL", "llama3"), \
             patch("app.services.llm_service.urlopen", return_value=response):
            self.assertFalse(ollama_model_available())


if __name__ == "__main__":
    unittest.main()
