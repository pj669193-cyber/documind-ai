import os
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

api_key = os.getenv("OPENAI_API_KEY")
model = os.getenv("OPENAI_MODEL")

if not api_key:
    raise ValueError("OPENAI_API_KEY is missing from your environment.")

if not model:
    raise ValueError("OPENAI_MODEL is missing from your environment.")

client = OpenAI(api_key=api_key)

response = client.responses.create(
    model=model,
    input="Introduce yourself as the AI assistant of DocuMind AI in two sentences."
)

print("\nDocuMind AI Response:")
print(response.output_text)
