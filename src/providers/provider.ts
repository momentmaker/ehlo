import type { OutgoingMessage, SendResult } from '../types';

export interface Provider {
  send(message: OutgoingMessage, apiKey: string, idempotencyKey: string): Promise<SendResult>;
}
