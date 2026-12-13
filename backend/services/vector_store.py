
import os
import json
import uuid
import faiss
import numpy as np


class VectorStore:

    def __init__(self, dimension=384, storage_dir="storage"):

        self.dimension = dimension
        self.storage_dir = storage_dir

        os.makedirs(self.storage_dir, exist_ok=True)

        # Existing storage filenames
        self.index_path = os.path.join(
            self.storage_dir, "vector_store.faiss"
        )

        self.metadata_path = os.path.join(
            self.storage_dir, "documents.json"
        )

        self.index = faiss.IndexFlatIP(self.dimension)
        self.documents = []

        self.load()

    # ADD DOCUMENTS

    def add_documents(
        self,
        chunks,
        embeddings,
        document_id=None,
        filename="unknown"
    ):

        if not chunks:
            return None

        if len(chunks) != len(embeddings):
            raise ValueError("Chunks and embeddings count mismatch.")

        if document_id is None:
            document_id = f"doc_{uuid.uuid4().hex[:12]}"

        vectors = np.asarray(embeddings, dtype="float32")

        if vectors.ndim != 2 or vectors.shape[1] != self.dimension:
            raise ValueError("Invalid embedding dimensions.")

        self.index.add(vectors)

        for i, chunk in enumerate(chunks):

            self.documents.append({
                "chunk_id": f"{document_id}_chunk_{i}",
                "document_id": document_id,
                "filename": filename,
                "text": chunk
            })

        self.save()

        return document_id

    # SEARCH DOCUMENTS

    def search(self, query_embedding, top_k=3, document_id=None):

        if self.index.ntotal == 0:
            return []

        query_vector = np.asarray(
            query_embedding,
            dtype="float32"
        ).reshape(1, -1)

        if query_vector.shape[1] != self.dimension:
            raise ValueError("Invalid query embedding dimension.")

        if top_k < 1:
            raise ValueError("top_k must be at least 1.")

        if document_id is not None:

            selected_indices = [
                i for i, item in enumerate(self.documents)
                if item["document_id"] == document_id
            ]

            if not selected_indices:
                return []

            search_index = faiss.IndexFlatIP(self.dimension)

            for i in selected_indices:

                vector = self.index.reconstruct(i)

                search_index.add(
                    np.asarray([vector], dtype="float32")
                )

            scores, indices = search_index.search(
                query_vector,
                min(top_k, len(selected_indices))
            )

            original_indices = [
                selected_indices[i] if i != -1 else -1
                for i in indices[0]
            ]

        else:

            scores, indices = self.index.search(
                query_vector,
                min(top_k, self.index.ntotal)
            )

            original_indices = indices[0]

        results = []

        for score, index in zip(scores[0], original_indices):

            if index != -1:

                item = self.documents[index]

                results.append({
                    "text": item["text"],
                    "score": float(score),
                    "document_id": item["document_id"],
                    "filename": item["filename"],
                    "chunk_id": item["chunk_id"]
                })

        return results

    # LIST DOCUMENTS

    def list_documents(self):

        grouped = {}

        for item in self.documents:

            doc_id = item["document_id"]

            if doc_id not in grouped:

                grouped[doc_id] = {
                    "document_id": doc_id,
                    "filename": item["filename"],
                    "chunks": 0
                }

            grouped[doc_id]["chunks"] += 1

        return {
            "total_documents": len(grouped),
            "total_chunks": len(self.documents),
            "documents": list(grouped.values())
        }

    # DELETE DOCUMENT

    def delete_document(self, document_id):

        remaining_indices = [
            i for i, item in enumerate(self.documents)
            if item["document_id"] != document_id
        ]

        if len(remaining_indices) == len(self.documents):
            return False

        new_index = faiss.IndexFlatIP(self.dimension)
        new_documents = []

        for i in remaining_indices:

            vector = self.index.reconstruct(i)

            new_index.add(
                np.asarray([vector], dtype="float32")
            )

            new_documents.append(self.documents[i])

        self.index = new_index
        self.documents = new_documents

        self.save()

        return True

    # SAVE DATA

    def save(self):

        faiss.write_index(
            self.index,
            self.index_path
        )

        with open(
            self.metadata_path,
            "w",
            encoding="utf-8"
        ) as file:

            json.dump(
                self.documents,
                file,
                indent=4,
                ensure_ascii=False
            )

    # LOAD DATA

    def load(self):

        if os.path.exists(self.index_path):

            self.index = faiss.read_index(
                self.index_path
            )

        if os.path.exists(self.metadata_path):

            with open(
                self.metadata_path,
                "r",
                encoding="utf-8"
            ) as file:

                self.documents = json.load(file)

        # Migrate legacy string-based metadata
        migrated = False

        for i, item in enumerate(self.documents):

            if isinstance(item, str):

                self.documents[i] = {
                    "chunk_id": f"legacy_{i}",
                    "document_id": "legacy_import",
                    "filename": "legacy_import.txt",
                    "text": item
                }

                migrated = True

        if migrated:
            self.save()

        # Verify storage consistency
        if self.index.ntotal != len(self.documents):

            raise ValueError(
                f"Storage mismatch: FAISS has {self.index.ntotal} "
                f"vectors but JSON has {len(self.documents)} records."
            )
