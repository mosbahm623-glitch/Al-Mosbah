type Props = { total: number; problems: string[]; busy: boolean; onSend: () => void }

/** Several cards at once: all or nothing. Until every card is ready it says what each one still needs. */
export default function SendAll({ total, problems, busy, onSend }: Props) {
  return (
    <div className="panel quick-form">
      <div className="dialog-form voice-card">
        {problems.length > 0 && (
          <div className="msg msg-error span-2" role="status">
            <p>عشان ترسل الكل، كمّل الأول:</p>
            {problems.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        )}
        <div className="dialog-actions span-2">
          <button type="button" className="btn" onClick={onSend} disabled={busy || problems.length > 0}>
            إرسال الكل ({total})
          </button>
        </div>
      </div>
    </div>
  )
}
