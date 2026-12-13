
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

// Types
export type ChatSource = {
  filename: string
  document_id: string
  chunk_id: number
  score: number
  text?: string
}

export type ChatMessage = {
  id: number
  role: 'user' | 'assistant'
  content: string
  sources: ChatSource[]
  created_at: string
}

export type Conversation = {
  id: string
  title: string
  document_id: string | null
  created_at: string
  updated_at: string
  message_count: number
}

export type ConversationDetail = {
  id: string
  title: string
  document_id: string | null
  created_at: string
  updated_at: string
  messages: ChatMessage[]
}

export type DocumentItem = {
  document_id: string
  filename: string
  chunks: number
}

export type DocumentsResponse = {
  documents: DocumentItem[]
  total_documents: number
  total_chunks: number
}

// Shared API error handler
async function handleResponse(response: Response) {
  if (!response.ok) {
    const error = await response.json().catch(() => null)

    throw new Error(
      error?.detail ||
      error?.message ||
      `Request failed with status ${response.status}`
    )
  }

  return response.json()
}

// Get all documents
export async function getDocuments(): Promise<DocumentsResponse> {
  const response = await fetch(`${API_BASE_URL}/documents`)
  return handleResponse(response)
}

// Upload a document
export async function uploadDocument(file: File) {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(`${API_BASE_URL}/documents/upload`, {
    method: 'POST',
    body: formData,
  })

  return handleResponse(response)
}

// Ask a question
export async function askQuestion(
  question: string,
  documentId?: string,
  conversationId?: string,
) {
  const response = await fetch(`${API_BASE_URL}/documents/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      question,
      document_id: documentId || null,
      conversation_id: conversationId || null,
    }),
  })

  return handleResponse(response)
}

// Delete a document
export async function deleteDocument(documentId: string) {
  const response = await fetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(documentId)}`,
    { method: 'DELETE' }
  )

  return handleResponse(response)
}

// Get all conversations
export async function getConversations(): Promise<Conversation[]> {
  const response = await fetch(`${API_BASE_URL}/conversations`)
  const data = await handleResponse(response)

  return data.conversations
}

// Get one conversation
export async function getConversation(
  conversationId: string,
): Promise<ConversationDetail> {
  const response = await fetch(
    `${API_BASE_URL}/conversations/${encodeURIComponent(conversationId)}`
  )

  return handleResponse(response)
}

// Rename a conversation
export async function renameConversation(
  conversationId: string,
  title: string,
): Promise<Conversation> {
  const response = await fetch(
    `${API_BASE_URL}/conversations/${encodeURIComponent(conversationId)}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title }),
    }
  )

  return handleResponse(response)
}

// Delete a conversation
export async function deleteConversation(conversationId: string) {
  const response = await fetch(
    `${API_BASE_URL}/conversations/${encodeURIComponent(conversationId)}`,
    { method: 'DELETE' }
  )

  return handleResponse(response)
}
