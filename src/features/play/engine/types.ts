import type { PlayOptions } from "../../../storage/progress";

export interface PlaySession {
  deckId: string;
  /** Card ids in play order. Hidden cards are already removed. */
  order: string[];
  /** Index into `order` of the current card. Equals `order.length` when finished. */
  position: number;
  hiddenCardIds: string[];
  turnIndex: number;
  /**
   * 0 or 1: which of two named players answers first on the first card. The two
   * then swap who starts on every card. Ignored with any other player count.
   */
  firstStarterIndex: number;
  /**
   * Seeds the random answerer when `options.isRandomTurns` is on, so Previous, resume and
   * restore show the same player. 0 for games saved before random turns existed.
   */
  turnSeed: number;
  options: PlayOptions;
  startedAt: number;
  /** Card ids in `order` skipped once in this game: a second skip hides them. Saved with the game. */
  skippedCardIds: string[];
  keptDeckVersion?: string;
}

export type PlayAction =
  | { type: "next" }
  | { type: "previous" }
  /** Moves the current card to the end of the order, before any closing cards. A card skipped before is hidden instead. */
  | { type: "skip"; closingCardIds?: readonly string[] }
  /** "Not today": removes the current card from the order for this session. */
  | { type: "hide" }
  /** 18+ Pass: same effect as hide. */
  | { type: "pass" }
  /** A new game: new order, new first starter and new turn seed. */
  | {
      type: "restart";
      order: string[];
      firstStarterIndex: number;
      turnSeed: number;
    };
