import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { parseDraftFile } from '../src/batch/draft-file';
import { isBatchId, MAX_AGENT, MAX_NAME } from '../src/batch/proposal';
import type { BatchDraft } from '../src/batch/types';

export interface Batch {
  // The name of its folder, which is what the command calls it.
  ref: string;
  path: string;
  id: string;
  name: string;
  agent: string;
  createdAt: string;
  // The Chrome profile that took it. No other is ever offered it, or it could be sent twice.
  instance: string | null;
}

export interface FolderProblem {
  draftId: string;
  message: string;
}

export class FolderError extends Error {}

const DETAILS = 'batch.json';
const DRAFT = '.md';
const MAX_REF = 60;
// Only what a draft may be called as a file. An MCP client sends names, and in a name such as
// ann.lee or info@acme.com what follows the dot tells two people apart.
const DRAFT_FILE = /\.(md|markdown|txt)$/i;

function short(text: string, most: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, most).trim();
}

function slug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_REF)
    .replace(/^-+|-+$/g, '');
}

export interface AddedDraft {
  draftId: string;
  replaced: boolean;
}

export interface Folder {
  open(ref: string): Batch;
  create(input: { id: string; name: string; agent: string; now: Date }): Batch;
  // Notes which Chrome profile took the batch.
  pin(batch: Batch, instance: string): Batch;
  // Adds drafts, or replaces those of the same name. All of them, or none when one is wrong.
  add(batch: Batch, files: { name: string; text: string }[]): AddedDraft[];
  remove(batch: Batch, draftId: string): void;
  read(batch: Batch): { drafts: BatchDraft[]; problems: FolderProblem[] };
  list(): { batch: Batch; drafts: number }[];
}

export function createFolder(batches: string): Folder {
  function save(batch: Batch): void {
    const { id, name, agent, createdAt, instance } = batch;
    const target = join(batch.path, DETAILS);
    const text = JSON.stringify({ id, name, agent, createdAt, instance }, null, 2);
    // Two commands at once must never leave half a file behind.
    writeFileSync(`${target}.${process.pid}`, `${text}\n`, { mode: 0o600 });
    renameSync(`${target}.${process.pid}`, target);
  }

  function open(ref: string): Batch {
    const path = join(batches, ref);
    // The name comes from outside and must not lead out of the folder.
    if (ref === '' || slug(ref) !== ref || !existsSync(join(path, DETAILS))) {
      throw new FolderError(`There is no batch called "${ref}". See them with: ehlo batch list`);
    }
    const stored = JSON.parse(readFileSync(join(path, DETAILS), 'utf8')) as Partial<Batch>;
    if (!isBatchId(stored.id)) throw new FolderError(`${join(path, DETAILS)} is damaged.`);
    return {
      ref,
      path,
      id: stored.id,
      name: stored.name ?? ref,
      agent: stored.agent ?? '',
      createdAt: stored.createdAt ?? '',
      instance: stored.instance ?? null,
    };
  }

  function draftNames(batch: Batch): string[] {
    return readdirSync(batch.path)
      .filter((name) => name.endsWith(DRAFT) && !name.startsWith('.'))
      .sort();
  }

  return {
    open,

    create(input: { id: string; name: string; agent: string; now: Date }): Batch {
      const base = slug(input.name) || 'batch';
      mkdirSync(batches, { recursive: true, mode: 0o700 });
      for (let n = 1; ; n += 1) {
        const end = n === 1 ? '' : `-${n}`;
        const ref = `${base.slice(0, MAX_REF - end.length).replace(/-+$/, '')}${end}`;
        const path = join(batches, ref);
        if (existsSync(path)) continue;
        mkdirSync(path, { mode: 0o700 });
        const { id, now } = input;
        const name = short(input.name, MAX_NAME);
        const agent = short(input.agent, MAX_AGENT);
        const batch = { ref, path, id, name, agent, createdAt: now.toISOString(), instance: null };
        save(batch);
        return batch;
      }
    },

    pin(batch: Batch, instance: string): Batch {
      const pinned = { ...batch, instance };
      save(pinned);
      return pinned;
    },

    add(batch: Batch, files: { name: string; text: string }[]): AddedDraft[] {
      const taken = new Map<string, string>();
      const ready = files.map(({ name, text }) => {
        const parsed = parseDraftFile(text);
        if (!parsed.ok) throw new FolderError(`${name}: ${parsed.problems.join(' ')}`);
        const draftId = slug(name.replace(DRAFT_FILE, ''));
        if (draftId === '') throw new FolderError(`"${name}" is not a name for a draft.`);
        const other = taken.get(draftId);
        if (other !== undefined) {
          throw new FolderError(
            `${other} and ${name} would both become the draft "${draftId}". Rename one of them.`,
          );
        }
        taken.set(draftId, name);
        return { draftId, text };
      });
      return ready.map(({ draftId, text }) => {
        const target = join(batch.path, `${draftId}${DRAFT}`);
        const replaced = existsSync(target);
        writeFileSync(target, text, { mode: 0o600 });
        return { draftId, replaced };
      });
    },

    remove(batch: Batch, draftId: string): void {
      const target = join(batch.path, `${draftId}${DRAFT}`);
      if (slug(draftId) !== draftId || !existsSync(target)) {
        throw new FolderError(`There is no draft called "${draftId}" in ${batch.ref}.`);
      }
      rmSync(target);
    },

    read(batch: Batch): { drafts: BatchDraft[]; problems: FolderProblem[] } {
      const drafts: BatchDraft[] = [];
      const problems: FolderProblem[] = [];
      for (const name of draftNames(batch)) {
        const id = name.slice(0, -DRAFT.length);
        if (!/^[\w.-]{1,80}$/.test(id)) {
          problems.push({
            draftId: id,
            message: 'Rename this file to letters, digits and dashes.',
          });
          continue;
        }
        const parsed = parseDraftFile(readFileSync(join(batch.path, name), 'utf8'));
        if (parsed.ok) drafts.push({ id, ...parsed.draft });
        else problems.push(...parsed.problems.map((message) => ({ draftId: id, message })));
      }
      return { drafts, problems };
    },

    list(): { batch: Batch; drafts: number }[] {
      if (!existsSync(batches)) return [];
      return readdirSync(batches)
        .filter((ref) => slug(ref) === ref && statSync(join(batches, ref)).isDirectory())
        .filter((ref) => existsSync(join(batches, ref, DETAILS)))
        .map(open)
        .map((batch) => ({ batch, drafts: draftNames(batch).length }))
        .sort((a, b) => b.batch.createdAt.localeCompare(a.batch.createdAt));
    },
  };
}
