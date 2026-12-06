import { useState } from 'react';
import { deleteDocument } from '../api';

export default function DocumentList({ documents, onChanged }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  // yours first, samples after (the sort is stable, so newest stays first within each group)
  const ordered = [...documents].sort((a, b) => Number(a.sample) - Number(b.sample));

  async function handleDelete(doc) {
    if (!window.confirm(`Delete "${doc.title}"?`)) return;
    setBusyId(doc._id);
    try {
      await deleteDocument(doc._id);
      setError('');
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  if (documents.length === 0) return <p className="muted">No documents yet.</p>;

  return (
    <>
      {error && <p className="error">{error}</p>}
      <ul className="doc-list">
        {ordered.map(doc => (
          <li key={doc._id}>
            <div>
              <strong>{doc.title}</strong>
              {doc.sample && <span className="badge">Sample</span>}
              <div className="muted">
                {doc.chunkCount} chunks{doc.source?.pages ? ` · ${doc.source.pages} pages` : ''}
              </div>
            </div>
            {!doc.sample && (
              <button className="danger" disabled={busyId === doc._id} onClick={() => handleDelete(doc)}>
                {busyId === doc._id ? 'Deleting…' : 'Delete'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}