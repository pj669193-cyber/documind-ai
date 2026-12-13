
import os
import json
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError

from dotenv import load_dotenv
from openai import OpenAI


# Load environment variables
load_dotenv()


# AI provider configuration
AI_PROVIDER = os.getenv("AI_PROVIDER", "ollama").lower()

OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3:1.7b")
OLLAMA_BASE_URL = os.getenv(
    "OLLAMA_BASE_URL",
    "http://localhost:11434"
)

OPENAI_MODEL = os.getenv("OPENAI_MODEL", "")


def generate_answer(question: str, context: str) -> str:
    """
    Generate an answer using the selected AI provider.
    Supports Ollama and OpenAI.
    """

    prompt = f"""
You are DocuMind AI, an intelligent document assistant.

Answer the user's question using ONLY the provided document context.

If the answer is not available in the context,
clearly say that the document does not contain the answer.

DOCUMENT CONTEXT:
{context}

USER QUESTION:
{question}

ANSWER:
"""

    # Provider 1: Ollama
    if AI_PROVIDER == "ollama":

        payload = {
            "model": OLLAMA_MODEL,
            "prompt": prompt,
            "stream": False
        }

        request = Request(
            f"{OLLAMA_BASE_URL}/api/generate",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )

        try:
            with urlopen(request, timeout=120) as response:
                result = json.loads(response.read().decode("utf-8"))

            return result["response"].strip()

        except (URLError, HTTPError, TimeoutError, KeyError) as error:
            raise RuntimeError(
                f"Ollama generation failed: {error}"
            ) from error

    # Provider 2: OpenAI
    elif AI_PROVIDER == "openai":

        api_key = os.getenv("OPENAI_API_KEY")

        if not api_key:
            raise ValueError("OPENAI_API_KEY is missing.")

        if not OPENAI_MODEL:
            raise ValueError("OPENAI_MODEL is missing.")

        client = OpenAI(api_key=api_key)

        response = client.responses.create(
            model=OPENAI_MODEL,
            input=prompt
        )

        return response.output_text.strip()

    else:
        raise ValueError(
            "Invalid AI_PROVIDER. Choose 'ollama' or 'openai'."
        )
