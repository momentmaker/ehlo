import {
  checkDomain,
  DMARC_RULE,
  type DomainCheck,
  type TxtLookup,
} from '../../src/domain/domain-check';
import { RESEND_DNS_RULES } from '../../src/providers/resend-dns';
import { domainHealth, lineLevel } from '../../src/status/health';
import { chip, el } from '../../src/ui/dom';
import { DEFAULT_DOMAIN, readDomain, type DomainStore } from './domain';

const RULES = [...RESEND_DNS_RULES, DMARC_RULE];

function lines(check: DomainCheck): HTMLElement[] {
  return check.lines.map((line) =>
    el('li', { class: 'checked' }, [
      el('span', { class: 'record-what' }, [
        chip(line.state, lineLevel(line)),
        el('b', { text: line.label }),
      ]),
      el('code', { text: line.name }),
      el('span', { text: line.advice ?? '' }),
    ]),
  );
}

// The extension's own check, with the extension's own rules and words.
export function connectChecker(
  root: ParentNode,
  store: DomainStore,
  deps: { lookup: TxtLookup; now(): number },
): void {
  const form = root.querySelector<HTMLFormElement>('.checker');
  const box = root.querySelector<HTMLInputElement>('#check-domain');
  const press = form?.querySelector<HTMLButtonElement>('button') ?? null;
  const records = root.querySelector<HTMLElement>('.records');
  const result = root.querySelector<HTMLElement>('.checker-result');
  if (form === null || box === null || press === null || records === null || result === null)
    return;
  form.hidden = false;
  // What the list says before any check: put back whenever a new check starts, so that an old
  // result never stands under the news that nothing was checked.
  const unchecked = [...records.children];

  store.onChange((domain) => {
    if (box.ownerDocument.activeElement !== box)
      box.value = domain === DEFAULT_DOMAIN ? '' : domain;
  });

  const run = async (domain: string): Promise<void> => {
    press.disabled = true;
    press.textContent = 'Checking…';
    records.replaceChildren(...unchecked);
    result.textContent = '';
    records.classList.add('scanning');
    try {
      const check = await checkDomain(domain, RULES, deps.lookup, deps.now());
      if (check.lines.every((line) => !line.answered)) {
        result.textContent =
          'The DNS service gave no usable answer, so nothing was checked. Try again in a minute.';
        return;
      }
      records.replaceChildren(...lines(check));
      result.textContent = `Checked ${domain}: ${domainHealth(check).label}.`;
    } catch {
      result.textContent =
        'This page could not reach the DNS service, so nothing was checked. Try again in a minute.';
    } finally {
      records.classList.remove('scanning');
      press.disabled = false;
      press.textContent = 'Check domain';
    }
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const domain = readDomain(box.value);
    if (domain === null) {
      result.textContent = 'Type a domain, such as example.org.';
      return;
    }
    store.set(domain);
    void run(domain);
  });
}
