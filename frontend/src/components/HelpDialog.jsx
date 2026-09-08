import Modal from './Modal'

export default function HelpDialog({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="How to play Kachuful" size="lg"
      labelledBy="help-title">
      <div className="prose">
        <h3>The idea</h3>
        <p>
          Every round you predict exactly how many tricks you will win. Win exactly that
          many and you score. One trick too many is just as bad as one too few — the whole
          game is judgement, not greed.
        </p>

        <h3>A round</h3>
        <ol>
          <li>Cards are dealt — 13 each in the first round, then 12, 11, down to 1, and
            back up again.</li>
          <li>The trump suit rotates with the name of the game:
            <strong> Ka</strong>ri ♠ Spades, <strong>Chu</strong>kat ♦ Diamonds,
            <strong> Fu</strong>li ♣ Clubs, <strong>L</strong>al ♥ Hearts.</li>
          <li>Starting left of the dealer, everyone bids. The dealer bids last and may
            <em> not</em> make the bids add up to the number of tricks — somebody always
            has to be wrong.</li>
          <li>The player left of the dealer leads. You must follow the suit that was led
            if you can; if you cannot, play anything, including a trump.</li>
          <li>Highest trump wins the trick; with no trump in it, the highest card of the
            led suit wins. The winner leads the next trick.</li>
        </ol>

        <h3>Scoring</h3>
        <p>
          Hit your bid exactly and you score <strong>10 + your bid</strong> — so a bid of
          zero is worth 10, and a bid of four is worth 14. Miss it, either way, and you
          score nothing. Highest total after the last round wins.
        </p>

        <h3>Keyboard</h3>
        <ul className="keys">
          <li><kbd>←</kbd> <kbd>→</kbd> move through your hand</li>
          <li><kbd>Enter</kbd> or <kbd>Space</kbd> play the focused card</li>
          <li><kbd>0</kbd>–<kbd>9</kbd> place that bid</li>
          <li><kbd>S</kbd> mute or unmute · <kbd>T</kbd> read the table aloud</li>
          <li><kbd>?</kbd> open this help · <kbd>Esc</kbd> close a dialog</li>
        </ul>
      </div>
    </Modal>
  )
}
