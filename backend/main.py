
import os
import uuid
import logging

from io import BytesIO
from dotenv import load_dotenv

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pypdf import PdfReader
from docx import Document

from services.chunker import chunk_text
from services.embeddings import create_embeddings
from services.vector_store import VectorStore
from services.answer_generator import generate_answer

from services.chat_history import (
    initialize_chat_database,
    create_conversation,
    save_message,
    list_conversations,
    get_conversation,
    delete_conversation,
    update_conversation_title
)


# --------------------------------------------------
# ENVIRONMENT AND LOGGING
# --------------------------------------------------

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

logger = logging.getLogger("documind")


# --------------------------------------------------
# APPLICATION CONFIGURATION
# --------------------------------------------------

APP_VERSION = "1.7.0"
MAX_FILE_SIZE = 10 * 1024 * 1024

AI_PROVIDER = os.getenv("AI_PROVIDER", "ollama").lower()


app = FastAPI(
    title="DocuMind AI",
    description="AI-powered document assistant using RAG",
    version=APP_VERSION
)


# --------------------------------------------------
# CORS CONFIGURATION
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# DATABASE INITIALIZATION
# --------------------------------------------------

vector_store = VectorStore()

initialize_chat_database()


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class QuestionRequest(BaseModel):

    question: str = Field(
        min_length=2,
        max_length=1000
    )

    document_id: str | None = None
    conversation_id: str | None = None


class ConversationTitleRequest(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=60
    )


# --------------------------------------------------
# HOME API
# --------------------------------------------------

@app.get("/")
def home():

    return {
        "message": "Welcome to DocuMind AI!",
        "status": "Backend is running",
        "ai_provider": AI_PROVIDER,
        "version": APP_VERSION
    }


# --------------------------------------------------
# HEALTH CHECK API
# --------------------------------------------------

@app.get("/health")
def health_check():

    return {
        "status": "healthy",
        "ai_provider": AI_PROVIDER,
        "vector_database": "FAISS",
        "chat_database": "SQLite",
        "total_chunks": vector_store.index.ntotal
    }


# --------------------------------------------------
# UPLOAD AND PROCESS PDF / DOCX
# --------------------------------------------------

@app.post("/documents/upload")
async def upload_document(file: UploadFile = File(...)):

    filename = file.filename or ""

    allowed_extensions = [".pdf", ".docx"]

    extension = (
        "." + filename.lower().split(".")[-1]
        if "." in filename
        else ""
    )

    # Validate file extension
    if extension not in allowed_extensions:

        await file.close()

        raise HTTPException(
            status_code=400,
            detail="Only PDF and DOCX files are allowed"
        )

    # Read only the maximum allowed size plus one byte
    try:

        content = await file.read(MAX_FILE_SIZE + 1)

    finally:

        await file.close()

    # Validate file size
    if len(content) > MAX_FILE_SIZE:

        raise HTTPException(
            status_code=413,
            detail="File size must be under 10 MB"
        )

    # Extract document text
    try:

        if extension == ".pdf":

            reader = PdfReader(BytesIO(content))

            extracted_text = "\n".join(
                page.extract_text() or ""
                for page in reader.pages
            )

            page_count = len(reader.pages)

        else:

            document = Document(BytesIO(content))

            extracted_text = "\n".join(
                paragraph.text
                for paragraph in document.paragraphs
            )

            page_count = None

    except Exception:

        logger.exception(
            "Document extraction failed for file: %s",
            filename
        )

        raise HTTPException(
            status_code=400,
            detail="Could not read this document. Please check the file."
        )

    # Validate extracted text
    if not extracted_text.strip():

        raise HTTPException(
            status_code=422,
            detail="No readable text found in document"
        )

    # Chunking, embedding and FAISS indexing
    try:

        chunks = chunk_text(
            extracted_text,
            chunk_size=500,
            overlap=100
        )

        if not chunks:

            raise ValueError("No document chunks were generated")

        embeddings = create_embeddings(chunks)

        document_id = vector_store.add_documents(
            chunks,
            embeddings,
            filename=filename
        )

        if document_id is None:

            raise ValueError("Document indexing failed")

    except Exception:

        logger.exception(
            "Document processing failed for file: %s",
            filename
        )

        raise HTTPException(
            status_code=500,
            detail="Document processing failed. Please try again."
        )

    logger.info(
        "Document uploaded successfully: %s (%s)",
        filename,
        document_id
    )

    return {
        "message": "Document uploaded and indexed successfully",
        "document_id": document_id,
        "filename": filename,
        "file_type": extension,
        "page_count": page_count,
        "character_count": len(extracted_text),
        "chunks_created": len(chunks),
        "database_status": "Document indexed in FAISS"
    }


# --------------------------------------------------
# LIST ALL UPLOADED DOCUMENTS
# --------------------------------------------------

@app.get("/documents")
def get_documents():

    return vector_store.list_documents()


# --------------------------------------------------
# DELETE AN UPLOADED DOCUMENT
# --------------------------------------------------

@app.delete("/documents/{document_id}")
def delete_document(document_id: str):

    deleted = vector_store.delete_document(document_id)

    if not deleted:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    logger.info(
        "Document deleted: %s",
        document_id
    )

    return {
        "message": "Document deleted successfully",
        "document_id": document_id,
        "remaining_chunks": vector_store.index.ntotal
    }


# --------------------------------------------------
# LIST ALL SAVED CONVERSATIONS
# --------------------------------------------------

@app.get("/conversations")
def get_conversations():

    return {
        "conversations": list_conversations()
    }


# --------------------------------------------------
# GET ONE CONVERSATION
# --------------------------------------------------

@app.get("/conversations/{conversation_id}")
def get_conversation_history(conversation_id: str):

    conversation = get_conversation(conversation_id)

    if conversation is None:

        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )

    return conversation


# --------------------------------------------------
# DELETE A CONVERSATION
# --------------------------------------------------

@app.delete("/conversations/{conversation_id}")
def remove_conversation(conversation_id: str):

    deleted = delete_conversation(conversation_id)

    if not deleted:

        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )

    logger.info(
        "Conversation deleted: %s",
        conversation_id
    )

    return {
        "message": "Conversation deleted successfully",
        "conversation_id": conversation_id
    }


# --------------------------------------------------
# RENAME A CONVERSATION
# --------------------------------------------------

@app.put("/conversations/{conversation_id}")
def rename_conversation(
    conversation_id: str,
    request: ConversationTitleRequest
):

    new_title = request.title.strip()

    if not new_title:

        raise HTTPException(
            status_code=400,
            detail="Conversation title cannot be empty"
        )

    updated = update_conversation_title(
        conversation_id,
        new_title
    )

    if not updated:

        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )

    logger.info(
        "Conversation renamed: %s",
        conversation_id
    )

    return {
        "message": "Conversation renamed successfully",
        "conversation_id": conversation_id,
        "title": new_title
    }


# --------------------------------------------------
# ASK QUESTIONS ABOUT UPLOADED DOCUMENTS
# --------------------------------------------------

@app.post("/documents/ask")
def ask_document(request: QuestionRequest):

    question = request.question.strip()

    if len(question) < 2:

        raise HTTPException(
            status_code=422,
            detail="Question must contain at least 2 characters"
        )

    if vector_store.index.ntotal == 0:

        raise HTTPException(
            status_code=400,
            detail="Please upload a document before asking questions"
        )

    try:

        # Validate existing conversation
        if request.conversation_id is not None:

            existing_conversation = get_conversation(
                request.conversation_id
            )

            if existing_conversation is None:

                raise HTTPException(
                    status_code=404,
                    detail="Conversation not found"
                )

        # Validate selected document
        if request.document_id is not None:

            document_exists = any(
                item["document_id"] == request.document_id
                for item in vector_store.documents
            )

            if not document_exists:

                raise HTTPException(
                    status_code=404,
                    detail="Selected document not found"
                )

        # Generate question embedding
        query_embedding = create_embeddings(
            [question]
        )

        # Retrieve relevant passages
        results = vector_store.search(
            query_embedding,
            top_k=3,
            document_id=request.document_id
        )

        if not results:

            raise HTTPException(
                status_code=404,
                detail="No relevant document passages found"
            )

        # Build context
        context = "\n\n".join(
            result["text"]
            for result in results
        )

        # Generate AI answer
        answer = generate_answer(
            question=question,
            context=context
        )

        # Prepare source information
        sources = [
            {
                "filename": result["filename"],
                "document_id": result["document_id"],
                "chunk_id": result["chunk_id"],
                "score": result["score"],
                "text": result["text"]
            }
            for result in results
        ]

        # Create or continue conversation
        if request.conversation_id is None:

            conversation_id = str(uuid.uuid4())

            create_conversation(
                conversation_id=conversation_id,
                title=question[:60],
                document_id=request.document_id
            )

        else:

            conversation_id = request.conversation_id

        # Save user question
        save_message(
            conversation_id=conversation_id,
            role="user",
            content=question
        )

        # Save AI response and sources
        save_message(
            conversation_id=conversation_id,
            role="assistant",
            content=answer,
            sources=sources
        )

        logger.info(
            "Question answered successfully. Conversation: %s",
            conversation_id
        )

        return {
            "conversation_id": conversation_id,
            "question": question,
            "document_id": request.document_id,
            "answer": answer,
            "results_found": len(results),
            "retrieved_passages": results,
            "sources": sources,
            "ai_provider": AI_PROVIDER
        }

    except HTTPException:

        raise

    except Exception:

        logger.exception(
            "Question answering failed"
        )

        raise HTTPException(
            status_code=500,
            detail="Question answering failed. Please try again."
        )
