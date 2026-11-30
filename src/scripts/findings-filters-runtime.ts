const parameterNames = ['verdict', 'status', 'tag', 'tier'] as const;
type FilterName = (typeof parameterNames)[number];
type FilterState = Record<FilterName, string>;

const container = document.querySelector<HTMLElement>('[data-finding-filters]');
const form = container?.querySelector<HTMLFormElement>('[data-finding-filter-form]');
const list = document.querySelector<HTMLElement>('[data-finding-list]');

if (container && form && list) {
  const findingList = list;
  const findings = [...findingList.querySelectorAll<HTMLElement>('[data-finding]')];
  const controls = new Map<FilterName, HTMLSelectElement>();
  for (const name of parameterNames) {
    const control = form.querySelector<HTMLSelectElement>(`[data-filter="${name}"]`);
    if (control) controls.set(name, control);
  }

  const count = container.querySelector<HTMLElement>('[data-filter-count]');
  const empty = container.querySelector<HTMLElement>('[data-filter-empty]');
  const reset = container.querySelector<HTMLButtonElement>('[data-filter-reset]');
  const total = findings.length;

  function readState(url: URL): FilterState {
    const state = { verdict: '', status: '', tag: '', tier: '' };
    for (const name of parameterNames) {
      const value = url.searchParams.get(name) ?? '';
      const control = controls.get(name);
      if (value && control && [...control.options].some((option) => option.value === value)) {
        state[name] = value;
      }
    }
    return state;
  }

  function writeState(url: URL, state: FilterState): void {
    const params = new URLSearchParams();
    for (const [name, value] of url.searchParams) {
      if (parameterNames.includes(name as FilterName)) continue;
      params.append(name, value);
    }
    for (const name of parameterNames) {
      if (state[name]) params.append(name, state[name]);
    }
    url.search = params.toString();
  }

  function applyState(state: FilterState): void {
    for (const [name, control] of controls) control.value = state[name];

    let visible = 0;
    for (const finding of findings) {
      const tags: string[] = JSON.parse(finding.dataset.tags ?? '[]');
      const matches = (!state.verdict || finding.dataset.verdict === state.verdict)
        && (!state.status || finding.dataset.status === state.status)
        && (!state.tag || tags.includes(state.tag))
        && (!state.tier || finding.dataset.tier === state.tier);
      finding.hidden = !matches;
      if (matches) visible += 1;
    }

    findingList.hidden = visible === 0;
    if (count) {
      const totalLabel = total === 1 ? 'finding' : 'findings';
      const noMatch = visible === 0 ? ' No findings match these filters; change or clear a filter to see results.' : '';
      count.textContent = `Showing ${visible} of ${total} ${totalLabel}.${noMatch}`;
    }
    if (empty) empty.hidden = visible > 0;
  }

  function canonicalizeCurrentUrl(): FilterState {
    const url = new URL(window.location.href);
    const state = readState(url);
    const canonical = new URL(url);
    writeState(canonical, state);
    if (canonical.href !== url.href) window.history.replaceState(window.history.state, '', canonical);
    return state;
  }

  container.hidden = false;
  applyState(canonicalizeCurrentUrl());

  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || !target.matches('[data-filter]')) return;

    const url = new URL(window.location.href);
    const state = readState(url);
    const name = target.dataset.filter as FilterName;
    if (!parameterNames.includes(name) || !controls.has(name)) return;
    state[name] = target.value;
    writeState(url, state);
    if (url.href !== window.location.href) window.history.pushState(window.history.state, '', url);
    applyState(state);
  });

  reset?.addEventListener('click', () => {
    const state = { verdict: '', status: '', tag: '', tier: '' };
    const url = new URL(window.location.href);
    writeState(url, state);
    if (url.href !== window.location.href) window.history.pushState(window.history.state, '', url);
    applyState(state);
  });

  window.addEventListener('popstate', () => applyState(canonicalizeCurrentUrl()));
}

export {};
