/** Under «سامعك»: where the call is right now. */
export default function CallStatus({ lines, warning }: { lines: string[]; warning: string }) {
  return (
    <>
      <ul className="msg muted small voice-status">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {warning && (
        <p className="msg msg-error" role="alert">
          {warning}
        </p>
      )}
    </>
  )
}
