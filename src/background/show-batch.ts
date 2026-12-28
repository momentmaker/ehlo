function reviewUrl(batchId: string): string {
  return `${chrome.runtime.getURL('review.html')}#${batchId}`;
}

// Brings the batch's own tab to the front, or opens one. Chrome may be running without a window.
export async function showBatch(batchId: string): Promise<void> {
  const url = reviewUrl(batchId);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.TAB],
  });
  const open = contexts.find((context) => context.documentUrl === url);
  if (open) {
    await chrome.tabs.update(open.tabId, { active: true });
    await chrome.windows.update(open.windowId, { focused: true });
    return;
  }
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  if (windows.length === 0) {
    await chrome.windows.create({ url });
    return;
  }
  const tab = await chrome.tabs.create({ url });
  await chrome.windows.update(tab.windowId, { focused: true });
}
