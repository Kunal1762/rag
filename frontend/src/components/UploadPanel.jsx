import { useState } from 'react';
import { createDocument, uploadPdf } from '../api';

const MAX_CHARS = 100000;
const isPdf = f => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name));

export default function UploadPanel({ onUploaded,limitReached }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [pdf, setPdf] = useState(null);
  const [fileKey, setFileKey] = useState(0); // changing the key resets the file input
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }

  async function handleFile(e) {
    const file = e.target.files[0];
    if (!file) { setPdf(null); return; }
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    if (isPdf(file)) {
      setPdf(file);
      setText('');
    } else {
      setPdf(null);
      setText(await file.text()); // plain text is read in the browser
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const result = pdf ? await uploadPdf(pdf, title) : await createDocument(title, text);
      setMessage({ type: 'ok', text: `Added. ${result.chunksCreated} chunks created.` });
      setTitle('');
      setText('');
      setPdf(null);
      setFileKey(k => k + 1);
      onUploaded();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>Title</label>
      <input type="text" value={title} onChange={e => setTitle(e.target.value)} />

      <label>Choose a PDF or .txt file, or paste text</label>
      <input key={fileKey} type="file" accept=".pdf,.txt,application/pdf,text/plain" onChange={handleFile} />
      <textarea
        value={text}
        disabled={!!pdf}
        placeholder={pdf ? `PDF selected: ${pdf.name}` : ''}
        onChange={e => setText(e.target.value)}
      />
      {!pdf && <div className="muted">{text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters</div>}

      <button type="submit" disabled={loading || limitReached}>{loading ? 'Indexing…' : 'Add document'}</button>
{limitReached && <p className="muted">Document limit reached. Delete one of yours to add another.</p>}
      {loading && <p className="muted">Embedding every chunk, this can take up to a minute for a long PDF.</p>}
      {message && <p className={message.type}>{message.text}</p>}
    </form>
  );
}