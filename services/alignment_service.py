class AlignmentService:

    def align(self, text, beats=None):
        words = text.split()

        aligned = []
        t = 0.0

        beat_interval = 0.4

        if beats:
            beat_interval = 0.2

        for i, w in enumerate(words[:120]):
            aligned.append({
                "word": w,
                "start": round(t, 2),
                "end": round(t + 0.35, 2),
                "beat_index": i % 8
            })
            t += beat_interval

        return aligned