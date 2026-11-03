// ============================================================================================
//  operator.ts — the single signed-in identity the console writes evidence under.
//
//  Every audit row, profile card, export stamp, guardrail notice and sign-out confirmation
//  names this operator. It used to be re-typed per screen, and the copies disagreed: the rail
//  said Marcus George, the menu said alex.chen@, Profile said Alex Chen, and the logout modal
//  ended "your active session as Sarah J.". One source of truth keeps that from coming back.
// ============================================================================================

export const OPERATOR = {
  /** Given name and surname, spelled exactly as the cryptographic vault records it. */
  name: 'Marcus George',
  /** Initials tile when no headshot is active; doubles as the avatar sentinel value. */
  initials: 'MG',
  email: 'marcus.george@aethos.internal',
  /** Clearance as the chrome labels it. */
  clearance: 'Super Admin',
  /** Clearance as the vault codes it. */
  role: 'SUPER ADMIN',
  /** Surname-initial form, the way thread authors and upload stamps sign inside logs and conversations. */
  short: 'Marcus G.',
  ip: '192.168.1.42',
  origin: 'Colombo, LK',
  /** The node this session signs against — the primary warehouse, not a boutique. */
  node: 'Central Logistics Hub',
  nodeCode: '#NODE-LK-01',
  headshot: '/assets/brand/marcus_george_headshot.png',
} as const;

/** `Marcus George (Super Admin)` — the actor form the screen-level logs already write. */
export const ACTOR = `${OPERATOR.name} (${OPERATOR.clearance})`;

/** Avatar sentinel: this exact string means "no photo", and the shell renders the initials tile. */
export const NO_AVATAR = OPERATOR.initials;
