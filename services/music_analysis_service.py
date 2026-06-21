import librosa
import numpy as np

class MusicAnalysisService:

    def analyze(self, path):
        y, sr = librosa.load(path, sr=None)

        tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)

        return {
            "sr": sr,
            "duration": float(librosa.get_duration(y=y, sr=sr)),

            "tempo": float(tempo),

            # convert numpy → python
            "beat_frames": beat_frames.tolist(),

            "onsets": librosa.onset.onset_detect(y=y, sr=sr).tolist(),

            "waveform": y[:5000].tolist(),

            "energy": librosa.feature.rms(y=y)[0][:200].tolist(),

            "zcr": librosa.feature.zero_crossing_rate(y)[0][:200].tolist(),

            "spectral_centroid": librosa.feature.spectral_centroid(y=y, sr=sr)[0][:200].tolist(),
        }