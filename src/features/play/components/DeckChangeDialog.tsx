import { useRef } from "react";
import { FiRotateCcw } from "react-icons/fi";
import { Dialog } from "../../../components/Dialog";
import { formatCopy } from "../../../i18n/localize";
import { useCopy } from "../../../i18n/useCopy";
import { playCopy } from "../copy";
import type { DeckChange } from "../deckChange";

interface DeckChangeDialogProps {
  isOpen: boolean;
  deckTitle: string;
  deckChange: DeckChange;
  onRestart: () => void;
  onKeepPlaying: () => void;
}

export const DeckChangeDialog = ({
  isOpen,
  deckTitle,
  deckChange,
  onRestart,
  onKeepPlaying,
}: DeckChangeDialogProps) => {
  const copy = useCopy(playCopy);
  const keepPlayingButtonRef = useRef<HTMLButtonElement>(null);
  const titleTemplate =
    deckChange === "new-cards"
      ? copy.deckChange.newCardsTitle
      : copy.deckChange.newOrderTitle;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onKeepPlaying}
      title={formatCopy(titleTemplate, { deck: deckTitle })}
      description={copy.deckChange.description}
      variant="center"
      initialFocusRef={keepPlayingButtonRef}
      footer={
        <>
          <button
            ref={keepPlayingButtonRef}
            type="button"
            className="button button--secondary"
            onClick={onKeepPlaying}
          >
            {copy.menu.keepPlaying}
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={onRestart}
          >
            <FiRotateCcw aria-hidden="true" size={20} />
            {copy.menu.restart}
          </button>
        </>
      }
    />
  );
};

export default DeckChangeDialog;
