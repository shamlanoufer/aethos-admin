// Email template authoring mock data: the content layer behind GROWTH > Notifications > Email Templates.
// Settings > SMTP owns the relay (host, credentials, sender identity); this module owns what that relay actually
// puts in the envelope once an event fires. There is no backend, so the seed is loaded into local state once by
// Notifications.tsx and every save, publish or pause is mocked there and confirmed through the shell's toast.
// Bodies are plain text carrying {{token}} variables, and every preview resolves them against this module's own
// single sample record, so no screen has to scatter invented values through its JSX.
import { ASSIGNEES, NOTIF_NOW, rel } from './notificationsData';
import { ACTOR, OPERATOR } from './operator';
import { CURRENCIES, WEBHOOK_CONFIG, eventStamp, initialEntity, initialSmtp, initialStoreNodes } from './settingsData';

// ------------------------------------------------------------------ shared event identifiers

/**
 * Event keys are the console's shared identifiers, not this module's private vocabulary: `shipment.dispatched` is
 * subscribed verbatim on the Settings > SMTP webhook (`WEBHOOK_CONFIG.events`) and every other key is written in
 * that same dotted-lowercase form, so the relay's subscription list and the author's template list cannot drift
 * into two parallel names for one event. The human labels reuse the names the dispatch log already files these
 * sends under, so a log row and the template behind it agree about what the event is called.
 */
export type TemplateEventKey =
  | 'order.placed'
  | 'payment.failed'
  | 'shipment.dispatched'
  | 'delivery.completed'
  | 'refund.settled'
  | 'account.password_reset'
  | 'inquiry.received'
  | 'cart.abandoned'
  | 'loyalty.tier_changed';

/** The webhook's own subscription list, re-exported so the tab can name where the identifiers come from. */
export const SUBSCRIBED_EVENTS = WEBHOOK_CONFIG.events;

// ------------------------------------------------------------------ sender identity, entity and money

// The From name, reply-to mailbox, legal entity and hub address are quoted from the Settings records the console
// ships with rather than retyped here, so the envelope in a preview matches the relay's own sender identity.
// Each screen holds its own copy of that record in local state, so a relay edit on Settings is not mirrored live.
const SENDER = initialSmtp();
const ENTITY = initialEntity();
const HUB = initialStoreNodes().find((n) => n.id === ENTITY.hubId) ?? initialStoreNodes()[0];

/** Index 0 of the settings currency list is the console's default store currency, which this store prices in. */
const BASE = CURRENCIES[0];

/** Money the way the storefront prints it: `LKR 40,550`, whole rupees, no cents. */
export const money = (n: number): string => `${BASE.code} ${Math.round(n).toLocaleString('en-US')}`;

/**
 * The delivery identity a preview shows. Read as a function, so the panel is quoting the sender record on
 * Settings > SMTP rather than a name typed into this file.
 */
export const senderIdentity = (): { fromName: string; fromEmail: string; replyTo: string } => ({
  fromName: SENDER.fromName,
  fromEmail: SENDER.fromEmail,
  replyTo: SENDER.replyTo,
});

/** Where a customer leaves promotional alerts. Transactional sends never carry this link. */
const ALERT_PREFERENCES_URL = 'https://aethos.com/account/alert-preferences';

// ------------------------------------------------------------------ variables

/** One {{token}} the relay substitutes at send time. */
export interface EmailVariable {
  /** The token exactly as it is typed into the subject or body, braces included. */
  token: string;
  /** Caption on the insert-variable control. */
  label: string;
  /** Where the value comes from when the relay renders the send, so the operator is not guessing. */
  source: string;
}

const v = (name: string, label: string, source: string): EmailVariable => ({ token: `{{${name}}}`, label, source });

/** Variables every template can address, whatever the event. */
const COMMON_VARS: EmailVariable[] = [
  v('customer_name', 'Customer name', 'Account record, or the order contact'),
  v('customer_email', 'Customer email', 'Account record · the mailbox the send goes to'),
  v('store_name', 'Storefront name', 'Sender display name from Settings > SMTP'),
  v('node', 'Fulfillment node', 'The hub the order routes to'),
  v('support_phone', 'Concierge phone', 'Storefront hotline, 08:30-19:00 Colombo time'),
  v('support_email', 'Support mailbox', 'Reply-To address from Settings > SMTP'),
];

/** The variables available per event. The insert control lists only these, so an operator cannot address a field the relay does not have. */
export const EMAIL_VARIABLES: Record<TemplateEventKey, EmailVariable[]> = {
  'order.placed': [
    v('order_id', 'Order number', 'Orders ledger display number'),
    v('order_date', 'Order date', 'Colombo wall time the order was placed'),
    v('items', 'Line items', 'One line per SKU: quantity, name, line value'),
    v('total', 'Order total', 'Line items plus delivery, in store currency'),
    v('payment_method', 'Payment rail', 'PayHere card, or Cash on Delivery'),
    v('shipping_address', 'Delivery address', 'Address captured at checkout'),
    v('dispatch_note', 'Handling note', 'Rail-specific instruction: COD change, cold chain, gift wrap'),
  ],
  'payment.failed': [
    v('order_id', 'Order number', 'Orders ledger display number'),
    v('amount_due', 'Amount due', 'The declined intent amount, in store currency'),
    v('gateway', 'Gateway', 'Processor named in Settings > Payment Gateways'),
    v('decline_reason', 'Decline reason', 'Response text returned by the issuing bank'),
    v('retry_url', 'Retry link', 'Single-use hosted-page link, tied to this order'),
    v('hold_hours', 'Stock hold window', 'Hours the reserved units are held before release'),
  ],
  'shipment.dispatched': [
    v('order_id', 'Order number', 'Orders ledger display number'),
    v('carrier', 'Courier', 'Carrier assigned by the dispatch router'),
    v('awb', 'Waybill number', 'Carrier tracking number'),
    v('tracking_url', 'Tracking link', 'Carrier tracking page for this waybill'),
    v('eta', 'Expected delivery', 'Promised window on the carrier lane'),
    v('shipping_address', 'Delivery address', 'Address captured at checkout'),
  ],
  'delivery.completed': [
    v('order_id', 'Order number', 'Orders ledger display number'),
    v('carrier', 'Courier', 'Carrier that made the delivery'),
    v('delivered_at', 'Delivered at', 'Signed-for scan time, Colombo wall time'),
    v('signed_by', 'Signed for by', 'Name on the carrier proof of delivery'),
    v('shipping_address', 'Delivery address', 'Address the parcel was left at'),
  ],
  'refund.settled': [
    v('order_id', 'Order number', 'Orders ledger display number'),
    v('refund_amount', 'Refund amount', 'Settled refund value, in store currency'),
    v('refund_method', 'Refund rail', 'Original card via PayHere, RTGS, or wallet credit'),
    v('refund_ref', 'Bank reference', 'Settlement reference on the refund record'),
    v('refund_days', 'Days to clear', 'Acquirer clearing window for this rail'),
  ],
  'account.password_reset': [
    v('reset_url', 'Reset link', 'Single-use link issued against the account'),
    v('expires_in', 'Link expiry', 'Remaining life of the issued token'),
  ],
  'inquiry.received': [
    v('ticket_ref', 'Ticket reference', 'Inquiry number in the triage queue'),
    v('inquiry_subject', 'Inquiry subject', 'Subject line of the inbound email'),
    v('priority', 'Priority', 'Triage tier the router assigned'),
    v('agent_name', 'Assigned operator', 'Owner in the Notifications triage queue'),
  ],
  'cart.abandoned': [
    v('cart_items', 'Item count', 'Units left in the session'),
    v('cart_lead_item', 'Lead item', 'Highest-value line in the basket'),
    v('cart_value', 'Basket value', 'Held basket total, in store currency'),
    v('cart_url', 'Basket link', 'Deep link that restores the abandoned session'),
  ],
  'loyalty.tier_changed': [
    v('tier_old', 'Previous tier', 'Rank held before the move'),
    v('tier_new', 'New tier', 'Rank the member moved to'),
    v('points_balance', 'Points balance', 'Points on the member record'),
    v('tier_benefits', 'New benefits', 'Benefit list configured for the new rank'),
    v('tier_note', 'Personal note', 'A perk drawn from the history on the member record'),
    v('benefits_url', 'Benefits page', 'Member rewards dashboard'),
  ],
};

/** Every token the event can address: the common variables plus the event's own. */
export const variablesFor = (event: TemplateEventKey): EmailVariable[] => [...COMMON_VARS, ...EMAIL_VARIABLES[event]];

// ------------------------------------------------------------------ sample payload

/** One line of the sample basket; money fields are whole store currency. */
const SAMPLE_LINES: { name: string; qty: number; unit: number }[] = [
  { name: 'Kyoto Master Chawan (Glazed Stoneware)', qty: 1, unit: 18_400 },
  { name: 'Hand-Turned Whisk Stand (Celadon)', qty: 1, unit: 12_900 },
  { name: 'Ambrette Eau de Parfum 50ml', qty: 1, unit: 8_900 },
];

const SUBTOTAL = SAMPLE_LINES.reduce((a, l) => a + l.qty * l.unit, 0);
const DELIVERY = 350;

/** The basket rendered the way a receipt prints it: one line per SKU. */
const lineList = (lines: typeof SAMPLE_LINES): string => lines.map((l) => `${l.qty} × ${l.name} — ${money(l.qty * l.unit)}`).join('\n');

/**
 * Values every event shares. None of this resolves to a real ledger row: the order number sits above the retained
 * window (#ORD-9824 is the newest order the console still holds) so a preview can never be read as live data.
 * The storefront name is read off the relay's own sender display name rather than retyped.
 */
const COMMON_SAMPLE: Record<string, string> = {
  customer_name: 'Nimal Perera',
  customer_email: 'nimal.perera@gmail.com',
  store_name: SENDER.fromName.split(' ')[0],
  support_phone: '+94 81 222 4567',
  support_email: SENDER.replyTo,
  node: `${HUB.name}, Colombo 03`,
  order_id: '#ORD-9912',
  shipping_address: 'No. 42/3, Havelock Plaza, Havelock Town, Colombo 05',
};

/** One sample payload per event, all drawn from the same fictional basket and buyer above. */
const EVENT_SAMPLE: Record<TemplateEventKey, Record<string, string>> = {
  'order.placed': {
    items: lineList(SAMPLE_LINES),
    order_date: eventStamp(NOTIF_NOW - 16 * 60_000),
    payment_method: 'Cash on Delivery (COD)',
    total: money(SUBTOTAL + DELIVERY),
    dispatch_note: 'The courier calls before arriving. Please keep the exact amount ready — a COD rider cannot break a note above LKR 2,000.',
  },
  'payment.failed': {
    amount_due: money(SUBTOTAL + DELIVERY),
    gateway: 'PayHere',
    decline_reason: 'Do Not Honor (issuer-side block; the card itself is active)',
    retry_url: 'https://payhere.example/aethos/pay/9d41c0',
    hold_hours: '24',
  },
  'shipment.dispatched': {
    carrier: 'DHL Express',
    awb: 'DHL-9912-4407-LK',
    tracking_url: 'https://tracking.example/dhl/DHL-9912-4407-LK',
    eta: 'Within 2 working days, before 18:00',
  },
  'delivery.completed': {
    carrier: 'DHL Express',
    delivered_at: eventStamp(NOTIF_NOW - 42 * 60_000),
    signed_by: 'S. Perera (residence)',
  },
  'refund.settled': {
    refund_amount: money(12_900),
    refund_ref: 'REF-4419',
    refund_method: 'RTGS transfer · Commercial Bank of Sri Lanka',
    refund_days: '3',
  },
  'account.password_reset': {
    reset_url: 'https://aethos.com/account/reset?t=8f41c07a',
    expires_in: '30 minutes',
  },
  'inquiry.received': {
    ticket_ref: '#INQ-4820',
    inquiry_subject: 'Glaze variation on the second piece received',
    priority: 'Standard · 4h SLA',
    agent_name: ASSIGNEES[1],
  },
  'cart.abandoned': {
    cart_items: '3',
    cart_lead_item: SAMPLE_LINES[0].name,
    cart_value: money(SUBTOTAL),
    cart_url: 'https://aethos.com/cart/restore?k=7c19ae',
  },
  'loyalty.tier_changed': {
    tier_old: 'Gold',
    tier_new: 'Platinum',
    points_balance: '18,240',
    tier_benefits: 'Free island-wide courier · atelier preview invitations · 5% point credit on every order',
    tier_note: 'Your two reserved celadon whisk stands now ship free instead of on the standard courier lane.',
    benefits_url: 'https://aethos.com/account/rewards',
  },
};

/** The payload a preview renders against: the shared record plus the event's own fields. */
export const sampleFor = (event: TemplateEventKey): Record<string, string> => ({ ...COMMON_SAMPLE, ...EVENT_SAMPLE[event] });

// ------------------------------------------------------------------ rendering

/** Copy after substitution, plus anything the payload could not resolve. */
export interface RenderedBody {
  text: string;
  /** Bare token names found in the text with no value in the payload. The preview flags these instead of hiding them. */
  unresolved: string[];
}

/** Every token present in a piece of copy, braces included. */
export const tokensIn = (text: string): string[] => text.match(/\{\{\w+\}\}/g) ?? [];

const substitute = (text: string, payload: Record<string, string>): RenderedBody => {
  const unresolved = new Set<string>();
  const out = text.replace(/\{\{(\w+)\}\}/g, (whole, name: string) => {
    const value = payload[name];
    if (value === undefined) unresolved.add(name);
    return value ?? whole;
  });
  return { text: out, unresolved: [...unresolved] };
};

/** Render authored subject or body copy against this event's sample payload. */
export const renderBody = (text: string, event: TemplateEventKey): RenderedBody => substitute(text, sampleFor(event));

/** Whether a field is empty or whitespace only, which the relay would refuse to send. */
export const isBlank = (text: string): boolean => text.trim().length === 0;

/** Tokens a body uses that this event does not define, so the send would carry them to the customer literally. */
export const unknownTokens = (body: string, event: TemplateEventKey): string[] =>
  tokensIn(body).filter((token) => !variablesFor(event).some((x) => x.token === token));

// ------------------------------------------------------------------ compliance reality

/**
 * Why a send exists, which is what decides what has to sit under the fold. A receipt is not a campaign: it carries
 * no unsubscribe link and goes out whether or not the customer left promotional alerts switched on.
 */
export type TemplateCompliance = 'transactional' | 'promotional' | 'internal';

export const COMPLIANCE: Record<TemplateCompliance, { label: string; chip: string; dot: string; needsUnsubscribe: boolean; footer: string }> = {
  transactional: {
    label: 'Transactional',
    chip: 'bg-sky-100 text-sky-800',
    dot: 'bg-sky-600',
    needsUnsubscribe: false,
    footer:
      '{{store_name}} sends this because of an action on your account. It is delivered even if promotional alerts are switched off, and it carries no unsubscribe link. Questions: {{support_email}} · {{support_phone}}.\nRegistered entity: {{legal_name}}, {{legal_address}}.',
  },
  promotional: {
    label: 'Promotional',
    chip: 'bg-amber-100 text-amber-800',
    dot: 'bg-[#f49320]',
    needsUnsubscribe: true,
    footer:
      'You are receiving this because your account is opted in to {{store_name}} alerts. Leave them any time: {{unsubscribe_url}}\nRegistered entity: {{legal_name}}, {{legal_address}}.',
  },
  internal: {
    label: 'Internal only',
    chip: 'bg-violet-100 text-violet-700',
    dot: 'bg-violet-600',
    needsUnsubscribe: false,
    footer: 'Internal staff alert. Never delivered to a customer mailbox, so no customer-facing unsubscribe applies.',
  },
};

/**
 * The block the relay appends below the authored copy. It comes from the compliance record rather than the body,
 * which is why the editor draws it read-only: an operator cannot delete a footer the storefront owes.
 */
export const complianceBlock = (t: EmailTemplate): RenderedBody =>
  substitute(COMPLIANCE[t.compliance].footer, {
    ...sampleFor(t.event),
    // The preferences link only exists on a send that is allowed to be promotional.
    ...(COMPLIANCE[t.compliance].needsUnsubscribe ? { unsubscribe_url: ALERT_PREFERENCES_URL } : {}),
    legal_name: ENTITY.legalName,
    legal_address: HUB.address,
  });

// ------------------------------------------------------------------ the record

/** A live row is what the relay sends; a draft is held back until an operator publishes it. */
export type TemplateStatus = 'live' | 'draft';

export const STATUS_META: Record<TemplateStatus, { label: string; chip: string; dot: string }> = {
  live: { label: 'Live', chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600' },
  draft: { label: 'Draft', chip: 'bg-slate-200 text-slate-700', dot: 'bg-slate-500' },
};

/** One row of a template's edit history: who changed it, when, and what the change actually was. */
export interface TemplateVersion {
  id: string;
  /** Derived by comparing the committed copy against the row, never taken from what the operator meant to do. */
  note: string;
  by: string;
  at: number;
}

/** One per-event email template, as the tab renders it. */
export interface EmailTemplate {
  id: string;
  event: TemplateEventKey;
  /** Human event name, shared with the dispatch log and Settings > SMTP. */
  eventLabel: string;
  subject: string;
  body: string;
  status: TemplateStatus;
  /** Who committed the copy currently on the row. */
  updatedBy: string;
  /** Epoch ms of that commit, measured against the screen's frozen clock. */
  updatedAt: number;
  /** Who receives it, so a desk alert is never mistaken for a customer send. */
  audience: string;
  /** The pipeline the send rides. */
  channel: string;
  compliance: TemplateCompliance;
  /** Plain-language cost of holding this send back, used by the pause dialog and the button titles. */
  holdWarning: string;
  /** The copy the console ships with, and the only restore point the tab offers. */
  defaultSubject: string;
  defaultBody: string;
  /** Edit history, newest first. The console keeps who changed what and when; the shipped copy is the only archived text. */
  versions: TemplateVersion[];
}

/** Minutes before the console's frozen now, as an epoch ms. */
const ago = (min: number): number => NOTIF_NOW - min * 60_000;

/** Relative form for the list. A row written this session reads "Just now" rather than "0m ago". */
export const agoLabel = (ms: number): string => (ms >= NOTIF_NOW ? 'Just now' : rel(Math.round((NOTIF_NOW - ms) / 60_000)));

/** Absolute form, in the store's own zone, for the version history. */
export const stampLabel = (ms: number): string => eventStamp(ms);

/** Seed shape: the copy plus its history, oldest edit last so the newest row reads as the last touch. */
interface Seed {
  id: string;
  event: TemplateEventKey;
  eventLabel: string;
  status: TemplateStatus;
  compliance: TemplateCompliance;
  audience: string;
  channel: string;
  holdWarning: string;
  subject: string;
  body: string;
  /** Newest first; the final entry is the shipped import. */
  edits: { agoMin: number; by: string; note: string }[];
}

const SEEDS: Seed[] = [
  {
    id: 'tpl-order-placed',
    event: 'order.placed',
    eventLabel: 'Order Placed',
    status: 'live',
    compliance: 'transactional',
    audience: 'Buyer · the contact email on the order',
    channel: `Email SMTP · ${SENDER.fromName}`,
    holdWarning: 'Order confirmations stop going out, and every COD buyer loses the only written record of the amount the rider will collect.',
    subject: 'Order {{order_id}} confirmed — thank you',
    body: `Hi {{customer_name}},

Thank you for ordering from {{store_name}}. We have taken order {{order_id}} and it is being picked at {{node}}.

{{items}}

Order placed: {{order_date}}
Payment method: {{payment_method}}
Delivery to: {{shipping_address}}
Total: {{total}}

{{dispatch_note}}

You will get a separate email with the courier tracking link the moment the parcel leaves the hub. There is nothing we need from you right now.

Questions about this order? Reply to this email, or call {{support_phone}} between 08:30 and 19:00, Colombo time.

— {{store_name}} Concierge`,
    edits: [
      { agoMin: 96, by: OPERATOR.short, note: 'Subject shortened for the mobile inbox preview' },
      { agoMin: 460, by: ASSIGNEES[1], note: 'Body rewritten · COD change note added' },
      { agoMin: 3 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' },
    ],
  },
  {
    id: 'tpl-payment-failed',
    event: 'payment.failed',
    eventLabel: 'Failed Payment Retry Alert',
    status: 'live',
    compliance: 'transactional',
    audience: 'Buyer · the contact email on the payment intent',
    channel: `Email SMTP · ${SENDER.fromName}`,
    holdWarning: 'Declined cards stop being retried, so the order sits unconfirmed and the reserved stock is released without the buyer ever being told.',
    subject: 'We could not take payment for {{order_id}} — retry here',
    body: `Hi {{customer_name}},

The {{gateway}} charge of {{amount_due}} for order {{order_id}} was declined, so the order is not confirmed yet. We are holding your stock for another {{hold_hours}} hours.

Reason returned by the issuing bank: {{decline_reason}}

Try another card, or switch to Cash on Delivery, here:
{{retry_url}}

The link is good for one retry and is tied to this order alone. Card details are entered on the {{gateway}} hosted page — nothing is typed into, or stored by, our storefront.

If the retry fails a second time the concierge desk will call you on the number on the order within one working hour. Or call {{support_phone}}.

— {{store_name}} Concierge`,
    edits: [
      { agoMin: 1_450, by: ASSIGNEES[2], note: 'Body rewritten · hosted-page privacy line added' },
      { agoMin: 12 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' },
    ],
  },
  {
    id: 'tpl-shipment-dispatched',
    event: 'shipment.dispatched',
    eventLabel: 'Shipment Dispatched',
    status: 'live',
    compliance: 'transactional',
    audience: 'Buyer · the contact email on the order',
    channel: 'Email SMTP · transactional relay · webhook mirror',
    holdWarning: 'Buyers lose their tracking link and their first-attempt window, which is the largest single driver of missed-delivery tickets in the queue.',
    subject: '{{order_id}} has left {{node}} — track it with {{carrier}}',
    body: `Hi {{customer_name}},

Order {{order_id}} has been dispatched from {{node}} and handed to {{carrier}} today.

Tracking number: {{awb}}
Track your parcel: {{tracking_url}}
Expected delivery: {{eta}}

Delivery is to {{shipping_address}}. Please make sure somebody is available to sign for the parcel — a missed first attempt adds two working days, because the return leg runs through {{node}}.

Something missing or damaged when it arrives? Reply to this email within 48 hours and we will handle it from there.

— {{store_name}} Concierge`,
    edits: [
      { agoMin: 2_160, by: ASSIGNEES[1], note: 'Body rewritten · missed-attempt consequence added' },
      { agoMin: 30 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' },
    ],
  },
  {
    id: 'tpl-delivery-completed',
    event: 'delivery.completed',
    eventLabel: 'Delivery Completed',
    status: 'live',
    compliance: 'transactional',
    audience: 'Buyer · the contact email on the order',
    channel: 'Email SMTP · transactional relay',
    holdWarning: 'Buyers are never told the parcel was signed for, so a piece lost in transit goes unreported until the return window has already closed.',
    subject: 'Delivered: {{order_id}}',
    body: `Hi {{customer_name}},

{{carrier}} has delivered order {{order_id}} to {{shipping_address}}.

Delivered at: {{delivered_at}}
Signed for by: {{signed_by}}

Everything should match the packing slip in the box. If a piece arrived damaged, or is missing altogether, reply to this email within 48 hours with a photograph and we will send a replacement from {{node}} — you do not have to post the damaged item back first.

Thank you for buying from {{store_name}}.

— {{store_name}} Concierge`,
    edits: [{ agoMin: 21 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' }],
  },
  {
    id: 'tpl-refund-settled',
    event: 'refund.settled',
    eventLabel: 'Order Refund Receipt',
    status: 'live',
    compliance: 'transactional',
    audience: 'Buyer · the contact email on the refund record',
    channel: 'Email SMTP · transactional relay',
    holdWarning: 'Customers get no written proof of a settled refund, so the finance desk re-answers the same "where is my money" ticket every week.',
    subject: 'Refund {{refund_ref}} settled for {{order_id}}',
    body: `Hi {{customer_name}},

Refund {{refund_ref}} of {{refund_amount}} against order {{order_id}} has been settled.

Amount: {{refund_amount}}
Rail: {{refund_method}}
Bank reference: {{refund_ref}}
Expected to clear: within {{refund_days}} working days

There is nothing you need to do. If the credit has not reached you after {{refund_days}} working days, forward this email to {{support_email}} quoting {{order_id}} and we will trace it with the acquirer.

— {{store_name}} Concierge`,
    edits: [
      { agoMin: 3_800, by: ASSIGNEES[2], note: 'Body rewritten · RTGS rail wording for COD refunds' },
      { agoMin: 8 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' },
    ],
  },
  {
    id: 'tpl-password-reset',
    event: 'account.password_reset',
    eventLabel: 'Password Reset Request',
    status: 'live',
    compliance: 'transactional',
    audience: 'Account holder · the mailbox being reset',
    channel: 'Email SMTP · transactional relay',
    holdWarning: 'Nobody can reset their own password by email, so every lockout turns into a call to the concierge desk.',
    subject: 'Reset your {{store_name}} password',
    body: `Hi {{customer_name}},

We received a request to reset the password for {{customer_email}}.

Reset link: {{reset_url}}
This link expires in {{expires_in}} and works once only.

If you did not ask for this, do nothing. Ignoring the email changes nothing on your account and your current password keeps working. If you think someone else tried to reach your account, call {{support_phone}} and we will hold the account while we check it.

— {{store_name}} Account Security`,
    edits: [{ agoMin: 40 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' }],
  },
  {
    id: 'tpl-inquiry-received',
    event: 'inquiry.received',
    eventLabel: 'New Inquiry Received',
    status: 'live',
    compliance: 'internal',
    audience: 'Concierge desk · the assigned operator',
    channel: 'Email SMTP · internal distribution list',
    holdWarning: 'Inbound tickets stop reaching the assigned operator, so the SLA clock on the queue starts with nobody told a ticket exists.',
    subject: '{{ticket_ref}} · {{inquiry_subject}}',
    body: `New inquiry {{ticket_ref}}

Customer: {{customer_name}} ({{customer_email}})
Subject: {{inquiry_subject}}
Priority: {{priority}}

The ticket is already in the Notifications triage queue and its SLA clock has started. Reply from the console and the answer stays attached to the thread and the order.

Assigned to: {{agent_name}}`,
    edits: [
      { agoMin: 700, by: OPERATOR.short, note: 'Subject rewritten · ticket reference moved to the front' },
      { agoMin: 18 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' },
    ],
  },
  {
    id: 'tpl-cart-abandoned',
    event: 'cart.abandoned',
    eventLabel: 'Cart Abandonment Nudge',
    status: 'draft',
    compliance: 'promotional',
    audience: 'Account holder · opted in to cart reminders',
    channel: 'Email Broadcast · bulk pool',
    holdWarning: 'Recovery reminders stop going out for held baskets. Nothing already in a cart is lost; the sessions simply age out unrecovered.',
    subject: 'You left {{cart_lead_item}} in your basket',
    body: `Hi {{customer_name}},

You left {{cart_items}} items in your {{store_name}} basket, including {{cart_lead_item}}.

Your basket is held as it was for the next 72 hours, at {{cart_value}}. Nothing has been charged and no discount is applied — the price you saw is the price you get.

Pick up where you left off:
{{cart_url}}

Want a human to check stock for you first? The concierge desk is on {{support_phone}} between 08:30 and 19:00, Colombo time.`,
    edits: [
      { agoMin: 220, by: ASSIGNEES[1], note: 'Body rewritten · discount line removed pending sign-off' },
      { agoMin: 5 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' },
    ],
  },
  {
    id: 'tpl-loyalty-tier',
    event: 'loyalty.tier_changed',
    eventLabel: 'Loyalty Tier Upgrade',
    status: 'draft',
    compliance: 'promotional',
    audience: 'Member · opted in to the rewards programme',
    channel: 'Email Broadcast · bulk pool',
    holdWarning: 'Members are never told they moved up a tier, so the new benefits go unused until they ask about them months later.',
    subject: '{{customer_name}}, you are now {{tier_new}}',
    body: `Hi {{customer_name}},

You have moved from {{tier_old}} to {{tier_new}} with {{points_balance}} points on your account.

{{tier_new}} unlocks:
{{tier_benefits}}

{{tier_note}}

Full benefit list and point redemption: {{benefits_url}}

— The {{store_name}} Rewards Programme`,
    edits: [
      { agoMin: 55, by: ASSIGNEES[2], note: 'Body rewritten · benefit list held back for review' },
      { agoMin: 2 * 1440, by: 'System Auto-Daemon', note: 'Shipped copy imported' },
    ],
  },
];

/**
 * The shipped seed. Editor names come from the triage queue's own assignee roster, and the automated import rows
 * from the daemon name the audit ledger already uses, so the tab cannot cite an editor nobody employs. The two
 * drafts are the sends whose copy has not been signed off yet, which is why they read as drafts.
 */
export const initialTemplates = (): EmailTemplate[] =>
  SEEDS.map((s) => ({
    id: s.id,
    event: s.event,
    eventLabel: s.eventLabel,
    subject: s.subject,
    body: s.body,
    status: s.status,
    compliance: s.compliance,
    audience: s.audience,
    channel: s.channel,
    holdWarning: s.holdWarning,
    defaultSubject: s.subject,
    defaultBody: s.body,
    // The newest edit row is what the list reports as last touched.
    updatedBy: s.edits[0].by,
    updatedAt: ago(s.edits[0].agoMin),
    // Edits are held newest first, so the version number counts up from the oldest row and a commit always appends the highest.
    versions: s.edits.map((e, i) => ({ id: `${s.id}-v${s.edits.length - i}`, note: e.note, by: e.by, at: ago(e.agoMin) })),
  }));

// ------------------------------------------------------------------ writes

/** The pair of fields the editor commits. */
export type TemplatePatch = { subject: string; body: string };

/** Version rows are signed with the clearance the console writes all evidence under. */
const versionRow = (t: EmailTemplate, note: string): TemplateVersion => ({
  id: `${t.id}-v${t.versions.length + 1}`,
  note,
  by: ACTOR,
  at: NOTIF_NOW,
});

/**
 * Commits the editor's copy onto the row: the signed-in operator is stamped as the last touch, the console clock
 * stamps the instant, and one version row is appended saying what actually changed. Nothing else moves — status,
 * compliance and the shipped default copy are untouched.
 */
export const commitEdit = (t: EmailTemplate, patch: TemplatePatch): EmailTemplate => {
  const subjectChanged = patch.subject !== t.subject;
  const bodyChanged = patch.body !== t.body;
  const note = subjectChanged && bodyChanged ? 'Subject and body rewritten' : subjectChanged ? 'Subject rewritten' : 'Body rewritten';
  return {
    ...t,
    subject: patch.subject,
    body: patch.body,
    updatedBy: OPERATOR.short,
    updatedAt: NOTIF_NOW,
    versions: [versionRow(t, note), ...t.versions],
  };
};

/**
 * Moves a row between live and draft and appends the row that says so. The transition is refused on blank copy,
 * so a send can never be published that the relay would deliver empty.
 */
export const markStatus = (t: EmailTemplate, status: TemplateStatus): EmailTemplate => {
  if (t.status === status || isBlank(t.subject) || isBlank(t.body)) return t;
  return {
    ...t,
    status,
    updatedBy: OPERATOR.short,
    updatedAt: NOTIF_NOW,
    versions: [versionRow(t, status === 'live' ? 'Published to the live relay' : 'Sending paused by operator'), ...t.versions],
  };
};

/** Whether a live row can be published as it stands: unsaved edits stay off the wire until they are committed. */
export const publishBlocker = (t: EmailTemplate, dirty: boolean): string | null => {
  if (t.status === 'live') return null;
  if (dirty) return 'Save the edits first · the relay sends the saved copy, not what is in the editor.';
  if (isBlank(t.subject) || isBlank(t.body)) return 'The subject and body both have to hold text before this can go live.';
  return null;
};

/** The copy the restore action reverts to. */
export const defaultCopy = (t: EmailTemplate): TemplatePatch => ({ subject: t.defaultSubject, body: t.defaultBody });

/** Filter pills and the tab badge count off the array the screen is holding, never a literal. */
export const countByStatus = (list: EmailTemplate[], status: TemplateStatus): number => list.filter((t) => t.status === status).length;
