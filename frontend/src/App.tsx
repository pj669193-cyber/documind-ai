import { useCallback, useEffect, useState } from 'react'
import {
  getDocuments,
  uploadDocument,
  askQuestion,
  deleteDocument,
  getConversations,
  getConversation,
  renameConversation,
  deleteConversation,
  type Conversation,
} from './services/api'

type DocumentItem = {
  document_id: string
  filename: string
  chunks: number
}

type ChatResponse = {
  answer: string
  results_found?: number
  sources?: {
    filename: string
    document_id: string
    chunk_id: number
    score: number
    text?: string
  }[]
  ai_provider?: string
  conversation_id?: string
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  sources?: ChatResponse['sources']
}

function App() {
  const [activePage, setActivePage] = useState('Dashboard')

  // Document states
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [totalDocuments, setTotalDocuments] = useState(0)
  const [totalChunks, setTotalChunks] = useState(0)
  const [loadingDocs, setLoadingDocs] = useState(true)
  const [documentError, setDocumentError] = useState('')
  const [deletingDocumentId, setDeletingDocumentId] =
    useState<string | null>(null)

  // Upload states
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadMessage, setUploadMessage] = useState('')

  // AI chat states
  const [question, setQuestion] = useState('')
  const [selectedDocumentId, setSelectedDocumentId] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [chatError, setChatError] = useState('')
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [conversationSearch, setConversationSearch] = useState('')
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [loadingConversations, setLoadingConversations] = useState(false)
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null)
  const [renamingConversationId, setRenamingConversationId] = useState<string | null>(null)
  const [conversationTitleDraft, setConversationTitleDraft] = useState('')
  const [savingConversationTitle, setSavingConversationTitle] = useState(false)

  const filteredConversations = conversations.filter((conversation) =>
    conversation.title
      .toLowerCase()
      .includes(conversationSearch.trim().toLowerCase())
  )

  // Load documents from FastAPI
  const loadDocuments = useCallback(async () => {
    try {
      setDocumentError('')

      const data = await getDocuments()

      setDocuments(data.documents)
      setTotalDocuments(data.total_documents)
      setTotalChunks(data.total_chunks)
    } catch (error) {
      console.error('Document loading error:', error)
      setDocumentError('Could not load documents from backend.')
    } finally {
      setLoadingDocs(false)
    }
  }, [])

  useEffect(() => {
    void loadDocuments()
  }, [loadDocuments])

  // Load saved conversations from SQLite
  const loadConversations = useCallback(async () => {
    try {
      setLoadingConversations(true)
      const data = await getConversations()
      setConversations(data)
    } catch (error) {
      console.error('Conversation loading error:', error)
      setChatError('Could not load saved conversations.')
    } finally {
      setLoadingConversations(false)
    }
  }, [])

  useEffect(() => {
    void loadConversations()
  }, [loadConversations])

  // Start a fresh chat without deleting saved conversations
  const handleNewChat = () => {
    if (chatLoading) return
    setActiveConversationId(null)
    setMessages([])
    setQuestion('')
    setChatError('')
  }

  // Open a saved conversation and restore its messages
  const handleOpenConversation = async (conversationId: string) => {
    if (chatLoading) return

    try {
      setChatError('')
      const conversation = await getConversation(conversationId)
      setActiveConversationId(conversation.id)
      setSelectedDocumentId(conversation.document_id || '')
      setMessages(
        conversation.messages.map((message) => ({
          id: String(message.id),
          role: message.role,
          content: message.content,
          sources: message.sources || [],
        }))
      )
      setQuestion('')
      setActivePage('AI Assistant')
    } catch (error) {
      console.error('Conversation retrieval error:', error)
      setChatError(
        error instanceof Error ? error.message : 'Could not open this conversation.'
      )
    }
  }

  // Delete one saved conversation
  const handleDeleteConversation = async (conversationId: string) => {
    if (chatLoading) return

    const confirmed = window.confirm('Delete this conversation permanently?')
    if (!confirmed) return

    try {
      setDeletingConversationId(conversationId)
      await deleteConversation(conversationId)

      if (activeConversationId === conversationId) {
        setActiveConversationId(null)
        setMessages([])
      }

      await loadConversations()
    } catch (error) {
      console.error('Conversation deletion error:', error)
      setChatError(
        error instanceof Error ? error.message : 'Failed to delete conversation.'
      )
    } finally {
      setDeletingConversationId(null)
    }
  }

  // Start editing a conversation title
  const handleStartRename = (conversation: Conversation) => {
    setRenamingConversationId(conversation.id)
    setConversationTitleDraft(conversation.title)
    setChatError('')
  }

  // Cancel conversation title editing
  const handleCancelRename = () => {
    setRenamingConversationId(null)
    setConversationTitleDraft('')
  }

  // Save the updated conversation title
  const handleSaveRename = async (conversationId: string) => {
    const trimmedTitle = conversationTitleDraft.trim()

    if (!trimmedTitle) {
      setChatError('Conversation title cannot be empty.')
      return
    }

    if (trimmedTitle.length > 60) {
      setChatError('Conversation title must be 60 characters or fewer.')
      return
    }

    try {
      setSavingConversationTitle(true)
      setChatError('')
      await renameConversation(conversationId, trimmedTitle)

      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.id === conversationId
            ? { ...conversation, title: trimmedTitle }
            : conversation
        )
      )

      setRenamingConversationId(null)
      setConversationTitleDraft('')
      await loadConversations()
    } catch (error) {
      console.error('Conversation rename error:', error)
      setChatError(
        error instanceof Error ? error.message : 'Failed to rename conversation.'
      )
    } finally {
      setSavingConversationTitle(false)
    }
  }

  // Upload document to FastAPI
  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadMessage('Please select a document first.')
      return
    }

    const fileName = selectedFile.name.toLowerCase()

    if (!fileName.endsWith('.pdf') && !fileName.endsWith('.docx')) {
      setUploadMessage('Only PDF and DOCX files are supported.')
      return
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      setUploadMessage('File size must be under 10 MB.')
      return
    }

    try {
      setUploading(true)
      setUploadMessage('Uploading document...')

      const result = await uploadDocument(selectedFile)

      setUploadMessage(
        result.message || 'Document uploaded successfully!'
      )

      setSelectedFile(null)

      await loadDocuments()
    } catch (error) {
      console.error('Upload error:', error)

      setUploadMessage(
        error instanceof Error
          ? error.message
          : 'Upload failed. Please check the backend.'
      )
    } finally {
      setUploading(false)
    }
  }

  // Delete document from FastAPI
  const handleDelete = async (
    documentId: string,
    filename: string
  ) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${filename}"? This action cannot be undone.`
    )

    if (!confirmed) return

    try {
      setDeletingDocumentId(documentId)
      setUploadMessage('Deleting document...')

      const result = await deleteDocument(documentId)

      if (selectedDocumentId === documentId) {
        setSelectedDocumentId('')
        setMessages([])
        setActiveConversationId(null)
      }

      await loadDocuments()

      setUploadMessage(
        result.message || 'Document deleted successfully!'
      )
    } catch (error) {
      console.error('Delete error:', error)

      setUploadMessage(
        error instanceof Error
          ? error.message
          : 'Failed to delete document.'
      )
    } finally {
      setDeletingDocumentId(null)
    }
  }

  // Send a question and persist it in the active conversation
  const handleAskQuestion = async () => {
    const trimmedQuestion = question.trim()

    if (!trimmedQuestion || chatLoading) return

    const userMessage: ChatMessage = {
      id: `${Date.now()}-user`,
      role: 'user',
      content: trimmedQuestion,
    }

    setMessages((previous) => [...previous, userMessage])
    setQuestion('')
    setChatLoading(true)
    setChatError('')

    try {
      const response = (await askQuestion(
        trimmedQuestion,
        selectedDocumentId || undefined,
        activeConversationId || undefined
      )) as ChatResponse

      if (!response || typeof response.answer !== 'string') {
        throw new Error('The backend returned an invalid AI response.')
      }

      // The backend creates the conversation on the first question.
      if (response.conversation_id) {
        setActiveConversationId(response.conversation_id)
      }

      const assistantMessage: ChatMessage = {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        content: response.answer,
        sources: response.sources || [],
      }

      setMessages((previous) => [...previous, assistantMessage])
      await loadConversations()
    } catch (error) {
      console.error('AI chat error:', error)

      setChatError(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      )
    } finally {
      setChatLoading(false)
    }
  }

  // Clear chat history
  const handleClearChat = () => {
    if (chatLoading) return

    setMessages([])
    setActiveConversationId(null)
    setChatError('')
    setQuestion('')
  }

  const navigation = [
    { name: 'Dashboard', icon: '⌂' },
    { name: 'My Documents', icon: '▤' },
    { name: 'AI Assistant', icon: '✧' },
  ]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 md:flex">

      {/* Sidebar */}
      <aside className="flex w-full flex-col bg-slate-950 p-5 text-white md:fixed md:inset-y-0 md:w-64">

        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500 text-xl font-bold">
            D
          </div>

          <div>
            <h1 className="text-lg font-bold">DocuMind AI</h1>
            <p className="text-xs text-slate-400">
              Your intelligent workspace
            </p>
          </div>
        </div>

        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Workspace
        </p>

        <nav className="flex gap-2 md:flex-col">
          {navigation.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => {
                setActivePage(item.name)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              aria-current={activePage === item.name ? 'page' : undefined}
              className={`flex flex-1 items-center gap-3 rounded-xl px-4 py-3 text-left text-sm transition md:flex-none ${
                activePage === item.name
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="mt-8 hidden rounded-xl border border-slate-800 p-4 md:block">
          <div className="mb-2 text-sm font-semibold">
            AI powered workspace
          </div>

          <p className="text-xs leading-5 text-slate-400">
            Upload documents, ask questions and discover information faster.
          </p>

          <div className="mt-4 h-1.5 rounded-full bg-slate-800">
            <div className="h-1.5 w-3/4 rounded-full bg-indigo-500" />
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Workspace ready
          </p>
        </div>

        <div className="mt-auto hidden border-t border-slate-800 pt-5 md:block">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500 font-semibold">
              P
            </div>

            <div>
              <p className="text-sm font-medium">My Workspace</p>
              <p className="text-xs text-slate-400">Personal account</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="min-w-0 flex-1 p-5 sm:p-8 md:ml-64">

        {/* Header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-1 text-sm text-slate-500">
              Workspace / {activePage}
            </p>

            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {activePage === 'Dashboard'
                ? 'Welcome to DocuMind AI'
                : activePage}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Your documents, powered by artificial intelligence.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 sm:block">
              ● System ready
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
              P
            </div>
          </div>
        </header>
{/* Statistics */}
{activePage === 'Dashboard' && (
  <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">

    <StatCard
      label="Total Documents"
      value={String(totalDocuments)}
      icon="▤"
      note="From FAISS database"
    />

    <StatCard
      label="Total Chunks"
      value={String(totalChunks)}
      icon="◈"
      note="Indexed text chunks"
    />

    <StatCard
      label="AI Provider"
      value="Ollama"
      icon="✧"
      note="Local AI model"
    />

  </section>
)}

        {/* Upload section */}
        {(activePage === 'Dashboard' || activePage === 'My Documents') && (
        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">

          <div className="mb-5">
            <h3 className="text-lg font-bold text-slate-900">
              Upload your documents
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Add PDF or DOCX files to your AI knowledge base.
            </p>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 px-4 py-9 text-center transition hover:border-indigo-400 hover:bg-indigo-50">

            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 text-2xl text-indigo-600">
              ↑
            </div>

            <p className="font-semibold text-slate-800">
              Click to select a document
            </p>

            <p className="mt-2 text-xs text-slate-500">
              Supported formats: PDF and DOCX · Maximum 10 MB
            </p>

            <input
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              disabled={uploading}
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] ?? null)
                setUploadMessage('')
              }}
            />

          </label>

          {selectedFile && (
            <p className="mt-3 text-sm text-indigo-700">
              Selected: {selectedFile.name}
            </p>
          )}

          <button
            type="button"
            onClick={handleUpload}
            disabled={!selectedFile || uploading}
            className="mt-4 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? 'Uploading...' : 'Upload Document'}
          </button>

          {uploadMessage && (
            <p className="mt-3 text-sm text-slate-600">
              {uploadMessage}
            </p>
          )}

        </section>
        )}

        {/* Documents and AI Assistant */}
<div className="space-y-6">

  {activePage === 'Dashboard' && (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="mb-2 font-bold text-slate-900">
        Welcome to your workspace
      </h3>
      <p className="text-sm text-slate-500">
        Upload documents, organize your knowledge base, and ask questions using AI.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setActivePage('My Documents')}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Manage Documents
        </button>

        <button
          type="button"
          onClick={() => setActivePage('AI Assistant')}
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Open AI Assistant
        </button>
      </div>
    </section>
  )}

  {activePage === 'My Documents' && (
    <>
          {/* Recent Documents */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">
                  Recent Documents
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Your actual FAISS documents
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadDocuments()}
                className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
              >
                Refresh ↻
              </button>
            </div>

            <div className="space-y-3">

              {loadingDocs ? (
                <p className="text-sm text-slate-500">
                  Loading documents...
                </p>
              ) : documentError ? (
                <div>
                  <p className="text-sm text-red-600">
                    {documentError}
                  </p>

                  <button
                    type="button"
                    onClick={() => void loadDocuments()}
                    className="mt-2 text-sm font-semibold text-indigo-600"
                  >
                    Try again
                  </button>
                </div>
              ) : documents.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No documents uploaded yet.
                </p>
              ) : (
                documents.map((doc) => (
                  <div
                    key={doc.document_id}
                    className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:bg-slate-50"
                  >

                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xs font-bold text-indigo-600">
                      {doc.filename.toLowerCase().endsWith('.pdf')
                        ? 'PDF'
                        : doc.filename.toLowerCase().endsWith('.docx')
                          ? 'DOCX'
                          : 'TXT'}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {doc.filename}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {doc.chunks} chunks
                      </p>
                    </div>

                    <span className="hidden text-xs text-emerald-600 sm:block">
                      ● Ready
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        void handleDelete(doc.document_id, doc.filename)
                      }
                      disabled={deletingDocumentId !== null}
                      className="shrink-0 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingDocumentId === doc.document_id
                        ? 'Deleting...'
                        : 'Delete'}
                    </button>

                  </div>
                ))
              )}

            </div>
          </section>
    </>
  )}

  {activePage === 'AI Assistant' && (
    <>
          {/* AI Assistant */}
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

            {/* Chat header */}
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-xl text-indigo-600">
                  ✧
                </div>

                <div>
                  <h3 className="font-bold text-slate-900">
                    AI Assistant
                  </h3>

                  <p className="text-xs text-emerald-600">
                    ● Ollama configured
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleNewChat}
                  disabled={chatLoading}
                  className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-40"
                >
                  + New Chat
                </button>

              <button
                type="button"
                onClick={handleClearChat}
                disabled={messages.length === 0 || chatLoading}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Clear Chat
              </button>
              </div>
            </div>

            {/* Saved conversations */}
            <div className="mb-4 rounded-xl border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Previous Chats
                </p>
                <button
                  type="button"
                  onClick={() => void loadConversations()}
                  disabled={loadingConversations}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                >
                  {loadingConversations ? 'Loading...' : 'Refresh'}
                </button>
              </div>

              <input
                type="search"
                value={conversationSearch}
                onChange={(event) => setConversationSearch(event.target.value)}
                placeholder="Search previous chats..."
                aria-label="Search previous conversations"
                className="mb-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />

              {loadingConversations && conversations.length === 0 ? (
                <p className="text-xs text-slate-400">Loading conversations...</p>
              ) : conversations.length === 0 ? (
                <p className="text-xs text-slate-400">Your saved chats will appear here.</p>
              ) : (
                <div className="max-h-36 space-y-1 overflow-y-auto">
                  {filteredConversations.map((conversation) => (
                    <div
                      key={conversation.id}
                      className={`rounded-lg px-2 py-2 ${
                        activeConversationId === conversation.id
                          ? 'bg-indigo-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {renamingConversationId === conversation.id ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={conversationTitleDraft}
                            onChange={(event) => setConversationTitleDraft(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault()
                                void handleSaveRename(conversation.id)
                              }
                              if (event.key === 'Escape') {
                                handleCancelRename()
                              }
                            }}
                            maxLength={60}
                            autoFocus
                            disabled={savingConversationTitle}
                            aria-label="New conversation title"
                            className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-2 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:opacity-50"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={handleCancelRename}
                              disabled={savingConversationTitle}
                              className="rounded px-2 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveRename(conversation.id)}
                              disabled={savingConversationTitle || !conversationTitleDraft.trim()}
                              className="rounded bg-indigo-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                            >
                              {savingConversationTitle ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenConversation(conversation.id)}
                            disabled={chatLoading}
                            className="min-w-0 flex-1 truncate text-left text-xs font-medium text-slate-700 disabled:opacity-50"
                            title={conversation.title}
                          >
                            {conversation.title}
                            <span className="ml-2 text-[10px] font-normal text-slate-400">
                              ({conversation.message_count})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartRename(conversation)}
                            disabled={chatLoading || savingConversationTitle || deletingConversationId === conversation.id}
                            className="shrink-0 rounded px-2 py-1 text-[10px] font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-40"
                            aria-label={`Rename ${conversation.title}`}
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteConversation(conversation.id)}
                            disabled={chatLoading || deletingConversationId === conversation.id || savingConversationTitle}
                            className="shrink-0 rounded px-2 py-1 text-[10px] font-semibold text-red-500 hover:bg-red-50 disabled:opacity-40"
                            aria-label={`Delete ${conversation.title}`}
                          >
                            {deletingConversationId === conversation.id ? '...' : 'Delete'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {filteredConversations.length === 0 && (
                    <p className="px-2 py-3 text-xs text-slate-400">
                      No conversations match your search.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Document selection */}
            <div className="mb-4">
              <label
                htmlFor="document-select"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Choose a document
              </label>

              <select
                id="document-select"
                value={selectedDocumentId}
                onChange={(event) => {
                  setSelectedDocumentId(event.target.value)
                  setMessages([])
                  setActiveConversationId(null)
                  setChatError('')
                }}
                disabled={chatLoading || loadingDocs}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:opacity-50"
              >
                <option value="">All documents</option>

                {documents.map((doc) => (
                  <option
                    key={doc.document_id}
                    value={doc.document_id}
                  >
                    {doc.filename}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-slate-400">
                Select one document or search across all documents.
              </p>
            </div>

            {/* Chat messages */}
            <div className="mb-4 min-h-64 max-h-[450px] flex-1 space-y-4 overflow-y-auto rounded-xl bg-slate-50 p-4">

              {messages.length === 0 && !chatLoading && (
                <div className="flex min-h-52 flex-col items-center justify-center text-center">

                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-2xl text-indigo-600">
                    ✧
                  </div>

                  <h4 className="font-semibold text-slate-800">
                    Welcome to your AI Assistant
                  </h4>

                  <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">
                    Ask questions about your uploaded documents and get AI-powered answers.
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      setQuestion(
                        'What information can I find in my uploaded documents?'
                      )
                    }
                    className="mt-4 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50"
                  >
                    Try a suggested question
                  </button>

                </div>
              )}

              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === 'user'
                      ? 'justify-end'
                      : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'rounded-br-sm bg-indigo-600 text-white'
                        : 'rounded-bl-sm border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <p
                      className={`mb-2 text-[10px] font-bold uppercase tracking-wider ${
                        message.role === 'user'
                          ? 'text-indigo-200'
                          : 'text-indigo-600'
                      }`}
                    >
                      {message.role === 'user'
                        ? 'You'
                        : 'DocuMind AI'}
                    </p>

                    <p className="whitespace-pre-wrap break-words text-sm leading-6">
                      {message.content}
                    </p>

                    {/* Source references */}
                    {message.role === 'assistant' &&
                      message.sources &&
                      message.sources.length > 0 && (
                        <div className="mt-4 border-t border-slate-200 pt-3">
                          <p className="mb-2 text-xs font-bold text-slate-500">
                            SOURCES
                          </p>

                          <div className="space-y-2">
                            {message.sources.map((source, index) => (
                              <div
                                key={`${source.document_id}-${source.chunk_id}-${index}`}
                                className="rounded-lg bg-slate-50 p-2"
                              >
                                <p className="break-all text-xs font-semibold text-slate-700">
                                  {source.filename}
                                </p>

                                <p className="mt-1 text-xs text-slate-400">
                                  Chunk {source.chunk_id}
                                </p>
                                {source.text && (
  <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-600">
    {source.text}
  </p>
)}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                </div>
              ))}

              {/* Loading indicator */}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3">

                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                      DocuMind AI
                    </p>

                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <span className="animate-pulse text-indigo-600">
                        ●
                      </span>
                      AI is thinking...
                    </div>

                  </div>
                </div>
              )}

              {/* Error message */}
              {chatError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="text-xs font-bold text-red-600">
                    Something went wrong
                  </p>

                  <p className="mt-1 whitespace-pre-wrap text-sm text-red-600">
                    {chatError}
                  </p>
                </div>
              )}

            </div>

            {/* Question input */}
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void handleAskQuestion()
              }}
              className="flex gap-2"
            >

              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ask your documents..."
                disabled={chatLoading}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:opacity-50"
              />

              <button
                type="submit"
                disabled={chatLoading || !question.trim()}
                className="rounded-xl bg-indigo-600 px-5 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Send question"
              >
                {chatLoading ? '...' : '↑'}
              </button>

            </form>

            <p className="mt-3 text-center text-xs text-slate-400">
              Powered by FastAPI + FAISS + Ollama
            </p>

          </section>
    </>
  )}

        </div>

        <footer className="mt-8 border-t border-slate-200 pt-5 text-center text-xs text-slate-400">
          DocuMind AI · Intelligent Document Assistant · React + FastAPI
        </footer>

      </main>
    </div>
  )
}

function StatCard({
  label,
  value,
  icon,
  note,
}: {
  label: string
  value: string
  icon: string
  note: string
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <span className="text-xl text-indigo-500">{icon}</span>
      </div>

      <h3 className="text-2xl font-bold text-slate-900">
        {value}
      </h3>

      <p className="mt-1 text-xs text-slate-400">
        {note}
      </p>

    </div>
  )
}

export default App
