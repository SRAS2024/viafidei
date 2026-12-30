import { When } from "@/components/admin/When";
import type { AttachmentMeta } from "@/lib/support/attachments";
import type { ThreadItemView } from "@/lib/support/thread";

import { MarkupView } from "./Markup";
import { NoteControls } from "./NoteControls";
import { RetryReply } from "./RetryReply";
import {
  deliverySentence,
  eventSentence,
  fileTypeLabel,
  formatBytes,
  olderItemsSentence,
  otherAddressSentence,
  receivedFilesSentence,
  receivedFileText,
} from "./ticket-text";

/**
 * The whole conversation of a ticket, oldest at the top: what the person wrote, the replies Via
 * Fidei Support sent, the internal notes, and small lines for status and assignment changes, one
 * list item each.
 *
 * Every message, reply and note opens with a level-2 heading that says who and when ("From Emma
 * Dawson, Oct 26, 3:14 PM"; "Reply from Marcus Bryan, …"; "Note by Marcus Bryan, …"), so
 * VoiceOver's heading navigation walks the conversation. The text is drawn from the parsed tree
 * (`MarkupView`), never as HTML. Files an admin sent are links to the authenticated download
 * route with their name, kind and size; of the files a person emailed only the names are kept. A
 * reply says what happened to its email in words, and one that was not sent offers Send again.
 *
 * A note is outlined in star yellow with a yellow "Note" pill at its top left; its author and the
 * Super Admin get the three-dots menu (Edit, Delete) at its top right.
 *
 * A Server Component: it places the client pieces (a note's menu, Send again, the local times)
 * but imports no router and no context.
 */

export interface TicketThreadProps {
  /** The ticket's id: its number may be another ticket's by the time a request is sent. */
  ticketId: string;
  /** The address replies go to. */
  contact: string;
  items: readonly ThreadItemView[];
  /** How many older items are not in `items`; 0 when the conversation is whole. */
  olderLeftOut: number;
  /** The role answers tickets (Send again on an unsent reply). */
  canReply: boolean;
  /** "Now", for whether a time names its year. */
  now: Date;
}

function Files({ files, label }: { files: readonly AttachmentMeta[]; label: string }) {
  if (files.length === 0) return null;
  // role="list": Safari drops the list role from a <ul> styled without bullets.
  return (
    <ul
      className="ticket-files"
      role="list"
      aria-label={`${label}, ${files.length} ${files.length === 1 ? "file" : "files"}`}
    >
      {files.map((file) => (
        <li key={file.id}>
          <a href={file.url} className="ticket-files__link">
            {file.filename}
          </a>{" "}
          <span className="small">
            ({fileTypeLabel(file.contentType)}, {formatBytes(file.size)})
          </span>
        </li>
      ))}
    </ul>
  );
}

function ReceivedFiles({ files }: { files: ThreadItemView["receivedFiles"] }) {
  if (files.length === 0) return null;
  return (
    <>
      <p className="small ticket-msg__meta">{receivedFilesSentence(files.length)}</p>
      <ul className="ticket-files" role="list" aria-label="Files the email had">
        {files.map((file, index) => (
          <li key={index}>{receivedFileText(file)}</li>
        ))}
      </ul>
    </>
  );
}

function Item({
  item,
  ticketId,
  contact,
  canReply,
  now,
}: { item: ThreadItemView } & Omit<TicketThreadProps, "items" | "olderLeftOut">) {
  const id = `ticket-item-${item.id}`;

  if (item.kind === "event") {
    return (
      <li className="ticket-item ticket-item--event">
        <p className="ticket-event">
          {eventSentence(
            item.event ?? { kind: "updated", from: null, to: null },
            item.author,
            item.delivery,
          )}
          , <When at={item.at} now={now} />.
        </p>
      </li>
    );
  }

  if (item.kind === "note") {
    const body = (
      <>
        <MarkupView blocks={item.blocks} className="ticket-msg__body" />
        <Files files={item.attachments} label="Files on this note" />
      </>
    );
    return (
      <li className="ticket-item ticket-item--note">
        <div className="ticket-note">
          <div className="ticket-note__top">
            <span className="ticket-note__pill" aria-hidden="true">
              Note
            </span>
            <h2 id={id} className="ticket-msg__heading">
              Note by {item.author.name}, <When at={item.at} now={now} />
            </h2>
          </div>
          {item.canChange ? (
            <NoteControls
              ticketId={ticketId}
              itemId={item.id}
              source={item.text}
              authorName={item.author.name}
              headingId={id}
            >
              {body}
            </NoteControls>
          ) : (
            body
          )}
          {item.edited === null ? null : (
            <p className="small ticket-msg__meta">
              Edited{item.edited.byName === null ? "" : ` by ${item.edited.byName}`},{" "}
              <When at={item.edited.at} now={now} />.
            </p>
          )}
        </div>
      </li>
    );
  }

  if (item.kind === "reply") {
    const deliveryId = `${id}-delivery`;
    return (
      <li className="ticket-item ticket-item--reply">
        <div className="ticket-msg ticket-msg--reply">
          <h2 id={id} className="ticket-msg__heading">
            Reply from {item.author.name}, <When at={item.at} now={now} />
          </h2>
          <MarkupView blocks={item.blocks} className="ticket-msg__body" />
          <Files files={item.attachments} label="Files sent with this reply" />
          <p
            id={deliveryId}
            className="small ticket-msg__meta"
            data-delivery={item.delivery?.state ?? "none"}
          >
            {deliverySentence(item.delivery, item.recipient, item.canRetry)}
          </p>
          {item.canRetry && canReply ? (
            <RetryReply ticketId={ticketId} itemId={item.id} describedBy={deliveryId} />
          ) : null}
        </div>
      </li>
    );
  }

  return (
    <li className="ticket-item ticket-item--message">
      <div className="ticket-msg ticket-msg--person">
        <h2 id={id} className="ticket-msg__heading">
          From {item.author.name}, <When at={item.at} now={now} />
        </h2>
        <MarkupView blocks={item.blocks} className="ticket-msg__body" />
        <ReceivedFiles files={item.receivedFiles} />
        {item.fromAddress === null || item.fromAddress === contact ? null : (
          <p className="small ticket-msg__meta">
            {otherAddressSentence(item.fromAddress, contact)}
          </p>
        )}
      </div>
    </li>
  );
}

export function TicketThread({ items, olderLeftOut, ...rest }: TicketThreadProps) {
  const spoken = items.filter((item) => item.kind !== "event").length;
  return (
    <>
      {olderLeftOut <= 0 ? null : (
        <p className="small ticket-thread__older">
          {olderItemsSentence(olderLeftOut, items.length)}
        </p>
      )}
      <ol
        className="ticket-thread"
        role="list"
        aria-label={`Conversation, ${spoken} ${spoken === 1 ? "message" : "messages"}, oldest first`}
      >
        {items.map((item) => (
          <Item key={item.id} item={item} {...rest} />
        ))}
      </ol>
    </>
  );
}
