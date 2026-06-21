import re

class AlignmentService:

    def align(self, text, beats=None):
        words = [w for w in re.findall(r"\S+", text.strip())]

        aligned = []
        t = 0.0

        if beats and isinstance(beats, list) and len(beats) > 0:
            beat_times = list(beats)
            interval = beat_times[1] - beat_times[0] if len(beat_times) > 1 else 0.4

            for index, word in enumerate(words[:200]):
                start = beat_times[index] if index < len(beat_times) else beat_times[-1] + interval * (index - len(beat_times) + 1)
                end = beat_times[index + 1] if index + 1 < len(beat_times) else start + interval
                aligned.append({
                    "word": word,
                    "start": round(start, 3),
                    "end": round(end, 3),
                    "beat_index": index,
                    "beat_time": round(start, 3)
                })
        else:
            step = 0.35
            for index, word in enumerate(words[:200]):
                aligned.append({
                    "word": word,
                    "start": round(t, 3),
                    "end": round(t + step, 3),
                    "beat_index": index,
                    "beat_time": round(t, 3)
                })
                t += step

        return aligned