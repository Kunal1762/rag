import { useCallback, useEffect, useState } from 'react';
import { listDocuments, getConfig, pingHealth } from './api';
import UploadPanel from './components/UploadPanel';
import DocumentList from './components/DocumentList';
import AskPanel from './components/AskPanel';
import './App.css';

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [config, setConfig] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [waking, setWaking] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setDocuments(await listDocuments());
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    }
  }, []);

  useEffect(() => {
    // free hosting sleeps when idle: if the first call is slow, tell the visitor why
    const timer = setTimeout(() => setWaking(true), 3000);
    pingHealth()
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        setWaking(false);
      });
    getConfig().then(setConfig).catch(() => {});
    refresh();
    return () => clearTimeout(timer);
  }, [refresh]);

  const mine = documents.filter(d => !d.sample).length;
  const limitReached = config ? mine >= config.maxDocsPerSession : false;

  return (
    <main className="app">
      <header className="hero">
        <div>
          <h1>NexusRAG</h1>
          <p className="tagline">Ask questions about your documents. Every answer shows the passages it came from.</p>
        </div>
        <a className="ghlink" href="https://github.com/Kunal1762/rag" target="_blank" rel="noreferrer">GitHub</a>
      </header>

      {waking && (
        <p className="banner warn">
          The server is waking up (free hosting sleeps when idle). The first request can take up to a minute.
        </p>
      )}
      {config && (
        <p className="banner info">
          Shared demo: your uploads are private to this browser, expire after {config.sessionTtlHours} hours, and are
          limited to {config.maxDocsPerSession} documents (PDF up to {config.maxPdfPages} pages and {config.maxUploadMb} MB,
          or plain text). Sample documents are open to everyone.
        </p>
      )}
      {loadError && <p className="banner error">{loadError}</p>}

      <div className="grid">
        <section className="card">
          <h2>Documents</h2>
          <DocumentList documents={documents} onChanged={refresh} />
          <h3>Add yours</h3>
          <UploadPanel onUploaded={refresh} limitReached={limitReached} />
        </section>

        <section className="card">
          <h2>Ask a question</h2>
          <AskPanel documents={documents} />
        </section>
      </div>

      <footer>Built with Node.js, MongoDB and Gemini. Retrieval is measured, not guessed.</footer>
    </main>
  );
}