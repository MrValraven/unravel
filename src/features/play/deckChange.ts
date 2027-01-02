import type { Card, Deck } from "../../content/types";
import { buildOrder, isPlayableFromLevel } from "./engine/buildOrder";
import type { PlaySession } from "./engine/types";

export type DeckChange = "new-cards" | "new-order";

export const getDeckVersion = (deck: Deck): string =>
  deck.cards
    .map((card) =>
      [card.id, card.level, card.isClosing ? "closing" : "open"].join(":")
    )
    .join("|");

const hasNewCards = (deck: Deck, session: PlaySession): boolean => {
  const knownCardIds = new Set([...session.order, ...session.hiddenCardIds]);
  return deck.cards.some(
    (card) =>
      isPlayableFromLevel(card, session.options.startLevel) &&
      !knownCardIds.has(card.id)
  );
};

const getCardsToCome = (deck: Deck, session: PlaySession): Card[] => {
  const cardsById = new Map(deck.cards.map((card) => [card.id, card]));
  const skippedCardIds = new Set(session.skippedCardIds);
  return session.order
    .slice(session.position + 1)
    .filter((cardId) => !skippedCardIds.has(cardId))
    .map((cardId) => cardsById.get(cardId))
    .filter((card) => card !== undefined);
};

const sortByRisingLevel = (cards: Card[]): Card[] =>
  [...cards].sort(
    (firstCard, secondCard) => firstCard.level - secondCard.level
  );

const hasNewOrder = (deck: Deck, session: PlaySession): boolean => {
  const cardsToCome = getCardsToCome(deck, session);
  const cardIdsToCome = new Set(cardsToCome.map((card) => card.id));
  const cardsInDeckOrder = deck.cards.filter((card) =>
    cardIdsToCome.has(card.id)
  );
  const cardsInExpectedOrder = session.options.isShuffled
    ? [
        ...sortByRisingLevel(cardsToCome.filter((card) => !card.isClosing)),
        ...cardsInDeckOrder.filter((card) => card.isClosing),
      ]
    : cardsInDeckOrder;
  const expectedOrder = buildOrder(cardsInExpectedOrder, {
    ...session.options,
    startLevel: 1,
    isShuffled: false,
  });
  return cardsToCome.some((card, index) => card.id !== expectedOrder[index]);
};

export const findDeckChange = (
  deck: Deck,
  session: PlaySession
): DeckChange | undefined => {
  if (session.keptDeckVersion === getDeckVersion(deck)) return undefined;
  if (hasNewCards(deck, session)) return "new-cards";
  if (hasNewOrder(deck, session)) return "new-order";
  return undefined;
};
