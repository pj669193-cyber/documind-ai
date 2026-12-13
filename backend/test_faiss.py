from services.embeddings import create_embeddings
from services.vector_store import VectorStore

chunks = [
    "Python is a popular programming language.",
    "Machine Learning allows computers to learn from data.",
    "Artificial Intelligence is used in robotics and automation.",
    "Football is played between two teams of eleven players."
]

embeddings = create_embeddings(chunks)

store = VectorStore(dimension=384)
store.add_documents(chunks, embeddings)

question = "How do computers learn from information?"

query_embedding = create_embeddings([question])

results = store.search(query_embedding, top_k=3)

print("\nSearch Results:")

for result in results:
    print("\nScore:", round(result["score"], 3))
    print("Text:", result["text"])
