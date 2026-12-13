
from services.chunker import chunk_text
from services.embeddings import create_embeddings
from services.vector_store import VectorStore

# Sample document
document = """
Artificial Intelligence allows computers to perform tasks
that normally require human intelligence.

Machine Learning is a branch of Artificial Intelligence.
It allows computers to learn patterns from data.

Python is a popular programming language used in
Artificial Intelligence and Data Science.
"""

# 1. Split document into chunks
chunks = chunk_text(document, chunk_size=20, overlap=5)

print("\nDocument chunks:")
for i, chunk in enumerate(chunks):
    print(f"{i + 1}. {chunk}")

# 2. Generate embeddings
embeddings = create_embeddings(chunks)

# 3. Store embeddings in FAISS
store = VectorStore()
store.add_documents(chunks, embeddings)

# 4. Search the document
question = "What is Machine Learning?"

query_embedding = create_embeddings([question])

results = store.search(query_embedding, top_k=2)

print("\nSearch results:")
for result in results:
    print("\nScore:", round(result["score"], 3))
    print("Text:", result["text"])
