import { getVerdict } from '../lib/verdicts';

type PagefindFilter = Record<string, number>;
type PagefindPage = {
  url: string;
  meta?: Record<string, string | undefined>;
};
type PagefindResult = { data: () => Promise<PagefindPage> };
type PagefindSearch = { results: PagefindResult[]; unfilteredResultCount?: number };
type PagefindApi = {
  filters: () => Promise<Record<string, PagefindFilter>>;
  search: (query: string | null, options?: { filters?: Record<string, string> }) => Promise<PagefindSearch>;
};

const form = document.querySelector<HTMLFormElement>('[data-pagefind-search-form]');
const queryInput = document.querySelector<HTMLInputElement>('[data-pagefind-query]');
const statusMessage = document.querySelector<HTMLElement>('[data-pagefind-status]');
const resultsList = document.querySelector<HTMLOListElement>('[data-pagefind-results]');
if (form && queryInput && statusMessage && resultsList) {
  let pagefindPromise: Promise<PagefindApi> | undefined;
  let filterOptionsPromise: Promise<void> | undefined;
  let searchTimer: number | undefined;
  let latestSearchId = 0;

  const loadPagefind = () => {
    if (!pagefindPromise) {
      statusMessage.textContent = 'Loading search index…';
      // Pagefind creates this same-origin module after Astro builds the site.
      const pagefindUrl = new URL('/pagefind/pagefind.js', window.location.href).href;
      pagefindPromise = import(/* @vite-ignore */ pagefindUrl) as Promise<PagefindApi>;
    }
    return pagefindPromise;
  };

  const populateFilters = async (pagefind: PagefindApi) => {
    const filters = await pagefind.filters();
    for (const select of document.querySelectorAll<HTMLSelectElement>('[data-pagefind-control]')) {
      const name = select.dataset.pagefindControl;
      const facet = name ? filters[name] : undefined;
      if (!facet) continue;
      for (const value of Object.keys(facet)) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = name === 'verdict' ? getVerdict(value).label : value.replaceAll('_', ' ');
        select.append(option);
      }
    }
  };

  const loadFilterOptions = () => {
    if (!filterOptionsPromise) {
      statusMessage.textContent = 'Loading search…';
      filterOptionsPromise = loadPagefind().then(async (pagefind) => {
        await populateFilters(pagefind);
        if (latestSearchId === 0) statusMessage.textContent = 'Enter a phrase or choose a filter.';
      }).catch(() => {
        statusMessage.textContent = 'Search could not load. Browse findings using the list below.';
      });
    }
    return filterOptionsPromise;
  };

  const selectedFilters = () => {
    const filters: Record<string, string> = {};
    for (const select of document.querySelectorAll<HTMLSelectElement>('[data-pagefind-control]')) {
      if (select.value && select.dataset.pagefindControl) filters[select.dataset.pagefindControl] = select.value;
    }
    return filters;
  };

  const renderResults = async (pagefind: PagefindApi, query: string | null, filters: Record<string, string>, searchId: number) => {
    const result = await pagefind.search(query, { filters });
    const pages = await Promise.all(result.results.map((item) => item.data()));
    if (searchId !== latestSearchId) return;
    resultsList.replaceChildren();

    for (const page of pages) {
      const item = document.createElement('li');
      item.className = 'findings-search__result';
      const link = document.createElement('a');
      link.href = page.url;
      link.textContent = page.meta?.question || page.meta?.title || 'Open search result';
      item.append(link);

      const details: string[] = [];
      if (page.meta?.['verdict label']) details.push(page.meta['verdict label']);
      else if (page.meta?.status === 'retracted') details.push('Retracted');
      if (page.meta?.['published date']) details.push(page.meta['published date']);
      if (details.length) {
        const meta = document.createElement('p');
        meta.className = 'findings-search__result-meta';
        meta.textContent = details.join(' · ');
        item.append(meta);
      }
      resultsList.append(item);
    }

    const count = result.results.length;
    statusMessage.textContent = count === 0
      ? 'No matching pages. Try a different phrase or clear a filter.'
      : `${count} ${count === 1 ? 'result' : 'results'} found.`;
  };

  const runSearch = async () => {
    window.clearTimeout(searchTimer);
    const query = queryInput.value.trim();
    const filters = selectedFilters();
    const searchId = ++latestSearchId;
    if (!query && Object.keys(filters).length === 0) {
      resultsList.replaceChildren();
      statusMessage.textContent = 'Enter a phrase or choose a filter.';
      return;
    }
    try {
      const pagefind = await loadPagefind();
      if (searchId !== latestSearchId) return;
      statusMessage.textContent = 'Searching…';
      await renderResults(pagefind, query || null, filters, searchId);
    } catch {
      if (searchId !== latestSearchId) return;
      statusMessage.textContent = 'Search could not load. Browse findings using the list below.';
      resultsList.replaceChildren();
    }
  };

  const scheduleSearch = () => {
    latestSearchId += 1;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => void runSearch(), 180);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void runSearch();
  });
  form.hidden = false;
  form.addEventListener('focusin', () => void loadFilterOptions(), { once: true });
  queryInput.addEventListener('input', scheduleSearch);
  for (const select of document.querySelectorAll<HTMLSelectElement>('[data-pagefind-control]')) {
    select.addEventListener('change', scheduleSearch);
  }

  const focusSearchFromHash = () => {
    if (window.location.hash !== '#finding-search') return;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => queryInput.focus({ preventScroll: true })));
  };
  window.addEventListener('hashchange', focusSearchFromHash);
  window.addEventListener('pageshow', focusSearchFromHash);
  focusSearchFromHash();
}
