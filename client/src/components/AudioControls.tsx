import { Volume2, VolumeX } from 'lucide-react';
import { useSoundSettings } from '../audio/useSound';

/** Compact gold-framed audio controls for the game/lobby header. */
export function AudioControls() {
  const { volume, muted, setVolume, toggleMuted } = useSoundSettings();
  const silent = muted || volume === 0;

  return (
    <div className="rune-plaque flex items-center gap-2 px-2.5 py-1.5">
      <button
        type="button"
        onClick={toggleMuted}
        title={silent ? 'Ton einschalten' : 'Ton ausschalten'}
        aria-label={silent ? 'Ton einschalten' : 'Ton ausschalten'}
        className="grid h-9 w-9 place-items-center rounded-lg border border-gold/55 bg-gold/10 text-gold transition-colors duration-200 hover:border-gold hover:bg-gold/20"
      >
        {silent ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(volume * 100)}
        onChange={(event) => setVolume(Number(event.target.value) / 100)}
        aria-label="Lautstärke"
        title={`Lautstärke: ${Math.round(volume * 100)} %`}
        className="h-1.5 w-16 cursor-pointer accent-gold sm:w-20"
      />
    </div>
  );
}
