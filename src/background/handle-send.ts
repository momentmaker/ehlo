import { buildMessage, MessageBuildError } from '../message/build-message';
import { MAX_ATTACHMENT_BYTES, totalAttachmentBytes } from '../message/size';
import type { Provider } from '../providers/provider';
import { sameAddress } from '../settings/schema';
import type { Store } from '../settings/store';
import type {
  AttachmentRef,
  OutgoingAttachment,
  OutgoingMessage,
  ProviderName,
  SendPayload,
  SendResult,
} from '../types';

export interface SendDeps {
  store: Store;
  providerFor(name: ProviderName): Provider;
  fetchAttachment(ref: AttachmentRef): Promise<OutgoingAttachment>;
}

export async function handleSend(payload: SendPayload, deps: SendDeps): Promise<SendResult> {
  const [identities, connections, settings] = await Promise.all([
    deps.store.getIdentities(),
    deps.store.getConnections(),
    deps.store.getSettings(),
  ]);
  const identity = identities.find(
    (candidate) =>
      candidate.id === payload.identityId &&
      sameAddress(candidate.gmailAccount, payload.gmailAccount),
  );
  const connection = identity
    ? connections.find((candidate) => candidate.id === identity.connectionId)
    : undefined;
  if (!identity || !connection || connection.apiKey === '') {
    return { ok: false, kind: 'not_configured', detail: '' };
  }

  let attachments: OutgoingAttachment[];
  try {
    attachments = await Promise.all(
      payload.draft.attachments.map((ref) => deps.fetchAttachment(ref)),
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, kind: 'attachment_read', detail };
  }

  const totalBytes = totalAttachmentBytes([...attachments, ...payload.draft.inlineImages]);
  if (totalBytes > MAX_ATTACHMENT_BYTES) return { ok: false, kind: 'too_large', detail: '' };

  let message: OutgoingMessage;
  try {
    message = buildMessage({
      draft: payload.draft,
      identity,
      reply: payload.reply,
      blindCopyTo: settings.blindCopy ? payload.gmailAccount : null,
      attachments,
    });
  } catch (error) {
    if (error instanceof MessageBuildError) {
      return { ok: false, kind: 'invalid_draft', detail: error.message };
    }
    throw error;
  }

  const result = await deps
    .providerFor(connection.provider)
    .send(message, connection.apiKey, payload.idempotencyKey);
  if (result.ok && payload.draft.draftId !== null) {
    await deps.store.recordSentDraft(payload.draft.draftId);
  }
  return result;
}
