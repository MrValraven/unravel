import type { Card, IntensityLevel } from "../../../content/types";
import type { PlayOptions } from "../../../storage/progress";

const ascendingLevels: readonly IntensityLevel[] = [1, 2, 3];

/** Fisher-Yates shuffle on a copy of the list. */
const shuffleCards = (cards: Card[], random: () => number): Card[] => {
  const shuffledCards = [...cards];
  for (
    let cardIndex = shuffledCards.length - 1;
    cardIndex > 0;
    cardIndex -= 1
  ) {
    const swapIndex = Math.min(
      cardIndex,
      Math.floor(random() * (cardIndex + 1))
    );
    const heldCard = shuffledCards[cardIndex];
    const swappedCard = shuffledCards[swapIndex];
    if (heldCard === undefined || swappedCard === undefined) {
      continue;
    }
    shuffledCards[cardIndex] = swappedCard;
    shuffledCards[swapIndex] = heldCard;
  }
  return shuffledCards;
};

export const isPlayableFromLevel = (
  card: Card,
  startLevel: IntensityLevel
): boolean => card.isClosing === true || card.level >= startLevel;

/**
 * Cards with level >= startLevel, then the closing cards whatever their level.
 * Curated: deck order. Shuffled: shuffle inside each level, levels stay
 * ascending so intensity still rises. `random` is injectable for tests.
 */
export function buildOrder(
  cards: Card[],
  options: PlayOptions,
  random: () => number = Math.random
): string[] {
  const playableCards = cards.filter((card) =>
    isPlayableFromLevel(card, options.startLevel)
  );
  const closingCards = playableCards.filter((card) => card.isClosing);
  const risingCards = playableCards.filter((card) => !card.isClosing);
  const orderedCards = options.isShuffled
    ? ascendingLevels.flatMap((level) =>
        shuffleCards(
          risingCards.filter((card) => card.level === level),
          random
        )
      )
    : risingCards;
  return [...orderedCards, ...closingCards].map((card) => card.id);
}
