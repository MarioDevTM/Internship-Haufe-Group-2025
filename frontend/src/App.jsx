import React, { useState, useEffect } from 'react';
import './index.css';
import { DiffView } from '@git-diff-view/react';

// --- Loading Spinner Component ---
const LoadingSpinner = () => (
    <div className="loading-overlay">
        <div className="spinner"></div>
        <p>AI is thinking...</p>
        <span>(This can take a moment for large reviews)</span>
    </div>
);

// --- Theme Toggle Component ---
const ThemeToggle = ({ theme, onToggle }) => (
    <button onClick={onToggle} className="theme-toggle">
        {theme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode'}
    </button>
);

// --- Mode Switcher Component ---
const ModeSwitcher = ({ mode, onModeChange }) => (
    <div className="mode-switcher">
        <button
            className={mode === 'pr' ? 'active' : ''}
            onClick={() => onModeChange('pr')}
        >
            Review GitHub PR
        </button>
        <button
            className={mode === 'snippet' ? 'active' : ''}
            onClick={() => onModeChange('snippet')}
        >
            Review/Refactor Snippet
        </button>
        <button
            className={mode === 'history' ? 'active' : ''}
            onClick={() => onModeChange('history')}
        >
            Review History
        </button>
    </div>
);

// --- PR Input Box ---
const PRInputBox = ({ onReview, loading }) => {
    const [prUrl, setPrUrl] = useState('');

    return (
        <div className="welcome-box">
            <h2>Review a GitHub Pull Request</h2>
            <p>Paste the full URL of a public GitHub PR to review all its changes.</p>
            <input
                type="text"
                className="pr-url-input"
                value={prUrl}
                onChange={(e) => setPrUrl(e.target.value)}
                placeholder="e.g., https://github.com/user/repo/pull/123"
            />
            <button onClick={() => onReview(prUrl)} disabled={loading || !prUrl} className="welcome-button">
                Review PR
            </button>
        </div>
    );
};

// --- Code Input Box (Updated for Refactor) ---
const CodeInputBox = ({ onReview, onRefactor, loading }) => {
    const [code, setCode] = useState('');
    const [filename, setFilename] = useState('example.js');

    return (
        <div className="code-input-box">
            <h2>Review or Refactor a Code Snippet</h2>
            <p>Paste code, provide a filename, and choose an action.</p>

            <label htmlFor="filename">Filename:</label>
            <input
                type="text"
                id="filename"
                className="filename-input"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                placeholder="e.g., myComponent.jsx, utils.py"
            />

            <label htmlFor="code-snippet">Code Snippet:</label>
            <textarea
                id="code-snippet"
                className="code-textarea"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Paste your code here..."
                rows={15}
            />
            <div className="snippet-actions">
                <button onClick={() => onReview(code, filename)} disabled={loading || !code || !filename} className="snippet-review-button">
                    Review Snippet
                </button>
                <button onClick={() => onRefactor(code, filename)} disabled={loading || !code || !filename} className="snippet-refactor-button">
                    Refactor Code
                </button>
            </div>
        </div>
    );
};

// --- NEW: Refactor Result Display (FIXED) ---
const RefactorResult = ({ result, onClear }) => (
    <div className="refactor-result">
        <button onClick={onClear} className="start-new-review-button">
            Start New Review
        </button>
        <h2>AI Refactor Results</h2>

        <div className="mentor-feedback">
            <h3>🤖 AI Refactor Explanation</h3>
            {/* --- FIX: Add guard for result.explanation --- */}
            {result.explanation ? (
                <div dangerouslySetInnerHTML={{ __html: result.explanation.replace(/•/g, '<li>') }} />
            ) : (
                <p>No explanation was provided.</p>
            )}
        </div>

        <div className="code-comparison">
            <div className="code-box">
                <h3>Original Code</h3>
                {/* --- FIX: Add guard for originalCode --- */}
                <pre>{result.originalCode || 'No original code found.'}</pre>
            </div>
            <div className="code-box">
                <h3>Refactored Code</h3>
                {/* --- FIX: Add guard for refactoredCode --- */}
                <pre>{result.refactoredCode || 'No refactored code was generated.'}</pre>
            </div>
        </div>
    </div>
);

// --- NEW: History Dashboard ---
const HistoryDashboard = ({ history, onClear }) => (
    <div className="history-dashboard">
        <div className="history-header">
            <h2>Review History</h2>
            <button onClick={onClear} className="clear-history-button">
                Clear History
            </button>
        </div>
        {history.length === 0 ? (
            <p>No reviews found. Run a PR or Snippet review to see your history.</p>
        ) : (
            <ul className="history-list">
                {history.map(item => (
                    <li key={item.id} className="history-item">
                        <span className={`history-score ${item.score.charAt(0)}`}>{item.score}</span>
                        <div className="history-details">
                            <strong>{item.reviewType === 'pr' ? item.target : 'Code Snippet'}</strong>
                            <small>{new Date(item.id).toLocaleString()}</small>
                        </div>
                        <span className="history-issues">{item.issues} issues</span>
                    </li>
                ))}
            </ul>
        )}
    </div>
);


// --- Helper Components ---
const getSeverityIcon = (severity) => {
    if (severity === 'error') return '🚫';
    if (severity === 'warning') return '⚠️';
    return '💡';
};

const SuggestedFix = ({ ...props }) => {
    const [applied, setApplied] = useState(false);
    return (
        <div className="suggested-fix">
            <pre className="fix-code">{props.suggestedFix}</pre>
            {!applied ? (
                <button onClick={() => setApplied(true)} className="apply-fix-button">
                    Apply Fix (Simulated)
                </button>
            ) : (
                <span className="fix-applied">✓ Applied</span>
            )}
        </div>
    );
};

const ReviewSummary = ({ files }) => {
    let totalComments = 0;
    const commentCounts = { error: 0, warning: 0, info: 0 };
    let suggestedFixes = 0;
    let averageScore = 'N/A';
    let keyTakeaway = 'No key takeaways.';

    if (files.length > 0) {
        let scoreSum = 0;
        let scoreCount = 0;
        keyTakeaway = files[0].review?.keyTakeaway || "Review complete.";

        files.forEach(file => {
            if (file.type === 'deleted') return;
            const review = file.review;
            if (!review) return;

            if (review.comments) {
                review.comments.forEach(comment => {
                    commentCounts[comment.severity] = (commentCounts[comment.severity] || 0) + 1;
                    totalComments++;
                    if (comment.suggestedFix) suggestedFixes++;
                });
            }

            if (review.codeHealthScore) {
                const scoreMap = { 'A+': 95, 'A': 90, 'A-': 87, 'B+': 83, 'B': 80, 'B-': 77, 'C+': 73, 'C': 70, 'C-': 67, 'D': 60, 'F': 50 };
                const reverseScoreMap = { 95: 'A+', 90: 'A', 87: 'A-', 83: 'B+', 80: 'B', 77: 'B-', 73: 'C+', 70: 'C', 67: 'C-', 60: 'D', 50: 'F' };

                if (scoreMap[review.codeHealthScore]) {
                    scoreSum += scoreMap[review.codeHealthScore];
                    scoreCount++;
                }

                if(scoreCount > 0) {
                    const avg = scoreSum / scoreCount;
                    const closest = Object.keys(reverseScoreMap).reduce((prev, curr) =>
                        (Math.abs(curr - avg) < Math.abs(prev - avg) ? curr : prev)
                    );
                    averageScore = reverseScoreMap[closest];
                }
            }
        });
    }

    if (files.length === 0 || (totalComments === 0 && !files.some(f => f.review?.codeHealthScore))) {
        return null;
    }

    return (
        <div className="review-summary">
            <div className="summary-grid">
                <div className="summary-item score">
                    <h3><span className="summary-icon">🩺</span>Code Health Score</h3>
                    <div className="summary-count score-grade">{averageScore}</div>
                    <div className="summary-breakdown key-takeaway">
                        {keyTakeaway}
                    </div>
                </div>

                <div className="summary-item">
                    <h3><span className="summary-icon">🐞</span>Issues Found</h3>
                    <div className="summary-count">{totalComments}</div>
                    <div className="summary-breakdown">
                        {commentCounts.error > 0 && (
                            <div className="summary-severity error">
                                <span className="severity-icon">{getSeverityIcon('error')}</span>
                                <span className="severity-label">Errors:</span>
                                <span className="severity-count">{commentCounts.error}</span>
                            </div>
                        )}
                        {commentCounts.warning > 0 && (
                            <div className="summary-severity warning">
                                <span className="severity-icon">{getSeverityIcon('warning')}</span>
                                <span className="severity-label">Warnings:</span>
                                <span className="severity-count">{commentCounts.warning}</span>
                            </div>
                        )}
                        {commentCounts.info > 0 && (
                            <div className="summary-severity info">
                                <span className="severity-icon">{getSeverityIcon('info')}</span>
                                <span className="severity-label">Info:</span>
                                <span className="severity-count">{commentCounts.info}</span>
                            </div>
                        )}
                    </div>
                </div>

                <div className="summary-item">
                    <h3><span className="summary-icon">🛠️</span>Suggested Fixes</h3>
                    <div className="summary-count">{suggestedFixes}</div>
                </div>
            </div>
        </div>
    );
};

const MentorFeedback = ({ feedback }) => {
    const [copied, setCopied] = useState(false);

    const copyToClipboard = () => {
        navigator.clipboard.writeText(feedback);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="mentor-feedback">
            <div className="mentor-header">
                <h3>🧠 AI Mentor's Feedback</h3>
                <button onClick={copyToClipboard} className="copy-button">
                    {copied ? '✅ Copied!' : '📋 Copy'}
                </button>
            </div>
            <p>{feedback}</p>
        </div>
    );
};

const EducationalLinks = ({ links }) => (
    <div className="educational-links">
        <h3>🎓 Further Reading</h3>
        <ul>
            {links.map((link, index) => (
                <li key={index}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {link.topic}
                    </a>
                </li>
            ))}
        </ul>
    </div>
);

// --- Token Usage Component ---
const TokenUsage = ({ tokenUsage, onReset }) => {
    const [isExpanded, setIsExpanded] = useState(false);

    if (!tokenUsage || !tokenUsage.total) {
        return null;
    }

    return (
        <div className="token-usage">
            <div className="token-usage-header" onClick={() => setIsExpanded(!isExpanded)}>
                <h3>{isExpanded ? '▼' : '▶'} Token Usage Statistics</h3>
            </div>
            {isExpanded && (
                <div className="token-usage-body">
                    <div className="token-stats">
                        <div className="token-stat">
                            <span className="token-label">Total Tokens Used:</span>
                            <span className="token-value">{tokenUsage.total.toLocaleString()}</span>
                        </div>

                        {Object.entries(tokenUsage.byModel).map(([model, count]) => (
                            <div className="token-stat" key={model}>
                                <span className="token-label">Model ({model}):</span>
                                <span className="token-value">{count.toLocaleString()}</span>
                            </div>
                        ))}

                        <div className="token-stat">
                            <span className="token-label">Last Reset:</span>
                            <span className="token-value">{new Date(tokenUsage.lastReset).toLocaleString()}</span>
                        </div>
                    </div>

                    <button className="reset-tokens-button" onClick={onReset}>
                        Reset Token Usage
                    </button>
                </div>
            )}
        </div>
    );
};

// --- Main App Component ---
function App() {
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [message, setMessage] = useState('');
    const [expandedFiles, setExpandedFiles] = useState({});
    const [resolvedComments, setResolvedComments] = useState({});
    const [tokenUsage, setTokenUsage] = useState(null);
    const [theme, setTheme] = useState('dark');
    const [mode, setMode] = useState('pr'); // pr, snippet, history
    const [refactorResult, setRefactorResult] = useState(null);
    const [reviewHistory, setReviewHistory] = useState(() => {
        return JSON.parse(localStorage.getItem('reviewHistory') || '[]');
    });

    useEffect(() => {
        document.body.className = theme;
    }, [theme]);

    const toggleTheme = () => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    };

    const clearState = () => {
        setLoading(true);
        setError(null);
        setMessage('');
        setFiles([]);
        setRefactorResult(null);
        setExpandedFiles({});
        setResolvedComments({});
    };

    const saveToHistory = (data, reviewType, target) => {
        const score = data.files[0]?.review?.codeHealthScore || 'N/A';
        const issues = data.files.reduce((acc, f) => acc + (f.review?.comments?.length || 0), 0);

        const newReview = {
            id: new Date().toISOString(),
            reviewType,
            target,
            score,
            issues,
        };

        const updatedHistory = [newReview, ...reviewHistory];
        setReviewHistory(updatedHistory);
        localStorage.setItem('reviewHistory', JSON.stringify(updatedHistory));
    };

    const handleApiResponse = (data, reviewType, target) => {
        if (data.message) setMessage(data.message);
        const reviewedFiles = data.files || [];
        const newExpandedState = {};
        reviewedFiles.forEach(file => { newExpandedState[file.newPath] = true; });
        setFiles(reviewedFiles);
        setExpandedFiles(newExpandedState);
        if (data.tokenUsage) setTokenUsage(data.tokenUsage);

        if (reviewedFiles.length > 0) {
            saveToHistory(data, reviewType, target);
        }
    };

    const handlePRReview = async (prUrl) => {
        clearState();
        try {
            const response = await fetch('/api/review', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prUrl }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.details || data.error || 'Failed to fetch review');
            handleApiResponse(data, 'pr', prUrl);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSnippetReview = async (code, filename) => {
        clearState();
        try {
            const response = await fetch('/api/review-snippet', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, filename }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.details || data.error || 'Failed to fetch review');
            handleApiResponse(data, 'snippet', filename);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleRefactor = async (code, filename) => {
        clearState();
        try {
            const response = await fetch('/api/refactor', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, filename }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.details || data.error || 'Failed to refactor');
            setRefactorResult(data);
            if (data.tokenUsage) setTokenUsage(data.tokenUsage);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const clearHistory = () => {
        setReviewHistory([]);
        localStorage.removeItem('reviewHistory');
    };

    const toggleCommentResolved = (filePath, commentIndex) => {
        const commentKey = `${filePath}-${commentIndex}`;
        setResolvedComments(prev => ({
            ...prev,
            [commentKey]: !prev[commentKey]
        }));
    };

    const isCommentResolved = (filePath, commentIndex) => {
        const commentKey = `${filePath}-${commentIndex}`;
        return resolvedComments[commentKey] || false;
    };

    const getSeverityClass = (severity) => {
        if (severity === 'error') return 'comment-error';
        if (severity === 'warning') return 'comment-warning';
        return 'comment-info';
    };

    const resetAppView = () => {
        setFiles([]);
        setMessage('');
        setRefactorResult(null);
    };

    const renderMainContent = () => {
        if (loading) return <LoadingSpinner />;
        if (error) return <div className="error-box"><strong>Error:</strong> {error}</div>;

        if (mode === 'history') {
            return <HistoryDashboard history={reviewHistory} onClear={clearHistory} />;
        }

        if (refactorResult) {
            return <RefactorResult result={refactorResult} onClear={resetAppView} />;
        }

        if (files.length > 0) {
            return (
                <>
                    <button onClick={resetAppView} className="start-new-review-button">
                        Start New Review
                    </button>

                    <ReviewSummary files={files} />

                    <TokenUsage tokenUsage={tokenUsage} onReset={() => {}} />

                    <div className="diff-container">
                        {files.map((file) => (
                            <div key={file.newPath} className="file-diff">
                                <div className="file-header" onClick={() => setExpandedFiles(p => ({...p, [file.newPath]: !p[file.newPath]}))}>
                                    <h2>
                    <span className={`expand-toggle ${expandedFiles[file.newPath] ? 'expanded' : 'collapsed'}`}>
                      {expandedFiles[file.newPath] ? '▼' : '▶'}
                    </span>
                                        {file.newPath}
                                        <span className="file-score-badge">{file.review?.codeHealthScore}</span>
                                    </h2>
                                    <div className="file-summary">
                                        {file.review?.comments?.length || 0} issues
                                    </div>
                                </div>
                                {expandedFiles[file.newPath] && (
                                    <>
                                        {file.review?.overallFeedback && (
                                            <MentorFeedback feedback={file.review.overallFeedback} />
                                        )}

                                        {file.review?.educationalLinks && file.review.educationalLinks.length > 0 && (
                                            <EducationalLinks links={file.review.educationalLinks} />
                                        )}

                                        {file.review?.documentationSuggestions && file.review.documentationSuggestions.length > 0 && (
                                            <div className="documentation-suggestions">
                                                <h3>Documentation Suggestions:</h3>
                                                <ul>
                                                    {file.review.documentationSuggestions.map((suggestion, index) => (
                                                        <li key={index}>{suggestion}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {file.hunks && file.hunks.length > 0 && (
                                            <DiffView hunks={file.hunks} oldPath={file.oldPath} newPath={file.newPath}>
                                                {(hunks) =>
                                                    (hunks || []).map((hunk) => (
                                                        <React.Fragment key={hunk.key}>
                                                            {(hunk.lines || []).map((line) => (
                                                                <div key={line.key} className={`diff-line ${line.type}`}>
                                                                    <span className="line-number old">{line.oldLineNumber}</span>
                                                                    <span className="line-number new">{line.newLineNumber}</span>
                                                                    <span className="line-prefix">{line.prefix}</span>
                                                                    <span className="line-content">{line.content}</span>
                                                                </div>
                                                            ))}
                                                            {file.review?.comments &&
                                                                file.review.comments.map((comment, index) => {
                                                                    if (
                                                                        comment.lineNumber >= hunk.newStart &&
                                                                        comment.lineNumber <= hunk.newStart + hunk.newLines
                                                                    ) {
                                                                        return (
                                                                            <div
                                                                                key={index}
                                                                                className={`comment-line ${getSeverityClass(comment.severity)} ${
                                                                                    isCommentResolved(file.newPath, index) ? 'resolved' : ''
                                                                                }`}
                                                                            >
                                                                                <span className="line-number old"></span>
                                                                                <span className="line-number new">
                                          {comment.lineNumber}
                                        </span>
                                                                                <span className="line-prefix">
                                          {isCommentResolved(file.newPath, index) ? '✅' : getSeverityIcon(comment.severity)}
                                        </span>
                                                                                <span className="line-content">
                                          <div className="comment-header">
                                            <strong>[{comment.severity.toUpperCase()}]:</strong>{' '}
                                              {comment.comment}
                                              <button
                                                  className="resolve-button"
                                                  onClick={(e) => {
                                                      e.stopPropagation();
                                                      toggleCommentResolved(file.newPath, index);
                                                  }}
                                              >
                                              {isCommentResolved(file.newPath, index) ? 'Unresolve' : 'Resolve'}
                                            </button>
                                          </div>
                                                                                    {comment.suggestedFix && !isCommentResolved(file.newPath, index) && (
                                                                                        <SuggestedFix
                                                                                            filePath={file.newPath}
                                                                                            lineNumber={comment.lineNumber}
                                                                                            suggestedFix={comment.suggestedFix}
                                                                                        />
                                                                                    )}
                                        </span>
                                                                            </div>
                                                                        );
                                                                    }
                                                                    return null;
                                                                })}
                                                        </React.Fragment>
                                                    ))
                                                }
                                            </DiffView>
                                        )}
                                    </>
                                )}
                            </div>
                        ))}
                    </div>
                </>
            );
        }

        if (message) return <div className="message-box">{message}</div>;

        // Show welcome/input boxes if no results
        if (mode === 'pr') {
            return <PRInputBox onReview={handlePRReview} loading={loading} />;
        }

        if (mode === 'snippet') {
            return <CodeInputBox onReview={handleSnippetReview} onRefactor={handleRefactor} loading={loading} />;
        }
    };

    return (
        <div className={`container ${theme}`}>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />

            <main>
                <h1><span className="header-icon">🤖</span> AI Code Review Assistant</h1>

                <ModeSwitcher mode={mode} onModeChange={setMode} />

                {renderMainContent()}
            </main>
        </div>
    );
}

export default App;