// Chrome cuts a page off from an extension that was updated or reloaded while the page was open.
export class ExtensionGoneError extends Error {
  constructor() {
    super('ehlo was updated or turned off while this tab was open');
  }
}
