import { describe, expect, it } from "vitest";
import type { Card } from "../../content/types";
import { findDeckChange, getDeckVersion } from "./deckChange";
import {
  makeCard,
  makeDeck,
  makeOptions,
  makeSeededRandom,
} from "./engine/engine.testUtils";
import { createSession, playReducer } from "./engine/playReducer";
import { progressToSession, sessionToProgress } from "./engine/selectors";
import type { PlaySession } from "./engine/types";
import { applyOptionsToSession } from "./playSession";

const makeClosingCard = (id: string, level: Card["level"]): Card => ({
  ...makeCard(id, level),
  isClosing: true,
});

const risingCards = [
  makeCard("a-001", 1),
  makeCard("a-002", 1),
  makeCard("a-003", 1),
  makeCard("a-004", 2),
  makeCard("a-005", 2),
  makeCard("a-006", 2),
  makeCard("a-007", 3),
  makeCard("a-008", 3),
];
const closingCards = [makeClosingCard("a-009", 2), makeClosingCard("a-010", 1)];
const deck = makeDeck([...risingCards, ...closingCards]);
const deckOrder = deck.cards.map((card) => card.id);

const startGame = (patch: Partial<PlaySession> = {}): PlaySession => ({
  ...createSession(deck, makeOptions(), 100, makeSeededRandom(7)),
  ...patch,
});

const startShuffledGame = (order: string[]): PlaySession =>
  startGame({ order, options: makeOptions({ isShuffled: true }) });

const reorderDeck = (order: string[]) =>
  makeDeck(
    order.map((cardId) => {
      const card = deck.cards.find((deckCard) => deckCard.id === cardId);
      if (!card) throw new Error(`Missing test card ${cardId}`);
      return card;
    })
  );

describe("getDeckVersion", () => {
  it("changes with a card id, the order, a level or the closing flag", () => {
    const [firstCard, secondCard] = [
      makeCard("a-001", 1),
      makeCard("a-002", 1),
    ];
    const versions = [
      [firstCard, secondCard],
      [secondCard, firstCard],
      [firstCard],
      [firstCard, { ...secondCard, level: 2 as const }],
      [firstCard, { ...secondCard, isClosing: true }],
    ].map((cards) => getDeckVersion(makeDeck(cards)));
    expect(new Set(versions).size).toBe(versions.length);
  });

  it("stays the same when only the text changes", () => {
    const rewordedDeck = makeDeck(
      deck.cards.map((card) => ({
        ...card,
        text: { en: "Reworded", pt: "Reescrita" },
      }))
    );
    expect(getDeckVersion(rewordedDeck)).toBe(getDeckVersion(deck));
  });
});

describe("findDeckChange", () => {
  it("finds nothing when the deck is the one the game was dealt from", () => {
    expect(findDeckChange(deck, startGame())).toBeUndefined();
    expect(findDeckChange(deck, startGame({ position: 4 }))).toBeUndefined();
  });

  it("finds a new card", () => {
    const longerDeck = makeDeck([...risingCards, makeCard("a-011", 3)]);
    expect(findDeckChange(longerDeck, startGame())).toBe("new-cards");
  });

  it("names new cards first when the order changed too", () => {
    const changedDeck = makeDeck([
      ...[...risingCards].reverse(),
      makeCard("a-011", 3),
    ]);
    expect(findDeckChange(changedDeck, startGame())).toBe("new-cards");
  });

  it("ignores a new card below the start level, but not a new closing card", () => {
    const options = makeOptions({ startLevel: 2 });
    const session = createSession(deck, options, 100, makeSeededRandom(7));
    expect(
      findDeckChange(makeDeck([makeCard("a-011", 1), ...deck.cards]), session)
    ).toBeUndefined();
    expect(
      findDeckChange(
        makeDeck([...deck.cards, makeClosingCard("a-011", 1)]),
        session
      )
    ).toBe("new-cards");
  });

  it("does not take a hidden card for a new one", () => {
    const session = playReducer(startGame(), { type: "hide" });
    expect(session.hiddenCardIds).toEqual(["a-001"]);
    expect(findDeckChange(deck, session)).toBeUndefined();
  });

  it("finds nothing when a card was only removed", () => {
    const shorterDeck = makeDeck(
      deck.cards.filter((card) => card.id !== "a-005")
    );
    expect(findDeckChange(shorterDeck, startGame())).toBeUndefined();
  });

  it("finds a new curated order among the cards to come", () => {
    const reorderedDeck = reorderDeck([
      "a-001",
      "a-003",
      "a-002",
      ...deckOrder.slice(3),
    ]);
    expect(findDeckChange(reorderedDeck, startGame())).toBe("new-order");
  });

  it("ignores a new order among the played cards and the current one", () => {
    const reorderedDeck = reorderDeck([
      "a-003",
      "a-001",
      "a-002",
      ...deckOrder.slice(3),
    ]);
    expect(
      findDeckChange(reorderedDeck, startGame({ position: 2 }))
    ).toBeUndefined();
  });

  it("does not take a skipped card at the end for a new order", () => {
    const session = playReducer(startGame(), {
      type: "skip",
      closingCardIds: ["a-009", "a-010"],
    });
    expect(session.order.slice(-3)).toEqual(["a-001", "a-009", "a-010"]);
    expect(findDeckChange(deck, session)).toBeUndefined();
  });

  it("does not take a shuffled order inside a level for a new order", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = createSession(
        deck,
        makeOptions({ isShuffled: true }),
        100,
        makeSeededRandom(seed)
      );
      expect(findDeckChange(deck, session)).toBeUndefined();
    }
  });

  it("finds a shuffled card whose level changed", () => {
    const session = startShuffledGame(deckOrder);
    const changedDeck = makeDeck(
      deck.cards.map((card) =>
        card.id === "a-002" ? { ...card, level: 3 } : card
      )
    );
    expect(findDeckChange(changedDeck, session)).toBe("new-order");
  });

  it("finds a closing card that is not last in a shuffled saved order", () => {
    const session = startShuffledGame([
      "a-001",
      "a-009",
      ...deckOrder.slice(1, 8),
      "a-010",
    ]);
    expect(findDeckChange(deck, session)).toBe("new-order");
  });

  it("finds closing cards that swapped places, shuffled or not", () => {
    const swappedDeck = reorderDeck([
      ...deckOrder.slice(0, 8),
      "a-010",
      "a-009",
    ]);
    expect(findDeckChange(swappedDeck, startGame())).toBe("new-order");
    expect(findDeckChange(swappedDeck, startShuffledGame(deckOrder))).toBe(
      "new-order"
    );
  });

  it("finds nothing after shuffle is switched off mid-game", () => {
    const session: PlaySession = {
      ...startShuffledGame([
        "a-003",
        "a-002",
        "a-001",
        "a-006",
        "a-004",
        "a-005",
        ...deckOrder.slice(6),
      ]),
      position: 1,
    };
    const curatedSession = applyOptionsToSession(deck, session, makeOptions());
    expect(curatedSession.order.slice(0, 4)).toEqual([
      "a-003",
      "a-002",
      "a-001",
      "a-004",
    ]);
    expect(findDeckChange(deck, curatedSession)).toBeUndefined();
  });

  it("finds nothing after going back past the card where shuffle was switched off", () => {
    const session: PlaySession = {
      ...startShuffledGame([
        "a-003",
        "a-002",
        "a-001",
        "a-006",
        "a-004",
        "a-005",
        ...deckOrder.slice(6),
      ]),
      position: 2,
    };
    const curatedSession = applyOptionsToSession(deck, session, makeOptions());
    expect(
      findDeckChange(deck, { ...curatedSession, position: 0 })
    ).toBeUndefined();
  });

  it("still finds new cards after only the players change", () => {
    const longerDeck = makeDeck([...deck.cards, makeCard("a-011", 3)]);
    const renamedSession = applyOptionsToSession(
      longerDeck,
      startGame({ position: 1 }),
      makeOptions({ players: ["Ana", "Rui"] })
    );
    expect(findDeckChange(longerDeck, renamedSession)).toBe("new-cards");
  });

  it("finds nothing after the start level is raised mid-game", () => {
    const raisedSession = applyOptionsToSession(
      deck,
      startGame({ position: 1 }),
      makeOptions({ startLevel: 3 })
    );
    expect(raisedSession.order).not.toContain("a-003");
    expect(findDeckChange(deck, raisedSession)).toBeUndefined();
  });

  it("stays quiet about a kept version, until the deck changes again", () => {
    const longerDeck = makeDeck([...deck.cards, makeCard("a-011", 3)]);
    const keptSession = progressToSession(
      sessionToProgress(
        startGame({ keptDeckVersion: getDeckVersion(longerDeck) }),
        200
      )
    );
    expect(findDeckChange(longerDeck, keptSession)).toBeUndefined();

    const evenLongerDeck = makeDeck([
      ...longerDeck.cards,
      makeCard("a-012", 3),
    ]);
    expect(findDeckChange(evenLongerDeck, keptSession)).toBe("new-cards");
  });
});
