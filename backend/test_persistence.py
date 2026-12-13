
from services.vector_store import VectorStore
from services.embeddings import create_embeddings


# Load existing stored data
store = VectorStore()

print("\nExisting chunks:", store.index.ntotal)

# Verify metadata migration
print("\nStored document format:")
for item in store.documents:
    print(item)

# Test semantic search
query_embedding = create_embeddings(["What is Python?"])

results = store.search(query_embedding, top_k=1)

print("\nSearch results:")
for result in results:
    print(result)

# Test persistence by loading a second instance
new_store = VectorStore()

print("\nChunks after reload:", new_store.index.ntotal)

# Verify that data survived reload
assert new_store.index.ntotal == store.index.ntotal
assert new_store.documents == store.documents
assert len(results) == 1
assert isinstance(new_store.documents[0], dict)
assert "text" in new_store.documents[0]

print("\nSUCCESS: Persistence and metadata verification passed!")
