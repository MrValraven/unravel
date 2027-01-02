import type { Card, Deck } from "../../../content/types";
import type { PlayOptions } from "../../../storage/progress";
import { buildOrder } from "./buildOrder";
import type { PlayAction, PlaySession } from "./types";

/** A non-negative 31-bit integer, so it survives a save as a plain JSON number. */
const pickTurnSeed = (random: () => number): number =>
  Math.floor(random() * 2 ** 31);

/** 0 or 1, so either of two named players can start the game. */
const pickFirstStarterIndex = (random: () => number): number =>
  Math.min(1, Math.max(0, Math.floor(random() * 2)));

export function createSession(
  deck: Deck,
  options: PlayOptions,
  now: number,
  random: () => number = Math.random
): PlaySession {
  // The order draws from `random` first, then the first starter, then the turn seed,
  // so a seeded order and starter stay the same as before.
  const order = buildOrder(deck.cards, options, random);
  const firstStarterIndex = pickFirstStarterIndex(random);
  const turnSeed = pickTurnSeed(random);
  return {
    deckId: deck.id,
    order,
    position: 0,
    hiddenCardIds: [],
    turnIndex: 0,
    firstStarterIndex,
    turnSeed,
    options: { ...options, players: [...options.players] },
    startedAt: now,
    skippedCardIds: [],
  };
}

/**
 * A restart is a new game: a new order, a new first starter and a new turn
 * seed, drawn in the same sequence as `createSession`.
 */
export function createRestartAction(
  cards: Card[],
  options: PlayOptions,
  random: () => number = Math.random
): Extract<PlayAction, { type: "restart" }> {
  const order = buildOrder(cards, options, random);
  const firstStarterIndex = pickFirstStarterIndex(random);
  const turnSeed = pickTurnSeed(random);
  return { type: "restart", order, firstStarterIndex, turnSeed };
}

const removeItemAt = <Item>(items: Item[], itemIndex: number): Item[] => [
  ...items.slice(0, itemIndex),
  ...items.slice(itemIndex + 1),
];

const restartSession = (
  session: PlaySession,
  action: Extract<PlayAction, { type: "restart" }>
): PlaySession => {
  const { keptDeckVersion: _clearedDeckVersion, ...remainingSession } = session;
  return {
    ...remainingSession,
    order: [...action.order],
    position: 0,
    hiddenCardIds: [],
    turnIndex: 0,
    firstStarterIndex: action.firstStarterIndex,
    turnSeed: action.turnSeed,
    skippedCardIds: [],
  };
};

const assertUnreachable = (action: never): never => {
  throw new Error(`Unknown play action: ${JSON.stringify(action)}`);
};

const removeCurrentCard = (session: PlaySession): PlaySession => {
  const currentCardId = session.order[session.position];
  if (currentCardId === undefined) {
    return session;
  }
  return {
    ...session,
    order: removeItemAt(session.order, session.position),
    hiddenCardIds: [...session.hiddenCardIds, currentCardId],
    skippedCardIds: session.skippedCardIds.filter(
      (skippedCardId) => skippedCardId !== currentCardId
    ),
  };
};

const findEndBeforeClosingCards = (
  order: string[],
  position: number,
  closingCardIds: readonly string[]
): number => {
  let endIndex = order.length;
  while (endIndex > position) {
    const lastCardId = order[endIndex - 1];
    if (lastCardId === undefined || !closingCardIds.includes(lastCardId)) break;
    endIndex -= 1;
  }
  return endIndex;
};

const skipCurrentCard = (
  session: PlaySession,
  closingCardIds: readonly string[]
): PlaySession => {
  const currentCardId = session.order[session.position];
  if (currentCardId === undefined) {
    return session;
  }
  const remainingOrder = removeItemAt(session.order, session.position);
  const returnIndex = findEndBeforeClosingCards(
    remainingOrder,
    session.position,
    closingCardIds
  );
  // A card skipped before, or the last card before the closing ones, is hidden
  // instead: moving it to the end would leave the same card on screen.
  const wouldStayOnScreen = returnIndex === session.position;
  if (wouldStayOnScreen || session.skippedCardIds.includes(currentCardId)) {
    return removeCurrentCard(session);
  }
  return {
    ...session,
    order: [
      ...remainingOrder.slice(0, returnIndex),
      currentCardId,
      ...remainingOrder.slice(returnIndex),
    ],
    skippedCardIds: [...session.skippedCardIds, currentCardId],
  };
};

export function playReducer(
  session: PlaySession,
  action: PlayAction
): PlaySession {
  switch (action.type) {
    case "next":
      if (session.position >= session.order.length) {
        return session;
      }
      return {
        ...session,
        position: session.position + 1,
        turnIndex: session.turnIndex + 1,
      };
    case "previous":
      if (session.position <= 0) {
        return session;
      }
      return {
        ...session,
        position: session.position - 1,
        turnIndex: Math.max(0, session.turnIndex - 1),
      };
    case "skip":
      return skipCurrentCard(session, action.closingCardIds ?? []);
    case "hide":
    case "pass":
      return removeCurrentCard(session);
    case "restart":
      return restartSession(session, action);
    default:
      return assertUnreachable(action);
  }
}
