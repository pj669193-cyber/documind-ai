
def chunk_text(text: str, chunk_size: int = 500, overlap: int = 100):
    """
    Split text into smaller overlapping chunks.
    chunk_size and overlap are measured in words.
    """

    if not text or not text.strip():
        return []

    if overlap >= chunk_size:
        raise ValueError("Overlap must be smaller than chunk size.")

    words = text.split()
    chunks = []

    start = 0

    while start < len(words):
        end = start + chunk_size
        chunk = " ".join(words[start:end])

        if chunk.strip():
            chunks.append(chunk)

        start += chunk_size - overlap

    return chunks
