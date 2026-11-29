type Props = { role: 'user' | 'owner'; on: boolean; onChange: (on: boolean) => void }

/** The admin opens voice entry for one account; it is closed for everyone until he does. */
export default function VoiceSwitch({ role, on, onChange }: Props) {
  return (
    <div className="perm-block">
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
        التسجيل بالصوت
      </label>
      <span className="muted small">
        {role === 'user'
          ? 'يسجّل مصروف عهدة بالصوت بس، على العهد والمشاريع المسموحة له، ومحتاج «تعديل» في صفحة العهد.'
          : 'المالك يسجّل بالصوت على بنوكه، وقيوده بتستنى موافقتك.'}
      </span>
    </div>
  )
}
