type Props = { isAdmin: boolean; asRequest: boolean; sent: boolean }

/** Tells anyone but the admin what happens to what he is about to save. */
export default function ApprovalNote({ isAdmin, asRequest, sent }: Props) {
  if (sent)
    return (
      <p className="msg msg-ok span-2" role="status">
        الطلب اتبعت ومستني موافقة الأدمن.
      </p>
    )
  if (isAdmin) return null
  return (
    <p className="msg span-2 muted">
      {asRequest
        ? 'التعديل أو المسح هيروح للأدمن للموافقة، ولحد ما يوافق القيد يفضل بأرقامه الحالية.'
        : 'القيد هيروح للأدمن للموافقة، وبعدها بس هيتحسب في الأرقام.'}
    </p>
  )
}
