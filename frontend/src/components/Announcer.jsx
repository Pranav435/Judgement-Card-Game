/**
 * Two live regions.  Everything that happens at the table is announced
 * politely; anything that needs the player to act interrupts.
 */
export default function Announcer({ polite, assertive }) {
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {assertive}
      </div>
    </>
  )
}
