const COPY_TAG = 'ehlo';

export function blindCopyAddress(gmailAccount: string): string {
  const at = gmailAccount.lastIndexOf('@');
  if (at <= 0) return gmailAccount;
  return `${gmailAccount.slice(0, at)}+${COPY_TAG}${gmailAccount.slice(at)}`;
}

export function sentSearchQuery(gmailAccount: string): string {
  return `deliveredto:${blindCopyAddress(gmailAccount).toLowerCase()}`;
}
