import { isValidAddress } from './schema';

export interface SetupRequest {
  gmailAccount: string;
  address: string;
  name: string;
}

export function setupFragment(request: SetupRequest): string {
  const fields = new URLSearchParams({
    setup: '1',
    account: request.gmailAccount,
    address: request.address,
    name: request.name,
  });
  return `#${fields.toString()}`;
}

export function parseSetupFragment(fragment: string): SetupRequest | null {
  const fields = new URLSearchParams(fragment.replace(/^#/, ''));
  if (fields.get('setup') !== '1') return null;
  const gmailAccount = fields.get('account') ?? '';
  const address = fields.get('address') ?? '';
  if (!isValidAddress(gmailAccount) || !isValidAddress(address)) return null;
  return { gmailAccount, address, name: fields.get('name') ?? '' };
}
