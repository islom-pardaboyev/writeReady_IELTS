/**
 * The cards a gift on /support-the-project is sent to. Card numbers here are
 * shown to everyone on purpose: they only receive money. Never add a card's
 * expiry date or CVV.
 *
 * The Humo card is also the one the payment popup on /pricing asks students to
 * pay to (components/pricing/PaymentModal.tsx).
 */
export interface SupportCard {
  /** Grouped in fours, as it is printed. */
  number: string;
  /** As printed on the card, shown under the number. */
  holder: string;
  /** The card's kind, after "WriteReady IELTS support ·". */
  kind: string;
}

export const UZS_CARD: SupportCard = { number: '9860 1666 5596 7700', holder: 'I. Pardaboyev', kind: 'Humo' };

/**
 * The Visa card that takes gifts in dollars. Until the owner adds it, the page
 * offers UZS only and the UZS/USD switch stays hidden.
 */
export const USD_CARD: SupportCard | null = null;
