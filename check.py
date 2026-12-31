import json
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from dotenv import load_dotenv

load_dotenv()

base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
model = os.getenv("OLLAMA_MODEL", "").strip() or "llama3"
try:
    max_tokens = max(1, int(os.getenv("OLLAMA_MAX_TOKENS", "512")))
except ValueError:
    max_tokens = 512
payload = json.dumps({"model": model, "prompt": "Hello!", "stream": False, "options": {"num_predict": max_tokens}}).encode("utf-8")
request = Request(f"{base_url}/api/generate", data=payload, headers={"Content-Type": "application/json"})
try:
    timeout = max(1, int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "300")))
except ValueError:
    timeout = 300
try:
    with urlopen(request, timeout=timeout) as response:
        print(json.load(response).get("response", ""))
except HTTPError as exc:
    print(f"Ollama returned HTTP {exc.code}: {exc.read().decode('utf-8', errors='replace')}")
    raise SystemExit(1)
except TimeoutError:
    print(f"Ollama did not finish within {timeout} seconds.")
    raise SystemExit(1)
except (URLError, OSError) as exc:
    print(f"Cannot connect to Ollama at {base_url}: {exc}")
    raise SystemExit(1)
except ValueError:
    print("Ollama returned an invalid response.")
    raise SystemExit(1)
