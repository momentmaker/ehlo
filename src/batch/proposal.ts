import type { Contact } from '../types';
import type { BatchDraft, BatchProposal } from './types';

const BATCH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MESSAGE_ID = /^[\w.-]{1,80}$/;
export const MAX_NAME = 120;
export const MAX_AGENT = 60;
export const MAX_FIELD = 1_000;

function fieldsOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function line(value: unknown, most: number): string | null {
  return typeof value === 'string' && value.length <= most
    ? value.replace(/\s+/g, ' ').trim()
    : null;
}

export function isBatchId(value: unknown): value is string {
  return typeof value === 'string' && BATCH_ID.test(value);
}

function readContact(value: unknown): Contact | null {
  const { name, address } = fieldsOf(value);
  const read = { name: line(name, MAX_FIELD), address: line(address, MAX_FIELD) };
  return read.name === null || read.address === null
    ? null
    : { name: read.name, address: read.address };
}

function readMessage(value: unknown): BatchDraft | null {
  const { id, from, to, subject, body } = fieldsOf(value);
  if (typeof id !== 'string' || !MESSAGE_ID.test(id)) return null;
  if (!Array.isArray(to) || typeof body !== 'string') return null;
  const contacts = to.map(readContact);
  const read = { from: line(from, MAX_FIELD), subject: line(subject, MAX_FIELD) };
  if (read.from === null || read.subject === null) return null;
  if (!contacts.every((contact) => contact !== null)) return null;
  return { id, from: read.from, to: contacts, subject: read.subject, body };
}

// A batch arrives from a program outside the browser. Only its shape is judged here: whether it
// may be sent is for checkBatch to say.
export function readProposal(value: unknown): BatchProposal | null {
  const { id, name, agent, messages } = fieldsOf(value);
  if (!isBatchId(id) || !Array.isArray(messages)) return null;
  const read = { name: line(name, MAX_NAME), agent: line(agent, MAX_AGENT) };
  const drafts = messages.map(readMessage);
  if (read.name === null || read.agent === null) return null;
  if (!drafts.every((draft) => draft !== null)) return null;
  if (new Set(drafts.map((draft) => draft.id)).size !== drafts.length) return null;
  return { id, name: read.name, agent: read.agent, messages: drafts };
}
