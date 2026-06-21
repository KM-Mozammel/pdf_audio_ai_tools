import librosa
import numpy as np
import os

class AlignmentService:

    def align(self, text, audio_path=None):
        words = text.split()
        if not words:
            return []

        # Fallback parameters in case audio is not loaded
        t = 0.0
        beat_interval = 0.4
        aligned = []

        if not audio_path or not os.path.exists(audio_path):
            # Fallback simple tempo alignment
            for i, w in enumerate(words):
                aligned.append({
                    "word": w,
                    "start": round(t, 2),
                    "end": round(t + 0.35, 2),
                    "beat_index": i % 8,
                    "confidence": 0.5
                })
                t += beat_interval
            return aligned

        try:
            # Load audio, cap at 120 seconds to prevent heavy processing
            y, sr = librosa.load(audio_path, sr=None, duration=120)
            duration = float(librosa.get_duration(y=y, sr=sr))

            # Detect onsets and beats
            onset_env = librosa.onset.onset_strength(y=y, sr=sr)
            onsets = librosa.onset.onset_detect(onset_envelope=onset_env, sr=sr)
            onset_times = librosa.frames_to_time(onsets, sr=sr).tolist()
            
            tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)
            beat_times = librosa.frames_to_time(beat_frames, sr=sr).tolist()

            # Compute RMS energy to identify voiced segments (silence suppression)
            rms = librosa.feature.rms(y=y)[0]
            rms_times = librosa.frames_to_time(range(len(rms)), sr=sr)
            
            # Normalize RMS and find threshold
            max_rms = np.max(rms) if len(rms) > 0 else 1.0
            rms_norm = rms / (max_rms if max_rms > 0 else 1.0)
            
            # Find times where there's active sound (RMS above 0.05)
            voiced_mask = rms_norm > 0.05
            voiced_times = rms_times[voiced_mask].tolist()

            # Combine beats and voiced onsets as candidates for word triggers
            # We prefer onsets that occur during voiced/loud segments
            candidates = []
            voiced_set = set(np.round(voiced_times, 1))
            
            for ot in onset_times:
                if round(ot, 1) in voiced_set or len(voiced_times) == 0:
                    candidates.append(ot)

            # If no voiced onsets found, fallback to beats or raw onsets
            if not candidates:
                candidates = onset_times if len(onset_times) > 0 else beat_times

            # If still nothing, distribute across duration
            if not candidates:
                candidates = np.linspace(0.1, duration - 0.5, num=max(8, len(words))).tolist()

            # Sort candidate timestamps
            candidates = sorted(list(set(candidates)))

            # Align words to candidates
            num_words = len(words)
            num_candidates = len(candidates)

            # Map words to candidates. We scale/distribute words to candidates
            for i, w in enumerate(words):
                # Calculate index mapping
                ratio = i / num_words
                cand_idx = int(ratio * num_candidates)
                cand_idx = min(cand_idx, num_candidates - 1)

                start_time = candidates[cand_idx]
                
                # Determine end time based on next word or a fixed duration
                if i < num_words - 1:
                    next_ratio = (i + 1) / num_words
                    next_cand_idx = int(next_ratio * num_candidates)
                    next_cand_idx = min(next_cand_idx, num_candidates - 1)
                    
                    next_start = candidates[next_cand_idx]
                    # Cap word duration to avoid huge gaps
                    end_time = min(start_time + 0.6, next_start - 0.02)
                    # Ensure start < end
                    if end_time <= start_time:
                        end_time = start_time + 0.25
                else:
                    end_time = min(start_time + 0.5, duration)

                # Determine beat index based on nearest beat
                beat_idx = 0
                if beat_times:
                    nearest_beat = min(beat_times, key=lambda x: abs(x - start_time))
                    beat_idx = beat_times.index(nearest_beat) % 8

                # Calculate a mock confidence score based on onset closeness
                confidence = 0.9 if any(abs(start_time - ot) < 0.1 for ot in onset_times) else 0.6

                aligned.append({
                    "word": w,
                    "start": round(start_time, 2),
                    "end": round(end_time, 2),
                    "beat_index": beat_idx,
                    "confidence": round(confidence, 2)
                })

            return aligned
        except Exception as e:
            print(f"Alignment error: {e}")
            # Fallback simple alignment
            for i, w in enumerate(words):
                aligned.append({
                    "word": w,
                    "start": round(t, 2),
                    "end": round(t + 0.35, 2),
                    "beat_index": i % 8,
                    "confidence": 0.4
                })
                t += beat_interval
            return aligned