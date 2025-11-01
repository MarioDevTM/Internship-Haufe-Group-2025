import express from 'express';
import { exec } from 'child_process';
import { promisify } from 'util';
import { Ollama } from 'ollama';
import gitDiffParser from 'gitdiff-parser';
import cors from 'cors';

// Simple in-memory token usage tracking
const tokenUsage = {
  total: 0,
  byModel: {},
  byFile: {},
  lastReset: new Date().toISOString(),
};

const app = express();
const port = 3001;
const execAsync = promisify(exec);

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });
const OLLAMA_MODEL = 'codellama:7b-instruct';

// Middleware
app.use(cors());
app.use(express.json());

// --- PROMPT TEMPLATES ---

const getBasePrompt = () => `
  You are an expert code reviewer and a helpful, constructive mentor.
  Your goal is to provide feedback that is encouraging, insightful, and actionable.
  You MUST explain *why* something is an issue and provide clear, actionable advice.

  Provide your feedback in a structured JSON format.
  The JSON output MUST be an object with these keys:
  
  1. "overallFeedback": A high-level, mentor-style summary (2-3 sentences).
     Be constructive and encouraging. Explain the *most important* issues and their impact.
  
  2. "codeHealthScore": A "grade" (e.g., "A+", "B-", "C") based on the code's
     quality, maintainability, and issues.

  3. "keyTakeaway": A single, concise sentence highlighting the most
     important piece of feedback (e.g., "Good logic, but be mindful of error handling.").
  
  4. "comments": An array of line-by-line issues. Each object must have:
     a. "lineNumber": The line number.
     b. "severity": "info", "warning", or "error".
     c. "comment": Your concise review comment. Explain *why* it's an issue.
     d. "suggestedFix": (Optional) A code snippet that fixes the issue.

  5. "educationalLinks": (Optional) An array of objects to help the user learn.
     Each object must have:
     a. "topic": A short name for the topic (e.g., "JavaScript Promises").
     b. "url": A full, valid URL (e.g., "https://developer.mozilla.org/...").
     Provide links related to the *problems* you found.

  6. "effortEstimation": A string (e.g., "minimal", "moderate").

  If there are no issues, return:
  {
    "overallFeedback": "Excellent work! This code is clean, well-structured, and follows all best practices. No issues found.",
    "codeHealthScore": "A+",
    "keyTakeaway": "This is production-ready code. Great job.",
    "comments": [],
    "effortEstimation": "none"
  }
`;

const gitDiffPrompt = (file) => `
  ${getBasePrompt()}
  Analyze the following git diff for the file "${file.newPath}":
  \`\`\`diff
  ${file.hunks.map(hunk => hunk.content).join('\n')}
  \`\`\`
`;

const codeSnippetPrompt = (code, filename) => `
  ${getBasePrompt()}
  Analyze the following code snippet from a file named "${filename}":
  \`\`\`
  ${code}
  \`\`\`
`;

// --- NEW, FIXED Refactor Prompt ---
const refactorPrompt = (code, filename) => `
  You are an expert senior software engineer specializing in refactoring.
  Rewrite the following code from "${filename}" to improve its
  readability, performance, and maintainability.
  
  Respond with a JSON object containing two keys:

  1. "refactoredCode": The complete, rewritten code.
     *** IMPORTANT: The code MUST be properly formatted with all
     newlines (\\n) and indentation preserved. It must be readable. ***

  2. "explanation": A bulleted list in markdown format explaining *what* you
     changed and *why* those changes improve the code.
  
  Here is the code to refactor:
  \`\`\`
  ${code}
  \`\`\`
`;

// --- AI REVIEW HELPER ---
async function getAiReview(prompt) {
  const response = await ollama.chat({
    model: OLLAMA_MODEL,
    messages: [{ role: 'user', content: prompt }],
    format: 'json',
  });

  if (response.eval_count) {
    tokenUsage.total += response.eval_count;
    tokenUsage.byModel[OLLAMA_MODEL] = (tokenUsage.byModel[OLLAMA_MODEL] || 0) + response.eval_count;
    console.log(`Used ${response.eval_count} tokens`);
  }

  return response;
}

// --- ENDPOINT: GitHub PR Review ---
app.post('/api/review', async (req, res) => {
  const { prUrl } = req.body;
  if (!prUrl) {
    return res.status(400).json({ error: 'GitHub PR URL is required.' });
  }
  console.log(`Received /api/review request for PR: ${prUrl}`);

  try {
    const parts = prUrl.match(/github\.com\/(.+?)\/(.+?)\/pull\/(\d+)/);
    if (!parts) {
      return res.status(400).json({ error: 'Invalid GitHub PR URL format.' });
    }
    const [, user, repo, pullNumber] = parts;

    const diffUrl = `https://api.github.com/repos/${user}/${repo}/pulls/${pullNumber}`;
    const ghResponse = await fetch(diffUrl, {
      headers: { 'Accept': 'application/vnd.github.v3.diff' }
    });

    if (!ghResponse.ok) throw new Error(`Failed to fetch GitHub diff: ${ghResponse.statusText}`);

    const stdout = await ghResponse.text();
    if (!stdout) return res.json({ message: 'No changes found in this PR.', files: [] });

    const files = gitDiffParser.parse(stdout);

    const reviewPromises = files.map(async (file) => {
      if (file.type === 'deleted') {
        return { ...file, review: { ok: true, comments: [] } };
      }

      try {
        const aiResponse = await getAiReview(gitDiffPrompt(file));
        const reviewJson = JSON.parse(aiResponse.message.content);
        const tokensUsed = aiResponse.eval_count || 0;
        tokenUsage.byFile[file.newPath] = (tokenUsage.byFile[file.newPath] || 0) + tokensUsed;
        return { ...file, review: reviewJson };
      } catch (ollamaError) {
        console.error(`Ollama error for ${file.newPath}:`, ollamaError);
        return { ...file, review: { error: true, comments: [{ lineNumber: 1, severity: "error", comment: `Failed to get AI review: ${ollamaError.message}` }] } };
      }
    });

    const reviewedFiles = await Promise.all(reviewPromises);
    res.json({ files: reviewedFiles, tokenUsage });

  } catch (error) {
    console.error('Error in /api/review:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// --- ENDPOINT: Code Snippet Review ---
app.post('/api/review-snippet', async (req, res) => {
  const { code, filename } = req.body;
  console.log(`Received /api/review-snippet request for ${filename}`);

  if (!code || !filename) {
    return res.status(400).json({ error: 'Missing "code" or "filename" in request' });
  }

  try {
    const aiResponse = await getAiReview(codeSnippetPrompt(code, filename));
    const reviewJson = JSON.parse(aiResponse.message.content);
    const tokensUsed = aiResponse.eval_count || 0;
    tokenUsage.byFile[filename] = (tokenUsage.byFile[filename] || 0) + tokensUsed;

    const lines = code.split('\n');
    const fakeFile = {
      hunks: [
        {
          content: `@@ -1,${lines.length} +1,${lines.length} @@\n` + lines.map(line => `+${line}`).join('\n'),
          oldStart: 1, newStart: 1, oldLines: 0, newLines: lines.length,
          changes: lines.map((line, index) => ({
            key: `snippet-line-${index}`, content: line, type: 'insert', isInsert: true, lineNumber: index + 1, newLineNumber: index + 1,
          })),
        },
      ],
      oldPath: filename, newPath: filename, type: 'add',
      review: reviewJson,
    };

    res.json({ files: [fakeFile], tokenUsage });

  } catch (error) {
    console.error(`Ollama error for ${filename}:`, error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// --- ENDPOINT: Refactor Code ---
app.post('/api/refactor', async (req, res) => {
  const { code, filename } = req.body;
  console.log(`Received /api/refactor request for ${filename}`);

  if (!code || !filename) {
    return res.status(400).json({ error: 'Missing "code" or "filename" in request' });
  }

  try {
    const aiResponse = await getAiReview(refactorPrompt(code, filename));
    const refactorJson = JSON.parse(aiResponse.message.content);
    const tokensUsed = aiResponse.eval_count || 0;
    tokenUsage.byFile[filename] = (tokenUsage.byFile[filename] || 0) + tokensUsed;

    res.json({
      originalCode: code,
      refactoredCode: refactorJson.refactoredCode,
      explanation: refactorJson.explanation,
      tokenUsage: tokenUsage,
    });

  } catch (error) {
    console.error(`Ollama error for ${filename}:`, error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});


// --- Other Endpoints ---
app.get('/api/token-usage', (req, res) => res.json({ tokenUsage }));

app.post('/api/reset-token-usage', (req, res) => {
  tokenUsage.total = 0;
  tokenUsage.byModel = {};
  tokenUsage.byFile = {};
  tokenUsage.lastReset = new Date().toISOString();
  res.json({ success: true, message: 'Token usage reset', tokenUsage });
});

app.post('/api/apply-fix', async (req, res) => {
  console.log(`Simulating applying fix...`);
  res.json({ success: true, message: 'Fix applied successfully' });
});

app.listen(port, () => {
  console.log(`Backend server running at http://localhost:${port}`);
});