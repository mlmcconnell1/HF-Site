const copyButtons = document.querySelectorAll<HTMLButtonElement>('[data-copy-citation-target]');

for (const button of copyButtons) {
  const targetId = button.dataset.copyCitationTarget;
  const citation = targetId ? document.getElementById(targetId) : null;
  const feedback = button.parentElement?.querySelector<HTMLElement>('[data-copy-citation-feedback]');

  if (!citation || !navigator.clipboard?.writeText) continue;

  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(citation.textContent?.trim() ?? '');
      if (feedback) feedback.textContent = 'Citation copied.';
    } catch {
      if (feedback) feedback.textContent = 'Copy is unavailable in this browser context.';
    }
  });
}
