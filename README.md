# CopyTeX
Chrome Extension for copying KaTeX & MathJax from websites

**Chrome Web Store:** [copytex-copy-latex-katex](https://chromewebstore.google.com/detail/copytex-copy-latex-katex/pjghgggdfbfogeejfoghmcpacbbjnmel?hl=de&authuser=0)<br>
**Firefox:** Yet to be submitted

[![Tests](https://github.com/brentspine/CopyTeX/actions/workflows/test.yml/badge.svg)](https://github.com/brentspine/CopyTeX/actions/workflows/test.yml) <!-- compat -->Last tested with KaTeX 0.19.2 and MathJax 4.1.3 on 2026-12-26<!-- /compat -->

#### KaTeX

Just click on the KaTeX element and it will be copied to your clipboard

Some sites (e.g. LeetCode) render KaTeX without the embedded LaTeX source. There, CopyTeX reconstructs the LaTeX from the rendered formula. The result renders the same, but may not match what the author originally typed character for character

#### MathJax

Either click on a container to instantly copy or select a certain element and then press CTRl+C to copy certain subsections / parts

#### Development

The tests run headless in Node (22 or newer) with jsdom. They check the LaTeX reconstruction against several KaTeX versions, the content script itself, and MathJax 4:

```
npm install
npm test
```

GitHub Actions runs them on every push and pull request. Twice a week (Monday and Thursday) it also tests the newest release of each library on its own with `scripts/compat.mjs`, which updates the "Last tested with" line above and opens an issue when a release fails. `package.json`, `node_modules/`, `scripts/` and `test/` are only for development: leave them out of the zip uploaded to the extension stores
