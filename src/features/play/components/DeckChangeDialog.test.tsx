import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { getBuiltinDeck } from "../../../content/decks";
import { resolveDeck } from "../../../content/resolveDeck";
import {
  CUSTOM_DECK_PREFIX,
  FAVOURITES_DECK_ID,
  type Deck,
} from "../../../content/types";
import { loadProgress, saveProgress } from "../../../storage/progress";
import { statsStore } from "../../../storage/stats";
import { getDeckVersion } from "../deckChange";
import { makeDeck, makeOptions } from "../engine/engine.testUtils";
import type { PlaySession } from "../engine/types";
import { createNewSession, restoreSession } from "../playSession";
import { PlayScreen } from "./PlayScreen";

const requireDeck = (deck: Deck | undefined): Deck => {
  if (!deck) throw new Error("Missing test deck");
  return deck;
};

const firstDate = requireDeck(getBuiltinDeck("first-date"));
const currentOrder = firstDate.cards.map((card) => card.id);
const cardCount = currentOrder.length;
const orderWithoutFourthCard = currentOrder.filter(
  (_cardId, cardIndex) => cardIndex !== 3
);
const orderWithSwappedCards = [
  ...currentOrder.slice(0, 3),
  ...currentOrder.slice(3, 5).reverse(),
  ...currentOrder.slice(5),
];

const saveGame = (deck: Deck, order: string[], position = 1) =>
  saveProgress({
    deckId: deck.id,
    order,
    position,
    hiddenCardIds: [],
    turnIndex: position,
    firstStarterIndex: 0,
    turnSeed: 42,
    skippedCardIds: [],
    options: makeOptions(),
    startedAt: 1000,
    updatedAt: 2000,
  });

const renderSession = (deck: Deck, session: PlaySession) => {
  const { unmount } = render(
    <MemoryRouter initialEntries={[`/play/${deck.id}`]}>
      <Routes>
        <Route
          path="/play/:deckId"
          element={<PlayScreen deck={deck} initialSession={session} />}
        />
      </Routes>
    </MemoryRouter>
  );
  return { user: userEvent.setup(), unmount };
};

const resumeSavedGame = (deck: Deck = firstDate) => {
  const progress = loadProgress();
  const session = progress ? restoreSession(deck, progress) : undefined;
  if (!session) throw new Error("No saved game to resume");
  return renderSession(deck, session);
};

const expectDialogClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

describe("DeckChangeDialog", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("asks when the deck has a card the saved game does not", () => {
    saveGame(firstDate, orderWithoutFourthCard);
    resumeSavedGame();
    expect(
      screen.getByRole("dialog", { name: "First Date has new cards" })
    ).toHaveAccessibleDescription(
      "Restart the deck to play the latest version. You will go back to the first card, or you can keep playing your saved game."
    );
    expect(screen.getByRole("button", { name: "Keep playing" })).toHaveFocus();
  });

  it("asks when the cards to come have a new order", () => {
    saveGame(firstDate, orderWithSwappedCards);
    resumeSavedGame();
    expect(
      screen.getByRole("dialog", { name: "First Date has a new order" })
    ).toBeInTheDocument();
  });

  it("Restart deck deals the current deck from the first card", async () => {
    saveGame(firstDate, orderWithoutFourthCard);
    const { user, unmount } = resumeSavedGame();
    await user.click(screen.getByRole("button", { name: "Restart deck" }));

    expect(screen.getByText(`Card 1 of ${cardCount}`)).toBeInTheDocument();
    expect(loadProgress()).toMatchObject({ order: currentOrder, position: 0 });
    expect(loadProgress()).not.toHaveProperty("keptDeckVersion");
    expect(statsStore.get().decksStarted).toEqual({ "first-date": 1 });
    await expectDialogClosed();

    unmount();
    resumeSavedGame();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Restart deck forgets a version kept earlier", async () => {
    saveGame(firstDate, orderWithoutFourthCard);
    const progress = loadProgress();
    if (!progress) throw new Error("No saved game");
    saveProgress({ ...progress, keptDeckVersion: "an older version" });
    const { user } = resumeSavedGame();
    await user.click(screen.getByRole("button", { name: "Restart deck" }));
    expect(loadProgress()).not.toHaveProperty("keptDeckVersion");
  });

  it("Keep playing stays on the same card and does not ask again", async () => {
    saveGame(firstDate, orderWithoutFourthCard, 2);
    const { user, unmount } = resumeSavedGame();
    await user.click(screen.getByRole("button", { name: "Keep playing" }));

    expect(screen.getByText(`Card 3 of ${cardCount - 1}`)).toBeInTheDocument();
    expect(loadProgress()).toMatchObject({
      order: orderWithoutFourthCard,
      position: 2,
      startedAt: 1000,
      keptDeckVersion: getDeckVersion(firstDate),
    });
    expect(statsStore.get().decksStarted).toEqual({});
    await expectDialogClosed();

    await user.click(screen.getByRole("button", { name: "Next card" }));
    unmount();
    resumeSavedGame();
    expect(screen.getByText(`Card 4 of ${cardCount - 1}`)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each(["Escape", "Close button", "Backdrop"])(
    "%s counts as Keep playing",
    async (wayOut) => {
      saveGame(firstDate, orderWithoutFourthCard);
      const { user } = resumeSavedGame();
      if (wayOut === "Escape") {
        await user.keyboard("{Escape}");
      } else if (wayOut === "Close button") {
        await user.click(screen.getByRole("button", { name: "Close dialog" }));
      } else {
        const backdrop = document.querySelector(".dialog__backdrop");
        if (!backdrop) throw new Error("Missing backdrop");
        await user.click(backdrop);
      }
      expect(loadProgress()).toMatchObject({
        position: 1,
        keptDeckVersion: getDeckVersion(firstDate),
      });
      await expectDialogClosed();
    }
  );

  it("does not ask when the saved game matches the deck", () => {
    saveGame(firstDate, currentOrder);
    resumeSavedGame();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("never asks in a fresh game, shuffled or not", () => {
    for (const isShuffled of [false, true]) {
      const { unmount } = renderSession(
        firstDate,
        createNewSession(firstDate, makeOptions({ isShuffled }), 1000)
      );
      expect(screen.getByText(`Card 1 of ${cardCount}`)).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("never asks for favourites or a custom deck, which the player edits", () => {
    const favouriteIds = currentOrder.slice(0, 4);
    const favouritesDeck = requireDeck(
      resolveDeck(FAVOURITES_DECK_ID, { favouriteIds, customDecks: [] })
    );
    const customDeck = { ...makeDeck(), id: `${CUSTOM_DECK_PREFIX}ours` };
    for (const deck of [favouritesDeck, customDeck]) {
      const shorterOrder = deck.cards.slice(0, 3).map((card) => card.id);
      saveGame(deck, shorterOrder);
      const { unmount } = resumeSavedGame(deck);
      expect(screen.getByText("Card 2 of 3")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      unmount();
    }
  });
});
