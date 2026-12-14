# DocuMind AI

**An AI-powered document question-answering application using Retrieval-Augmented Generation (RAG).**

DocuMind AI allows users to upload PDF and DOCX documents, ask questions about their content, and receive AI-generated answers supported by relevant document excerpts.

## Features

- Upload PDF and DOCX documents.
- Extract and process document text.
- Split documents into overlapping text chunks.
- Generate semantic embeddings using Sentence Transformers.
- Store and retrieve document embeddings using FAISS.
- Ask questions using an Ollama-powered language model.
- Display relevant source documents and retrieved text excerpts.
- Maintain persistent chat history using SQLite.
- Create, search, rename, open and delete conversations.
- Delete uploaded documents.
- Responsive React-based user interface.

## Technology Stack

| Area                | Technologies            |
| ------------------- | ----------------------- |
| Frontend            | React, TypeScript, Vite |
| Styling             | Tailwind CSS            |
| Backend             | Python, FastAPI         |
| AI / LLM            | Ollama                  |
| Embeddings          | Sentence Transformers   |
| Vector Database     | FAISS                   |
| Chat Database       | SQLite                  |
| Document Processing | PyPDF, python-docx      |
| Version Control     | Git                     |

## Architecture

```text
                 USER
                   |
                   v
           React + TypeScript
                   |
                   v
             FastAPI Backend
                   |
          +--------+--------+
          |        |        |
          v        v        v
      Document  Embedding  Chat History
      Processing Model     SQLite
          |        |
          v        v
        Text     FAISS
        Chunks   Vector Search
          |        |
          +----+---+
               |
               v
        Retrieved Context
               |
               v
          Ollama LLM
               |
               v
        AI Answer + Sources
               |
               v
          React Interface
```

## Project Structure

```text
documind-ai/
│
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── services/
│   └── storage/
│
├── frontend/
│   ├── src/
│   │   ├── services/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   └── index.css
│   ├── package.json
│   └── vite.config.ts
│
├── docs/
├── .gitignore
└── README.md
```

## Installation and Setup

### Prerequisites

- Python 3.10
- Node.js and npm
- Git
- Ollama

### 1. Clone the repository

```bash
git clone https://github.com/pj669193-cyber/documind-ai.git
cd documind-ai
```

### 2. Backend setup

```bash
cd backend

python3 -m venv .venv
source .venv/bin/activate

pip install -r requirements.txt
```

Configure your environment variables using the project's `.env.example` file.

Start the backend:

```bash
uvicorn main:app --reload
```

Backend: `http://localhost:8000`

API documentation: `http://localhost:8000/docs`

### 3. Ollama setup

Install Ollama and download the model configured for the project.

Example:

```bash
ollama pull qwen3:1.7b
```

Make sure Ollama is running before asking questions.

### 4. Frontend setup

Open a second terminal:

```bash
cd frontend

npm install
npm run dev
```

Frontend: `http://localhost:5173`

## Main API Endpoints

| Method | Endpoint                           | Purpose                 |
| ------ | ---------------------------------- | ----------------------- |
| GET    | `/`                                | Backend status          |
| GET    | `/health`                          | Health check            |
| POST   | `/documents/upload`                | Upload a document       |
| GET    | `/documents`                       | List documents          |
| DELETE | `/documents/{document_id}`         | Delete a document       |
| POST   | `/documents/ask`                   | Ask questions           |
| GET    | `/conversations`                   | List conversations      |
| GET    | `/conversations/{conversation_id}` | Retrieve a conversation |
| PUT    | `/conversations/{conversation_id}` | Rename a conversation   |
| DELETE | `/conversations/{conversation_id}` | Delete a conversation   |

## How It Works

1. Upload a PDF or DOCX document.
2. Extract text from the document.
3. Divide the text into smaller overlapping chunks.
4. Convert chunks into vector embeddings.
5. Store embeddings in FAISS.
6. Convert the user's question into an embedding.
7. Retrieve relevant document chunks.
8. Pass the retrieved context to the Ollama language model.
9. Display the generated answer and source excerpts.

## Screenshots

Add screenshots of the following:

- Dashboard
- Document upload
- AI Assistant response
- Retrieved source excerpts
- Previous conversations

## Current Limitations

- Local Ollama model required for AI responses.
- Supports PDF and DOCX uploads.
- Maximum upload size: 10 MB.
- Document retrieval is based on the locally stored FAISS index.

## Future Improvements

- Cloud deployment.
- User authentication.
- Support for additional document formats.
- Improved document management.
- Advanced retrieval and reranking.
- Automated testing and CI/CD.

## Author

Developed as an AI and Data Science portfolio project.

---

**DocuMind AI — Ask questions. Understand documents. Get answers.**
