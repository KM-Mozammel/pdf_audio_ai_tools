import librosa

class MusicAnalysisService:

    def analyze(self, path):
        y, sr = librosa.load(path, sr=None)
        tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)

        beat_times = librosa.frames_to_time(beat_frames, sr=sr)
        onset_frames = librosa.onset.onset_detect(y=y, sr=sr)
        onset_times = librosa.frames_to_time(onset_frames, sr=sr)

        duration = float(librosa.get_duration(y=y, sr=sr))
        sample_step = max(1, len(y) // 2000)

        return {
            "sr": sr,
            "duration": duration,

            "tempo": float(tempo),
            "beat_frames": beat_frames.tolist(),
            "beat_times": beat_times.tolist(),
            "onset_times": onset_times.tolist(),
            "waveform": y[::sample_step][:2000].tolist(),
            "energy": librosa.feature.rms(y=y)[0][:300].tolist(),
            "zcr": librosa.feature.zero_crossing_rate(y)[0][:300].tolist(),
            "spectral_centroid": librosa.feature.spectral_centroid(y=y, sr=sr)[0][:300].tolist(),
        }