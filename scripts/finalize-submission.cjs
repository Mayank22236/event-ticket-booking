// Preserve the exact user-supplied share URL; never manufacture a transcript.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
process.chdir(path.resolve(__dirname, '..'));
const link = process.argv[2];
try {
  const url = new URL(link);
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'chatgpt.com' ||
    !/^\/share\/[a-zA-Z0-9-]+$/.test(url.pathname) ||
    /YOUR-ACTUAL/.test(link)
  )
    throw new Error();
} catch {
  console.error(
    'Pass the actual public https://chatgpt.com/share/... URL, not a private /c/ link or placeholder.',
  );
  process.exit(1);
}
function git(args) {
  const result = spawnSync('git', args, { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
fs.writeFileSync(
  'prompts/chatgpt-share-links.md',
  '# Complete AI session\n\nTool: ChatGPT\n\n' +
    link +
    '\n\nCandidate states this is the only AI session. Public accessibility and completeness must be checked by the candidate.\n',
);
let readme = fs
  .readFileSync('prompts/README.md', 'utf8')
  .replace(
    'STATUS: PUBLIC SHARE LINK OR COMPLETE EXPORT REQUIRED.',
    'STATUS: Candidate-supplied public share URL recorded in chatgpt-share-links.md; accessibility/completeness require candidate verification.',
  );
fs.writeFileSync('prompts/README.md', readme);
git(['add', '--', 'prompts/chatgpt-share-links.md', 'prompts/README.md']);
const diff = spawnSync('git', ['diff', '--cached', '--quiet']);
if (diff.status === 1)
  git([
    '-c',
    'user.name=AI Submission Packager',
    '-c',
    'user.email=AI@users.noreply.github.com',
    'commit',
    '-m',
    'docs: include candidate-provided AI conversation share link',
    '-m',
    'Co-authored-by: ChatGPT <AI@users.noreply.github.com>',
    '--',
    'prompts/chatgpt-share-links.md',
    'prompts/README.md',
  ]);
else if (diff.status !== 0) process.exit(1);
git(['bundle', 'create', '../Mayank-Gupta.bundle', '--all']);
git(['bundle', 'verify', '../Mayank-Gupta.bundle']);
console.log('Verified bundle: ' + path.resolve('../Mayank-Gupta.bundle'));
