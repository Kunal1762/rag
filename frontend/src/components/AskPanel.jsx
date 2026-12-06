import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { askQuestion } from '../api';

const SUGGESTIONS = [
  'How does NexusRAG stop made-up answers?',
  'What did the chunk size experiment find?',
  'What is slow start in TCP congestion control?',
  'Which techniques reduce overfitting in neural networks?',
];

export default function AskPanel({ documents }) {
  const [question, setQuestion] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  // if the selected document was deleted, fall back to "all documents"
  const selectedId = documents.some(d => d._id === documentId) ? documentId : '';

  async function ask(q) {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      setResult(await askQuestion(q, selectedId));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    ask(question);
  }

  function pickSuggestion(q) {
    setQuestion(q);
    ask(q);
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>Search in</label>
      <select value={selectedId} onChange={e => setDocumentId(e.target.value)}>
        <option value="">All documents</option>
        {documents.map(d => (
          <option key={d._id} value={d._id}>{d.title}{d.sample ? ' (sample)' : ''}</option>
        ))}
      </select>

      {!result && !loading && (
        <div className="chips">
          {SUGGESTIONS.map(s => (
            <button type="button" key={s} className="chip" onClick={() => pickSuggestion(s)}>{s}</button>
          ))}
        </div>
      )}

      <label>Question</label>
      <textarea value={question} onChange={e => setQuestion(e.target.value)} />

      <button type="submit" disabled={loading}>{loading ? 'Thinking…' : 'Ask'}</button>

      {error && <p className="error">{error}</p>}

      {result && (
        <>
          <h3>Answer</h3>
          <div className="answer">
            <ReactMarkdown>{result.answer}</ReactMarkdown>
          </div>

          {result.sources.length > 0 && (
            <>
              <h3>Sources</h3>
              {result.sources.map((s, i) => (
                <details className="source" key={i}>
                  <summary>
                    <span className="src-title">{s.documentTitle}</span>
                    {s.pageStart && (
                      <span className="pill">p. {s.pageStart}{s.pageEnd !== s.pageStart ? `–${s.pageEnd}` : ''}</span>
                    )}
                    <span className="pill">score {s.score.toFixed(2)}</span>
                  </summary>
                  <p>{s.text}</p>
                </details>
              ))}
            </>
          )}
        </>
      )}
    </form>
  );
}