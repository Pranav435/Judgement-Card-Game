import Modal from './Modal'
import { play as sfx, unlockAudio } from '../lib/sound'

export default function SettingsDialog({ open, onClose, prefs, setPrefs }) {
  return (
    <Modal open={open} onClose={onClose} title="Comfort & access" labelledBy="settings-title">
      <div className="settings">
        <div className="setting">
          <label className="switch">
            <input
              type="checkbox"
              checked={prefs.sound}
              onChange={(e) => { unlockAudio(); setPrefs({ sound: e.target.checked })
                if (e.target.checked) sfx('turn') }}
            />
            <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
            <span>Sound effects</span>
          </label>
          <p className="setting-note">Short synthesised cues for deals, bids and tricks.</p>
        </div>

        <div className="setting">
          <label htmlFor="volume">Volume</label>
          <input
            id="volume" type="range" min="0" max="1" step="0.05"
            value={prefs.volume} disabled={!prefs.sound}
            onChange={(e) => setPrefs({ volume: Number(e.target.value) })}
            aria-valuetext={`${Math.round(prefs.volume * 100)} percent`}
          />
        </div>

        <div className="setting">
          <label htmlFor="motion">Animation</label>
          <select id="motion" className="select" value={prefs.motion}
            onChange={(e) => setPrefs({ motion: e.target.value })}>
            <option value="auto">Follow my system setting</option>
            <option value="on">Always animate</option>
            <option value="off">Reduce motion</option>
          </select>
        </div>

        <div className="setting">
          <label className="switch">
            <input type="checkbox" checked={prefs.contrast}
              onChange={(e) => setPrefs({ contrast: e.target.checked })} />
            <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
            <span>High contrast</span>
          </label>
          <p className="setting-note">Flat black table, solid white cards, heavy outlines.</p>
        </div>

        <div className="setting">
          <label className="switch">
            <input type="checkbox" checked={prefs.bigCards}
              onChange={(e) => setPrefs({ bigCards: e.target.checked })} />
            <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
            <span>Larger cards</span>
          </label>
        </div>
      </div>
    </Modal>
  )
}
