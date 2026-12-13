from services.embeddings import create_embeddings

texts = [
    "Machine Learning allows computers to learn from data.",
    "Python is a popular programming language.",
    "Artificial Intelligence makes machines intelligent."
]

embeddings = create_embeddings(texts)

print("Number of sentences:", len(texts))
print("Embeddings shape:", embeddings.shape)

print("\nFirst embedding:")
print(embeddings[0][:10])

print("\nVector length:", len(embeddings[0]))
