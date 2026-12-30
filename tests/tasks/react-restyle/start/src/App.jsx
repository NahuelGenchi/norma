import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LOANS,
  STATUS_LABELS,
  STATUS_OPTIONS,
  TODAY,
  addDays,
  formatDate,
  parseDay,
  statusOf,
} from './loans.js';

function initialView() {
  const requested = new URLSearchParams(window.location.search).get('state');
  if (requested === 'loading' || requested === 'empty' || requested === 'error') return requested;
  return 'ready';
}

export default function App() {
  const [viewState, setViewState] = useState(initialView);
  const [loans, setLoans] = useState(LOANS);
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [sortDir, setSortDir] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const searchRef = useRef(null);

  useEffect(() => {
    function handleKey(event) {
      if (event.key === 'Escape' && selectedId) {
        setSelectedId(null);
        return;
      }
      if (event.key === '/' && !selectedId) {
        const target = event.target;
        const tag = target && target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable)) return;
        event.preventDefault();
        if (searchRef.current) searchRef.current.focus();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedId]);

  const counts = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let returned = 0;
    for (const loan of loans) {
      const state = statusOf(loan);
      if (state === 'returned') returned += 1;
      else active += 1;
      if (state === 'overdue') overdue += 1;
    }
    return { active, overdue, returned };
  }, [loans]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = loans.filter((loan) => {
      if (status !== 'all' && statusOf(loan) !== status) return false;
      if (!needle) return true;
      return (
        loan.tool.toLowerCase().includes(needle) ||
        loan.person.toLowerCase().includes(needle) ||
        loan.id.toLowerCase().includes(needle)
      );
    });
    if (sortDir === 'asc') list.sort((a, b) => parseDay(a.due) - parseDay(b.due));
    if (sortDir === 'desc') list.sort((a, b) => parseDay(b.due) - parseDay(a.due));
    return list;
  }, [loans, status, query, sortDir]);

  const selected = selectedId ? loans.find((loan) => loan.id === selectedId) : null;

  function markReturned(id) {
    setLoans((current) => current.map((loan) => (loan.id === id ? { ...loan, returnedOn: TODAY } : loan)));
  }

  function extendLoan(id) {
    setLoans((current) =>
      current.map((loan) => (loan.id === id && !loan.returnedOn ? { ...loan, due: addDays(loan.due, 7) } : loan)),
    );
  }

  function clearFilters() {
    setStatus('all');
    setQuery('');
  }

  return (
    <div className="app">
      <header className="hero">
        <span className="eyebrow">Community tool library</span>
        <h1>Loans</h1>
        <p className="hero-sub">Today is May 14, 2025. Tools out with members of the Larkspur Tool Library.</p>
      </header>

      <main className="page">
        {viewState === 'loading' && (
          <section className="state-panel">
            <span className="eyebrow">Please wait</span>
            <h2>Loading loans…</h2>
            <p>Fetching the latest list from the front desk.</p>
          </section>
        )}

        {viewState === 'empty' && (
          <section className="state-panel">
            <span className="eyebrow">Nothing to show</span>
            <h2>No loans right now</h2>
            <p>When a member borrows a tool, it will appear here.</p>
          </section>
        )}

        {viewState === 'error' && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="eyebrow">Something went wrong</span>
            <h2>We couldn&apos;t load the loans</h2>
            <p>The front desk list is not answering. Please try again.</p>
            <button type="button" className="btn" onClick={() => setViewState('ready')}>
              Try again
            </button>
          </section>
        )}

        {viewState === 'ready' && (
          <>
            <section className="stats-section" aria-labelledby="stats-title">
              <div className="section-head">
                <span className="eyebrow">Today at a glance</span>
                <h2 id="stats-title">At a glance</h2>
              </div>
              <div className="stats">
                <div className="stat-card" onClick={() => setStatus('all')}>
                  <span className="stat-icon" aria-hidden="true">🧰</span>
                  <span className="stat-number">{counts.active}</span>
                  <span className="stat-label">Out right now</span>
                </div>
                <div className="stat-card" onClick={() => setStatus('overdue')}>
                  <span className="stat-icon" aria-hidden="true">⏰</span>
                  <span className="stat-number">{counts.overdue}</span>
                  <span className="stat-label">Overdue</span>
                </div>
                <div className="stat-card" onClick={() => setStatus('returned')}>
                  <span className="stat-icon" aria-hidden="true">✅</span>
                  <span className="stat-number">{counts.returned}</span>
                  <span className="stat-label">Returned</span>
                </div>
              </div>
            </section>

            <section aria-labelledby="loans-title">
              <div className="section-head">
                <span className="eyebrow">All loans</span>
                <h2 id="loans-title">Borrowed tools</h2>
              </div>

              <div className="toolbar">
                <div className="field field--search">
                  <label className="field-label" htmlFor="loan-search">
                    Search
                  </label>
                  <input
                    ref={searchRef}
                    id="loan-search"
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search tools or people"
                    aria-label="Search loans"
                  />
                </div>

                <div className="field">
                  <span className="field-label" id="status-label">
                    Status
                  </span>
                  <div className="status-group" role="group" aria-labelledby="status-label">
                    {STATUS_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={status === option.value ? 'chip chip--active' : 'chip'}
                        aria-pressed={status === option.value}
                        onClick={() => setStatus(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button type="button" className="sort-button" aria-pressed={sortDir !== null} onClick={() => setSortDir(sortDir === 'asc' ? 'desc' : 'asc')}>
                  Sort by due date <span aria-hidden="true">{sortDir === 'asc' ? '↑' : sortDir === 'desc' ? '↓' : '↕'}</span>
                </button>
              </div>

              {visible.length === 0 ? (
                <div className="no-matches">
                  <span className="eyebrow">Nothing found</span>
                  <h3>No loans match your search</h3>
                  <p>Try a different name or clear the filters.</p>
                  <button type="button" className="btn" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              ) : (
                <ul className="loan-list" aria-label="Loans">
                  {visible.map((loan) => {
                    const state = statusOf(loan);
                    return (
                      <li key={loan.id} className="loan-card">
                        <div className="loan-main">
                          <h3 className="loan-tool">{loan.tool}</h3>
                          <p className="loan-person">{loan.person}</p>
                        </div>
                        <div className="loan-meta">
                          <span className={`badge badge--${state}`}>{STATUS_LABELS[state]}</span>
                          <p className="loan-due">
                            {state === 'returned' ? `Returned ${formatDate(loan.returnedOn)}` : `Due ${formatDate(loan.due)}`}
                          </p>
                        </div>
                        <div className="loan-actions">
                          {state !== 'returned' && (
                            <>
                              <button type="button" className="btn" onClick={() => markReturned(loan.id)}>
                                Mark returned
                              </button>
                              <button type="button" className="btn" onClick={() => extendLoan(loan.id)}>
                                Extend 1 week
                              </button>
                            </>
                          )}
                          <button type="button" className="btn btn--ghost" onClick={() => setSelectedId(loan.id)}>
                            Details
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </main>

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelectedId(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="eyebrow">Loan details</span>
            <h2 id="dialog-title">{selected.tool}</h2>
            <dl className="detail-list">
              <div>
                <dt>Borrower</dt>
                <dd>{selected.person}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{STATUS_LABELS[statusOf(selected)]}</dd>
              </div>
              <div>
                <dt>{selected.returnedOn ? 'Returned' : 'Due date'}</dt>
                <dd>{formatDate(selected.returnedOn || selected.due)}</dd>
              </div>
              <div>
                <dt>Loan number</dt>
                <dd>{selected.id}</dd>
              </div>
            </dl>
            <p className="modal-note">Questions about this loan? Give the front desk loan number {selected.id}.</p>
            <button type="button" className="btn" onClick={() => setSelectedId(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
