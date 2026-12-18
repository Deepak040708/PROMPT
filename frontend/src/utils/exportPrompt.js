/**
 * Shared utility for estimating token counts and downloading prompts as Markdown files.
 */

export function estimateTokens(text = '') {
  if (!text) return 0;
  // Standard heuristic: ~4 chars per token for English/code prompts
  return Math.max(1, Math.ceil(text.trim().length / 4));
}

function slugify(text = '') {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'promptcraft-prompt';
}

function triggerDownload(filename, content) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPromptAsMarkdown(prompt) {
  if (!prompt) return;
  const slug = slugify(prompt.original_idea);
  const lines = [
    `# PromptCraft Export`,
    ``,
    `- **Original Idea:** ${prompt.original_idea}`,
    prompt.language_detected ? `- **Language Detected:** ${prompt.language_detected}` : null,
    prompt.created_at ? `- **Created:** ${new Date(prompt.created_at).toLocaleString()}` : null,
    ``,
    `## Generated Prompt`,
    ``,
    prompt.generated_prompt,
    prompt.clarification_question ? `\n## Clarification Question\n\n${prompt.clarification_question}` : null,
  ].filter((line) => line !== null);

  triggerDownload(`${slug}.md`, lines.join('\n'));
}

export function downloadPromptsCollectionAsMarkdown(prompts = [], title = 'PromptCraft Collection') {
  if (!prompts || prompts.length === 0) return;
  const sections = prompts.map((p, idx) => {
    return [
      `## ${idx + 1}. ${p.original_idea}`,
      ``,
      p.language_detected ? `*Language: ${p.language_detected}*` : null,
      ``,
      '```markdown',
      p.generated_prompt,
      '```',
      '',
    ].filter((l) => l !== null).join('\n');
  });

  const body = [
    `# ${title}`,
    ``,
    `Exported ${prompts.length} prompt(s) on ${new Date().toLocaleString()}.`,
    ``,
    `---`,
    ``,
    ...sections,
  ].join('\n');

  triggerDownload(`${slugify(title)}.md`, body);
}
