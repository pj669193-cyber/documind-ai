from services.chunker import chunk_text

text = " ".join([f"word{i}" for i in range(1, 1201)])

chunks = chunk_text(text, chunk_size=500, overlap=100)

print("Total chunks:", len(chunks))

for i, chunk in enumerate(chunks, start=1):
    words = chunk.split()

    print(f"\nChunk {i}")
    print("Word count:", len(words))
    print("First word:", words[0])
    print("Last word:", words[-1])
