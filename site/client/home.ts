import { createDomainStore } from './domain';
import { connectYours } from './yours';

// Set by the script every page loads before this one.
const alive = document.documentElement.classList.contains('alive');

const domain = createDomainStore();
connectYours(document, domain, { animate: alive });
