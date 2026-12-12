import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileText,
  Files,
  FileUp,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
  PanelLeftClose,
  PanelLeft,
  Globe2,
  BrainCircuit,
  MessageSquareText,
  Library,
  WandSparkles,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import api from "./api";

const NAV_ITEMS = [
  { id: "workspace", label: "Overview", icon: LayoutDashboard },
  { id: "library", label: "Document library", icon: Library },
  { id: "documents", label: "My documents", icon: Files },
  { id: "assistant", label: "AI assistant", icon: Bot },
];

const SUGGESTIONS = [
  {
    icon: FileText,
    title: "Summarize a document",
    prompt: "Summarize the key points of my selected document.",
  },
  {
    icon: BrainCircuit,
    title: "Explain a concept",
    prompt: "Explain the most important concepts in simple language.",
  },
  {
    icon: Search,
    title: "Find key information",
    prompt: "Find the most important information and supporting details.",
  },
];

function MarkdownContent({ content }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ children, href, ...props }) => (
          <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
            {children}
          </a>
        ),
        table: ({ children }) => (
          <div className="markdown-table-wrap">
            <table>{children}</table>
          </div>
        ),
        pre: ({ children }) => (
          <pre className="markdown-code-block">{children}</pre>
        ),
        code: ({ className, children, ...props }) => (
          <code className={className || "markdown-inline-code"} {...props}>
            {children}
          </code>
        ),
        blockquote: ({ children }) => <blockquote>{children}</blockquote>,
        img: ({ src, alt, ...props }) => (
          <img src={src} alt={alt || ""} loading="lazy" {...props} />
        ),
      }}
    >
      {content || ""}
    </ReactMarkdown>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [auth, setAuth] = useState({
    name: "",
    email: "",
    password: "",
  });

  const [activeSection, setActiveSection] = useState("workspace");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);

  const [selected, setSelected] = useState([]);
  const [chatMode, setChatMode] = useState("general");
  const [question, setQuestion] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [error, setError] = useState("");
  const [toasts, setToasts] = useState([]);

  const fileRef = useRef(null);
  const endRef = useRef(null);
  const toastTimers = useRef(new Map());

  function notify(message, type = "success") {
    const id = `${Date.now()}-${Math.random()}`;

    setToasts((prev) => [...prev, { id, message, type }].slice(-4));

    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
      toastTimers.current.delete(id);
    }, 4000);

    toastTimers.current.set(id, timer);
  }

  function dismissToast(id) {
    window.clearTimeout(toastTimers.current.get(id));
    toastTimers.current.delete(id);

    setToasts((prev) => prev.filter((item) => item.id !== id));
  }

  useEffect(() => {
    return () => {
      toastTimers.current.forEach((timer) => window.clearTimeout(timer));

      toastTimers.current.clear();
    };
  }, []);

  useEffect(() => {
    let alive = true;

    api
      .get("/auth/me")
      .then(({ data }) => {
        if (alive) setUser(data.user || null);
      })
      .catch(() => {
        if (alive) setUser(null);
      })
      .finally(() => {
        if (alive) setAuthLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    loadWorkspace().catch((e) => {
      setError(e.response?.data?.message || "Unable to load your workspace.");
    });
  }, [user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, busy]);

  async function loadWorkspace() {
    const [docs, chats] = await Promise.all([
      api.get("/documents"),
      api.get("/chat"),
    ]);

    setDocuments(docs.data.documents || []);
    setConversations(chats.data.conversations || []);
  }

  async function submitAuth(e) {
    e.preventDefault();
    setError("");

    try {
      const endpoint = authMode === "login" ? "/auth/login" : "/auth/register";

      const { data } = await api.post(endpoint, auth);

      setUser(data.user);

      setAuth({
        name: "",
        email: "",
        password: "",
      });

      notify(authMode === "login" ? "Welcome back." : "Your account is ready.");
    } catch (e) {
      const message = e.response?.data?.message || "Authentication failed.";

      setError(message);
      notify(message, "error");
    }
  }

  async function logout() {
    try {
      await api.post("/auth/logout");
    } catch {
      // Clear the local session view even if the request fails.
    }

    setUser(null);
    setDocuments([]);
    setConversations([]);
    setMessages([]);
    setSelected([]);
    setConversationId(null);
    setActiveSection("workspace");
  }

  async function uploadFile(file) {
    if (!file || uploading) return;

    setUploading(true);
    setError("");

    const body = new FormData();
    body.append("file", file);

    try {
      const { data } = await api.post("/documents", body, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      const uploaded = data.document;

      if (uploaded) {
        const uploadedId = String(uploaded._id);

        setDocuments((prev) => [
          uploaded,
          ...prev.filter((doc) => String(doc._id) !== uploadedId),
        ]);

        setSelected((prev) => [...new Set([...prev, uploadedId])]);
      } else {
        await loadWorkspace();
      }

      notify("Your document has been uploaded.");
    } catch (e) {
      const message = e.response?.data?.message || "Document upload failed.";

      setError(message);
      notify(message, "error");
    } finally {
      setUploading(false);

      if (fileRef.current) {
        fileRef.current.value = "";
      }
    }
  }

  async function deleteDocument(id) {
    const doc = documents.find((item) => String(item._id) === String(id));

    if (!window.confirm(`Delete "${doc?.name || "this document"}"?`)) {
      return;
    }

    try {
      await api.delete(`/documents/${id}`);

      setDocuments((prev) =>
        prev.filter((item) => String(item._id) !== String(id)),
      );

      setSelected((prev) => prev.filter((item) => String(item) !== String(id)));

      setMessages((prev) =>
        prev.map((message) => ({
          ...message,
          sources: (message.sources || []).filter(
            (source) => String(source.documentId) !== String(id),
          ),
        })),
      );

      notify("Document deleted.");
    } catch (e) {
      notify(
        e.response?.data?.message || "Could not delete this document.",
        "error",
      );
    }
  }

  async function deleteConversation(id) {
    if (!window.confirm("Delete this conversation?")) return;

    try {
      await api.delete(`/chat/${id}`);

      setConversations((prev) =>
        prev.filter((item) => String(item._id) !== String(id)),
      );

      if (String(conversationId) === String(id)) {
        newChat(chatMode);
      }

      notify("Conversation deleted.");
    } catch (e) {
      notify(
        e.response?.data?.message || "Could not delete conversation.",
        "error",
      );
    }
  }

  async function clearHistory() {
    if (!conversations.length) return;

    if (!window.confirm("Delete all conversation history?")) {
      return;
    }

    try {
      await api.delete("/chat");

      setConversations([]);
      newChat();

      notify("Conversation history cleared.");
    } catch (e) {
      notify(e.response?.data?.message || "Could not clear history.", "error");
    }
  }

  async function ask(e) {
    e.preventDefault();

    const prompt = question.trim();

    if (!prompt || busy) return;

    setQuestion("");

    setMessages((prev) => [
      ...prev,
      {
        role: "user",
        content: prompt,
      },
    ]);

    setBusy(true);
    setError("");

    try {
      const { data } = await api.post("/chat", {
        question: prompt,
        documentIds: selected,
        conversationId,
        mode: chatMode,
      });

      setConversationId(
        data.conversationId || data.conversation?._id || conversationId,
      );

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer || "",
          sources: data.sources || [],
        },
      ]);

      const history = await api.get("/chat").catch(() => null);

      if (history) {
        setConversations(history.data.conversations || []);
      }
    } catch (e) {
      const message =
        e.response?.data?.message || "Something went wrong. Please try again.";

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: message,
        },
      ]);

      notify(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function openConversation(id) {
    try {
      const { data } = await api.get(`/chat/${id}`);

      const conversation = data.conversation;

      setConversationId(id);
      setChatMode(conversation?.mode || "general");
      setMessages(conversation?.messages || []);
      setActiveSection("assistant");
      setMobileNavOpen(false);
    } catch (e) {
      notify(
        e.response?.data?.message || "Could not open conversation.",
        "error",
      );
    }
  }

  function newChat(mode = "general") {
    setConversationId(null);
    setMessages([]);
    setQuestion("");
    setChatMode(mode);
    setActiveSection("assistant");
    setMobileNavOpen(false);
  }

  function navigate(section) {
    setActiveSection(section);
    setMobileNavOpen(false);
    setError("");
  }

  function toggleDocument(id, checked) {
    const key = String(id);

    setSelected((prev) =>
      checked
        ? [...new Set([...prev, key])]
        : prev.filter((item) => item !== key),
    );
  }

  const readyDocuments = documents.filter((doc) => doc.status === "ready");

  const filteredDocuments = documents.filter((doc) =>
    (doc.name || "").toLowerCase().includes(searchTerm.toLowerCase()),
  );

  if (authLoading) {
    return (
      <div className="loading-screen">
        <div className="loading-brand">
          <BookOpen size={22} />
        </div>

        <span>Preparing your workspace</span>

        <div className="loading-line">
          <i />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-page">
        <div className="auth-orb auth-orb-one" />
        <div className="auth-orb auth-orb-two" />

        <motion.div
          className="auth-layout"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <div className="auth-story">
            <Brand />

            <div className="auth-story-content">
              <span className="auth-kicker">
                <Sparkles size={14} />
                INTELLIGENCE, REIMAGINED
              </span>

              <h1>
                Your knowledge.
                <br />
                <em>In conversation.</em>
              </h1>

              <p>
                Bring your documents together, ask better questions, and
                discover the information that matters.
              </p>

              <div className="auth-feature">
                <div>
                  <ShieldCheck size={17} />
                </div>
                <span>
                  <b>Private by design</b>
                  <small>Your documents stay within your account.</small>
                </span>
              </div>

              <div className="auth-feature">
                <div>
                  <BrainCircuit size={17} />
                </div>
                <span>
                  <b>Answers with context</b>
                  <small>Understand your files, not just search them.</small>
                </span>
              </div>
            </div>

            <span className="auth-footnote">
              © {new Date().getFullYear()} DocuMind AI
            </span>
          </div>

          <form className="auth-card" onSubmit={submitAuth}>
            <div className="auth-card-top">
              <span className="auth-card-icon">
                <BookOpen size={20} />
              </span>

              <span className="auth-step">
                {authMode === "login" ? "WELCOME BACK" : "GET STARTED"}
              </span>
            </div>

            <h2>
              {authMode === "login"
                ? "Sign in to DocuMind"
                : "Create your account"}
            </h2>

            <p className="auth-description">
              {authMode === "login"
                ? "Your workspace is ready when you are."
                : "Start building a smarter document workspace."}
            </p>

            {authMode === "register" && (
              <label className="field">
                <span>Full name</span>
                <input
                  required
                  value={auth.name}
                  onChange={(e) =>
                    setAuth({
                      ...auth,
                      name: e.target.value,
                    })
                  }
                  placeholder="Your name"
                />
              </label>
            )}

            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                required
                value={auth.email}
                onChange={(e) =>
                  setAuth({
                    ...auth,
                    email: e.target.value,
                  })
                }
                placeholder="name@example.com"
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                required
                minLength="10"
                value={auth.password}
                onChange={(e) =>
                  setAuth({
                    ...auth,
                    password: e.target.value,
                  })
                }
                placeholder="Enter your password"
              />
            </label>

            {error && (
              <div className="auth-error">
                <AlertCircle size={15} />
                {error}
              </div>
            )}

            <button className="auth-submit" type="submit">
              {authMode === "login"
                ? "Continue to workspace"
                : "Create account"}

              <ArrowUpRight size={17} />
            </button>

            <div className="auth-switch">
              {authMode === "login"
                ? "New to DocuMind?"
                : "Already have an account?"}

              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === "login" ? "register" : "login");

                  setError("");
                }}
              >
                {authMode === "login" ? "Create account" : "Sign in"}
              </button>
            </div>

            <div className="auth-security">
              <ShieldCheck size={14} />
              Secure account access
            </div>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className={`app-shell ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
      <ToastViewport toasts={toasts} dismiss={dismissToast} />

      <header className="topbar">
        <div className="topbar-left">
          <button
            className="top-icon mobile-only"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>

          <button
            className="top-icon desktop-only"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle sidebar"
          >
            {sidebarOpen ? (
              <PanelLeftClose size={18} />
            ) : (
              <PanelLeft size={18} />
            )}
          </button>

          <Brand />
        </div>

        <div className="topbar-center">
          <div className="breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={14} />

            <b>
              {NAV_ITEMS.find((item) => item.id === activeSection)?.label ||
                "Overview"}
            </b>
          </div>
        </div>

        <div className="topbar-right">
          <span className="topbar-status">
            <i />
            All systems ready
          </span>

          <div className="top-divider" />

          <div className="profile">
            <div className="profile-avatar">
              {user.name?.[0]?.toUpperCase() || "U"}
            </div>

            <div className="profile-info">
              <b>{user.name}</b>
              <span>Personal workspace</span>
            </div>

            <button
              className="top-icon"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>

      {mobileNavOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <div className="app-body">
        <aside
          className={`sidebar ${mobileNavOpen ? "sidebar-mobile-open" : ""}`}
        >
          <button className="create-button" onClick={() => newChat()}>
            <span>
              <Plus size={17} />
            </span>
            <b>New conversation</b>
            <kbd>⌘ K</kbd>
          </button>

          <div className="nav-section">
            <span className="nav-caption">WORKSPACE</span>

            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`nav-item ${activeSection === id ? "active" : ""}`}
                onClick={() => navigate(id)}
              >
                <Icon size={18} strokeWidth={1.8} />

                <span>{label}</span>

                {id === "library" && <small>{documents.length}</small>}
              </button>
            ))}
          </div>

          <div className="sidebar-history">
            <div className="history-heading">
              <span className="nav-caption">RECENT ACTIVITY</span>

              <button title="Clear conversation history" onClick={clearHistory}>
                <MoreHorizontal size={17} />
              </button>
            </div>

            {conversations.length ? (
              <div className="history-list">
                {conversations.slice(0, 12).map((conversation) => (
                  <div
                    className={`history-item ${
                      String(conversationId) === String(conversation._id)
                        ? "selected"
                        : ""
                    }`}
                    key={conversation._id}
                  >
                    <button onClick={() => openConversation(conversation._id)}>
                      <MessageSquareText size={15} />

                      <span>
                        {conversation.title || "Untitled conversation"}
                      </span>
                    </button>

                    <button
                      className="history-remove"
                      onClick={() => deleteConversation(conversation._id)}
                      title="Delete conversation"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="history-empty">
                <Clock3 size={17} />
                <span>Your recent conversations will appear here.</span>
              </div>
            )}
          </div>

          <div className="sidebar-bottom">
            <div className="sidebar-help">
              <CircleHelp size={17} />
              <span>Need a hand?</span>
              <ArrowUpRight size={14} />
            </div>

            <div className="privacy-note">
              <ShieldCheck size={15} />
              <span>Your workspace is private and secure.</span>
            </div>

            <div className="sidebar-version">
              DOCUMIND AI <span>•</span> PERSONAL EDITION
            </div>
          </div>
        </aside>

        <main className="main-panel">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              className="page-content"
              initial={{ opacity: 0, y: 9 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.2 }}
            >
              {error && (
                <div className="global-error">
                  <AlertCircle size={16} />
                  <span>{error}</span>

                  <button onClick={() => setError("")}>
                    <X size={15} />
                  </button>
                </div>
              )}

              {activeSection === "workspace" && (
                <OverviewPage
                  user={user}
                  documents={documents}
                  conversations={conversations}
                  readyDocuments={readyDocuments}
                  navigate={navigate}
                  newChat={newChat}
                  openConversation={openConversation}
                />
              )}

              {activeSection === "library" && (
                <DocumentsPage
                  mode="library"
                  documents={filteredDocuments}
                  total={documents.length}
                  ready={readyDocuments.length}
                  selected={selected}
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  fileRef={fileRef}
                  uploading={uploading}
                  uploadFile={uploadFile}
                  deleteDocument={deleteDocument}
                  toggleDocument={toggleDocument}
                  navigate={navigate}
                />
              )}

              {activeSection === "documents" && (
                <DocumentsPage
                  mode="manage"
                  documents={filteredDocuments}
                  total={documents.length}
                  ready={readyDocuments.length}
                  selected={selected}
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  fileRef={fileRef}
                  uploading={uploading}
                  uploadFile={uploadFile}
                  deleteDocument={deleteDocument}
                  toggleDocument={toggleDocument}
                  navigate={navigate}
                />
              )}

              {activeSection === "assistant" && (
                <AssistantPage
                  messages={messages}
                  question={question}
                  setQuestion={setQuestion}
                  ask={ask}
                  busy={busy}
                  chatMode={chatMode}
                  setChatMode={setChatMode}
                  selected={selected}
                  documents={documents}
                  fileRef={fileRef}
                  uploading={uploading}
                  uploadFile={uploadFile}
                  toggleDocument={toggleDocument}
                  endRef={endRef}
                  newChat={newChat}
                  navigate={navigate}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

function OverviewPage({
  user,
  documents,
  conversations,
  readyDocuments,
  navigate,
  newChat,
  openConversation,
}) {
  const firstName = user.name?.trim().split(/\s+/)[0] || "there";

  return (
    <div className="overview-page">
      <div className="welcome-row">
        <div>
          <div className="page-eyebrow">
            <Sparkles size={14} />
            YOUR INTELLIGENT WORKSPACE
          </div>

          <h1>
            Good to have you here, <em>{firstName}.</em>
          </h1>

          <p>
            Your knowledge workspace is ready. What would you like to work on
            today?
          </p>
        </div>

        <button className="welcome-action" onClick={() => newChat()}>
          <Plus size={17} />
          Start a conversation
        </button>
      </div>

      <div className="hero-panel">
        <div className="hero-copy">
          <span className="hero-label">
            <WandSparkles size={14} />
            YOUR AI WORKSPACE
          </span>

          <h2>
            Turn your documents
            <br />
            into <em>understanding.</em>
          </h2>

          <p>
            Ask questions, uncover insights and explore your files with an AI
            assistant that works with your knowledge.
          </p>

          <button onClick={() => navigate("assistant")}>
            Explore AI assistant
            <ArrowUpRight size={16} />
          </button>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-glow" />

          <div className="art-document art-document-back">
            <FileText size={26} />
          </div>

          <div className="art-document art-document-front">
            <BookOpen size={30} />
            <span />
            <span />
            <span />
          </div>

          <div className="art-spark art-spark-one">
            <Sparkles size={20} />
          </div>

          <div className="art-spark art-spark-two">
            <BrainCircuit size={22} />
          </div>
        </div>
      </div>

      <div className="section-heading">
        <div>
          <span className="section-kicker">AT A GLANCE</span>
          <h2>Your workspace</h2>
        </div>

        <span className="updated-label">
          <i />
          Live overview
        </span>
      </div>

      <div className="stats-grid">
        <StatCard
          icon={Files}
          label="Total documents"
          value={documents.length}
          note="Files in your library"
          tone="green"
        />

        <StatCard
          icon={CheckCircle2}
          label="Ready to use"
          value={readyDocuments.length}
          note="Available for document chat"
          tone="gold"
        />

        <StatCard
          icon={MessageCircle}
          label="Conversations"
          value={conversations.length}
          note="Your recent AI discussions"
          tone="sage"
        />
      </div>

      <div className="overview-grid">
        <section className="surface-card quick-card">
          <div className="surface-heading">
            <div>
              <span className="section-kicker">GET STARTED</span>
              <h2>Make something happen</h2>
            </div>

            <Sparkles size={19} />
          </div>

          <div className="quick-actions">
            <button onClick={() => navigate("library")}>
              <span className="quick-icon green">
                <UploadCloud size={20} />
              </span>

              <span>
                <b>Add documents</b>
                <small>Bring your files into DocuMind</small>
              </span>

              <ChevronRight size={17} />
            </button>

            <button onClick={() => newChat("document")}>
              <span className="quick-icon gold">
                <BookOpen size={20} />
              </span>

              <span>
                <b>Ask your documents</b>
                <small>Find answers in your files</small>
              </span>

              <ChevronRight size={17} />
            </button>

            <button onClick={() => newChat("general")}>
              <span className="quick-icon sage">
                <BrainCircuit size={20} />
              </span>

              <span>
                <b>Explore with AI</b>
                <small>Start a general conversation</small>
              </span>

              <ChevronRight size={17} />
            </button>
          </div>
        </section>

        <section className="surface-card activity-card">
          <div className="surface-heading">
            <div>
              <span className="section-kicker">YOUR HISTORY</span>
              <h2>Recent conversations</h2>
            </div>

            <button
              className="text-action"
              onClick={() => navigate("assistant")}
            >
              View all
              <ArrowUpRight size={14} />
            </button>
          </div>

          {conversations.length ? (
            <div className="activity-list">
              {conversations.slice(0, 5).map((item) => (
                <button
                  className="activity-row"
                  key={item._id}
                  onClick={() => openConversation(item._id)}
                >
                  <span className="activity-icon">
                    <MessageSquareText size={17} />
                  </span>

                  <span className="activity-copy">
                    <b>{item.title || "Untitled conversation"}</b>
                    <small>Continue conversation</small>
                  </span>

                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          ) : (
            <div className="activity-empty">
              <MessageCircle size={24} />
              <b>No conversations yet</b>
              <span>Your conversations will appear here.</span>

              <button onClick={() => newChat()}>
                Start your first chat
                <ArrowUpRight size={14} />
              </button>
            </div>
          )}
        </section>
      </div>

      <div className="bottom-note">
        <ShieldCheck size={15} />
        Your documents and conversations are available in your private
        workspace.
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, note, tone }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>
        <Icon size={19} />
      </div>

      <div className="stat-value">{value}</div>
      <b>{label}</b>
      <span>{note}</span>
    </div>
  );
}

function DocumentsPage({
  mode,
  documents,
  total,
  ready,
  selected,
  searchTerm,
  setSearchTerm,
  fileRef,
  uploading,
  uploadFile,
  deleteDocument,
  toggleDocument,
  navigate,
}) {
  const isLibrary = mode === "library";

  return (
    <div className="documents-page">
      <div className="page-title-row">
        <div>
          <div className="page-eyebrow">
            <FolderOpen size={14} />
            {isLibrary ? "YOUR KNOWLEDGE BASE" : "FILE MANAGEMENT"}
          </div>

          <h1>
            {isLibrary ? "Document library" : "My documents"}
            <em>.</em>
          </h1>

          <p>
            {isLibrary
              ? "Choose the documents you want to explore with your AI assistant."
              : "All your uploaded files, organized in one place."}
          </p>
        </div>

        <button
          className="welcome-action"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          <UploadCloud size={17} />
          {uploading ? "Uploading..." : "Upload document"}
        </button>
      </div>

      <div className="document-summary">
        <div>
          <span className="summary-icon">
            <Files size={18} />
          </span>

          <span>
            <b>{total}</b>
            <small>Total files</small>
          </span>
        </div>

        <div>
          <span className="summary-icon ready">
            <CheckCircle2 size={18} />
          </span>

          <span>
            <b>{ready}</b>
            <small>Ready for AI</small>
          </span>
        </div>

        <div>
          <span className="summary-icon selected">
            <Check size={18} />
          </span>

          <span>
            <b>{selected.length}</b>
            <small>Selected</small>
          </span>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.docx,.txt"
        hidden
        onChange={(e) => uploadFile(e.target.files?.[0])}
      />

      <section className="surface-card file-browser">
        <div className="browser-toolbar">
          <div>
            <h2>{isLibrary ? "Browse your library" : "All uploaded files"}</h2>

            <span>
              {documents.length}{" "}
              {documents.length === 1 ? "document" : "documents"}
            </span>
          </div>

          <label className="search-box">
            <Search size={16} />

            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search documents..."
            />

            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </label>
        </div>

        {documents.length ? (
          <div className="file-grid">
            {documents.map((doc) => (
              <DocumentTile
                key={doc._id}
                doc={doc}
                selected={selected.includes(String(doc._id))}
                selectable={isLibrary}
                toggleDocument={toggleDocument}
                deleteDocument={deleteDocument}
              />
            ))}
          </div>
        ) : (
          <div className="empty-library">
            <div>
              <FolderOpen size={28} />
            </div>

            <h3>
              {searchTerm ? "No matching documents" : "Your library is waiting"}
            </h3>

            <p>
              {searchTerm
                ? "Try a different search term."
                : "Upload your first PDF, DOCX or TXT file to get started."}
            </p>

            {!searchTerm && (
              <button
                className="welcome-action"
                onClick={() => fileRef.current?.click()}
              >
                <UploadCloud size={16} />
                Upload your first document
              </button>
            )}
          </div>
        )}
      </section>

      {isLibrary && (
        <div className="library-bottom-bar">
          <div>
            <CheckCircle2 size={17} />

            <span>
              <b>{selected.length} selected</b>
              <small>Ready documents can be used in document chat.</small>
            </span>
          </div>

          <button
            onClick={() => navigate("assistant")}
            disabled={!selected.length}
          >
            Continue to AI assistant
            <ArrowUpRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function DocumentTile({
  doc,
  selected,
  selectable,
  toggleDocument,
  deleteDocument,
}) {
  const ready = doc.status === "ready";
  const failed = doc.status === "failed";

  return (
    <article className={`document-tile ${selected ? "tile-selected" : ""}`}>
      <div className="tile-top">
        <div className={`tile-file-icon ${ready ? "ready" : ""}`}>
          <FileText size={23} />
        </div>

        <button
          className="tile-menu"
          onClick={() => deleteDocument(doc._id)}
          title="Delete document"
        >
          <MoreHorizontal size={18} />
        </button>
      </div>

      <h3 title={doc.name}>{doc.name || "Untitled document"}</h3>

      <div className="tile-meta">
        <span
          className={`file-status ${
            ready
              ? "status-ready"
              : failed
                ? "status-failed"
                : "status-processing"
          }`}
        >
          <i />
          {ready ? "Ready" : failed ? "Failed" : "Processing"}
        </span>

        {doc.chunkCount != null && <span>{doc.chunkCount} sections</span>}
      </div>

      <div className="tile-bottom">
        {selectable ? (
          <label className={`select-file ${!ready ? "disabled" : ""}`}>
            <input
              type="checkbox"
              checked={selected}
              disabled={!ready}
              onChange={(e) => toggleDocument(doc._id, e.target.checked)}
            />

            <span>{selected ? "Selected" : "Use in chat"}</span>
          </label>
        ) : (
          <span className="tile-type">DOCUMENT</span>
        )}

        <span className="tile-date">
          {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : ""}
        </span>
      </div>
    </article>
  );
}

function AssistantPage({
  messages,
  question,
  setQuestion,
  ask,
  busy,
  chatMode,
  setChatMode,
  selected,
  documents,
  fileRef,
  uploading,
  uploadFile,
  toggleDocument,
  endRef,
  newChat,
  navigate,
}) {
  // This ref belongs to AssistantPage.
  // It fixes the previous textareaRef undefined error.
  const textareaRef = useRef(null);

  const readyDocs = documents.filter((doc) => doc.status === "ready");

  const selectedDocs = readyDocs.filter((doc) =>
    selected.includes(String(doc._id)),
  );

  function switchMode(mode) {
    if (mode === chatMode) return;

    if (messages.length) {
      newChat(mode);
    } else {
      setChatMode(mode);
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];

    if (!file) return;

    uploadFile(file);
  }

  return (
    <div className="assistant-page">
      <div className="assistant-heading">
        <div>
          <div className="page-eyebrow">
            <Sparkles size={14} />
            YOUR AI COMPANION
          </div>

          <h1>
            AI assistant<em>.</em>
          </h1>

          <p>A thoughtful space to ask, explore and understand.</p>
        </div>

        <button
          className="new-session-button"
          onClick={() => newChat(chatMode)}
        >
          <Plus size={16} />
          New chat
        </button>
      </div>

      <div className="assistant-layout">
        <section className="assistant-chat surface-card">
          <div className="assistant-chat-top">
            <div className="assistant-identity">
              <div className="assistant-avatar">
                <Sparkles size={19} />
              </div>

              <div>
                <b>DocuMind AI</b>
                <span>
                  <i />
                  Ready to assist
                </span>
              </div>
            </div>

            <div className="mode-control">
              <button
                className={chatMode === "general" ? "mode-active" : ""}
                onClick={() => switchMode("general")}
              >
                <Globe2 size={14} />
                General
              </button>

              <button
                className={chatMode === "document" ? "mode-active" : ""}
                onClick={() => switchMode("document")}
              >
                <BookOpen size={14} />
                Documents
              </button>
            </div>
          </div>

          <div className="chat-context">
            {chatMode === "general" ? (
              <>
                <Globe2 size={14} />

                <span>
                  General mode <b>·</b> Ask about any topic. Your documents are
                  not consulted.
                </span>
              </>
            ) : (
              <>
                <BookOpen size={14} />

                <span>
                  Document mode <b>·</b> Answers are grounded in your selected
                  documents.
                </span>
              </>
            )}
          </div>

          <div className="assistant-messages">
            {messages.length === 0 ? (
              <div className="assistant-empty">
                <div className="assistant-empty-art">
                  <div className="empty-ring ring-a" />
                  <div className="empty-ring ring-b" />

                  <div className="empty-core">
                    <Sparkles size={30} />
                  </div>

                  <span className="floating-spark spark-a">
                    <Sparkles size={16} />
                  </span>

                  <span className="floating-spark spark-b">
                    <BookOpen size={17} />
                  </span>
                </div>

                <span className="assistant-welcome-label">
                  A NEW CONVERSATION
                </span>

                <h2>What’s on your mind?</h2>

                <p>
                  {chatMode === "general"
                    ? "Ask a question, explore an idea or get help thinking through something."
                    : "Ask about your selected documents and discover what they contain."}
                </p>

                <div className="prompt-suggestions">
                  {SUGGESTIONS.map(({ icon: Icon, title, prompt }) => (
                    <button
                      key={title}
                      onClick={() => {
                        setQuestion(prompt);
                        textareaRef.current?.focus();
                      }}
                    >
                      <Icon size={16} />
                      <span>{title}</span>
                      <ArrowUpRight size={14} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="message-stack">
                {messages.map((message, index) => (
                  <MessageBubble key={message._id || index} message={message} />
                ))}

                {busy && (
                  <div className="assistant-thinking">
                    <div className="thinking-avatar">
                      <Sparkles size={16} />
                    </div>

                    <div>
                      <b>DocuMind is thinking</b>

                      <span className="thinking-dots">
                        <i />
                        <i />
                        <i />
                      </span>
                    </div>
                  </div>
                )}

                <div ref={endRef} />
              </div>
            )}
          </div>

          <form className="message-composer" onSubmit={ask}>
            <textarea
              ref={textareaRef}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={
                chatMode === "general"
                  ? "Message DocuMind AI..."
                  : "Ask something about your documents..."
              }
              rows={2}
            />

            <div className="composer-bottom">
              <div className="composer-left-actions">
                <span className="composer-mode-label">
                  <ShieldCheck size={13} />

                  {chatMode === "general"
                    ? "General AI conversation"
                    : `${selectedDocs.length} selected document${
                        selectedDocs.length === 1 ? "" : "s"
                      }`}
                </span>

                {/* Upload is available directly inside document chat. */}
                {chatMode === "document" && (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".pdf,.docx,.txt"
                      hidden
                      onChange={handleFileChange}
                    />

                    <button
                      type="button"
                      className="composer-upload-button"
                      onClick={() => fileRef.current?.click()}
                      disabled={uploading}
                      title="Upload a document"
                    >
                      {uploading ? (
                        <span className="upload-spinner" />
                      ) : (
                        <FileUp size={15} />
                      )}

                      {uploading ? "Uploading..." : "Add document"}
                    </button>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={!question.trim() || busy}
                aria-label="Send message"
              >
                {busy ? <span className="send-spinner" /> : <Send size={17} />}
              </button>
            </div>
          </form>

          <div className="composer-disclaimer">
            DocuMind AI can make mistakes. Verify important information.
          </div>
        </section>

        <aside className="assistant-side">
          <section className="surface-card context-card">
            <div className="side-card-heading">
              <div>
                <span className="section-kicker">CHAT CONTEXT</span>

                <h3>Knowledge sources</h3>
              </div>

              <FolderOpen size={18} />
            </div>

            <p>
              {chatMode === "general"
                ? "General conversations are not restricted to your uploaded documents."
                : "Choose which ready documents DocuMind should use for this conversation."}
            </p>

            {chatMode === "document" && (
              <>
                <div className="context-count">
                  {selectedDocs.length} of {readyDocs.length} ready documents
                  selected
                </div>

                <div className="context-doc-list">
                  {readyDocs.length ? (
                    readyDocs.map((doc) => (
                      <label className="context-doc" key={doc._id}>
                        <span className="context-doc-icon">
                          <FileText size={15} />
                        </span>

                        <span>{doc.name}</span>

                        <input
                          type="checkbox"
                          checked={selected.includes(String(doc._id))}
                          onChange={(e) =>
                            toggleDocument(doc._id, e.target.checked)
                          }
                        />
                      </label>
                    ))
                  ) : (
                    <div className="context-no-docs">
                      No ready documents yet.
                    </div>
                  )}
                </div>

                <button
                  className="context-link"
                  onClick={() => navigate("library")}
                >
                  Manage document library
                  <ArrowUpRight size={14} />
                </button>
              </>
            )}
          </section>

          <section className="assistant-tip">
            <div>
              <WandSparkles size={18} />
            </div>

            <b>A little tip</b>

            <p>
              Try asking a follow-up question to explore an answer in more
              depth.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function MessageBubble({ message }) {
  const isAssistant = message.role === "assistant";

  return (
    <div
      className={`chat-message ${
        isAssistant ? "assistant-message" : "user-message"
      }`}
    >
      <div className={`chat-message-avatar ${isAssistant ? "ai" : "human"}`}>
        {isAssistant ? <Sparkles size={15} /> : <MessageCircle size={15} />}
      </div>

      <div className="chat-message-content">
        <div className="chat-message-meta">
          <b>{isAssistant ? "DocuMind AI" : "You"}</b>
        </div>

        <div className="chat-message-text">
          {isAssistant ? (
            <MarkdownContent content={message.content} />
          ) : (
            message.content
          )}
        </div>

        {isAssistant && message.sources?.length > 0 && (
          <div className="message-sources">
            <b>
              <BookOpen size={14} />
              Sources used
            </b>

            <div>
              {message.sources.map((source, index) => (
                <span
                  className="message-source-chip"
                  key={source._id || `${source.documentId}-${index}`}
                >
                  <FileText size={12} />

                  {source.documentName || "Document"}

                  {source.page ? ` · Page ${source.page}` : ""}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ToastViewport({ toasts, dismiss }) {
  return (
    <div className="toast-viewport" aria-live="polite">
      {toasts.map((toast) => (
        <div className={`toast toast-${toast.type}`} key={toast.id}>
          {toast.type === "error" ? (
            <AlertCircle size={17} />
          ) : (
            <CheckCircle2 size={17} />
          )}

          <span>{toast.message}</span>

          <button onClick={() => dismiss(toast.id)} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <BookOpen size={19} />
      </span>

      <span className="brand-name">
        DocuMind<span> AI</span>
      </span>
    </div>
  );
}

export default App;
