import type { Page } from './layout';

export function notFoundPage(): Page {
  return {
    path: '/404.html',
    title: 'Nothing here · ehlo',
    description: 'This page does not exist.',
    unlisted: true,
    body: `<section class="band narrow">
<p class="eyebrow">550 no such page</p>
<h1>Nothing here.</h1>
<p class="lead">The page you asked for does not exist, or has moved.</p>
<p class="actions"><a class="btn primary" href="/">Go to the start</a> <a class="btn" href="/guide/">Open the guide</a></p>
</section>`,
  };
}
