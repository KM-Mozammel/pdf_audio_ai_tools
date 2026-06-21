import re
import random

class MusicGenerationService:

    def __init__(self):
        # MIDI note configurations
        # 60 is C4 (middle C)
        self.major_scale_offsets = [0, 2, 4, 5, 7, 9, 11]
        self.minor_scale_offsets = [0, 2, 3, 5, 7, 8, 10]
        self.root_notes = {
            "C": 60, "C#": 61, "D": 62, "D#": 63, "E": 64, "F": 65,
            "F#": 66, "G": 67, "G#": 68, "A": 69, "A#": 70, "B": 71
        }

    def generate(self, prompt: str):
        prompt_lower = prompt.lower()

        # 1. Parse BPM
        bpm = 120  # default
        bpm_match = re.search(r"\b(\d{2,3})\s*(bpm|BPM)\b", prompt)
        if bpm_match:
            bpm = int(bpm_match.group(1))
        else:
            # Map genre keywords to BPM ranges
            if "lo-fi" in prompt_lower or "lofi" in prompt_lower or "chill" in prompt_lower:
                bpm = random.randint(72, 85)
            elif "ambient" in prompt_lower or "space" in prompt_lower or "pad" in prompt_lower:
                bpm = random.randint(60, 70)
            elif "synthwave" in prompt_lower or "retro" in prompt_lower or "cyberpunk" in prompt_lower:
                bpm = random.randint(110, 125)
            elif "techno" in prompt_lower or "dance" in prompt_lower or "house" in prompt_lower:
                bpm = random.randint(124, 132)
            elif "hip-hop" in prompt_lower or "hiphop" in prompt_lower or "rap" in prompt_lower or "trap" in prompt_lower:
                bpm = random.randint(85, 98)

        # Ensure reasonable BPM bounds
        bpm = max(50, min(bpm, 220))

        # 2. Mood & Key Selection
        is_minor = True  # default to minor (standard for cool beats/melancholy)
        # Check for major indicators
        if any(w in prompt_lower for w in ["happy", "bright", "cheerful", "upbeat", "joyful", "party", "pop"]):
            is_minor = False
        if any(w in prompt_lower for w in ["sad", "dark", "moody", "melancholy", "depressing", "chill", "calm", "relax"]):
            is_minor = True

        root_name = random.choice(["C", "D", "E", "F", "G", "A", "B"])
        # Custom key requests
        for key in self.root_notes.keys():
            if f"in {key.lower()}" in prompt_lower or f"key of {key.lower()}" in prompt_lower:
                root_name = key
                break

        root_midi = self.root_notes[root_name]
        scale_offsets = self.minor_scale_offsets if is_minor else self.major_scale_offsets
        scale_name = f"{root_name} {'Minor' if is_minor else 'Major'}"

        # Helper to get scale MIDI note
        def get_scale_note(degree, octave=0):
            offset_idx = degree % len(scale_offsets)
            octave_offset = (degree // len(scale_offsets)) * 12
            return root_midi + scale_offsets[offset_idx] + octave_offset + (octave * 12)

        # 3. Create Chords, Bass, Melody, Drums based on Genre
        drums = {
            "kick":  [0] * 16,
            "snare": [0] * 16,
            "hihat": [0] * 16,
            "clap":  [0] * 16
        }
        synth_bass = []
        synth_chords = []
        synth_lead = []

        # Determine genre style
        genre = "synthwave"  # default
        if any(w in prompt_lower for w in ["lo-fi", "lofi", "chill"]):
            genre = "lofi"
        elif "ambient" in prompt_lower:
            genre = "ambient"
        elif any(w in prompt_lower for w in ["techno", "house", "club"]):
            genre = "techno"
        elif any(w in prompt_lower for w in ["hiphop", "hip-hop", "rap", "trap", "boom"]):
            genre = "hiphop"

        # Generate patterns based on genre
        if genre == "techno":
            # Four-on-the-floor kick
            for step in [0, 4, 8, 12]:
                drums["kick"][step] = 1
            # Snare on 4, 12
            for step in [4, 12]:
                drums["snare"][step] = 1
            # Offbeat hihats
            for step in [2, 6, 10, 14]:
                drums["hihat"][step] = 1
            # Add some clap highlights
            drums["clap"][12] = 1

            # Techno chord progression (simple repetitive stab, e.g., i - i - v - iv)
            progression = [0, 0, 4, 3] # scale degrees
            for bar in range(4):
                step = bar * 4
                root = progression[bar]
                chord_notes = [get_scale_note(root, 0), get_scale_note(root+2, 0), get_scale_note(root+4, 0)]
                synth_chords.append({"pitches": chord_notes, "step": step, "duration": 2})
                
                # Driving bassline (8th notes running root note)
                bass_note = get_scale_note(root, -2)
                for b_step in range(step, step+4, 2):
                    synth_bass.append({"pitch": bass_note, "step": b_step, "duration": 1})

            # Fast repetitive techno lead (arpeggiator style)
            melody_pattern = [0, 2, 4, 7, 9, 7, 4, 2]
            for step in range(16):
                if step % 2 == 0:
                    note_deg = melody_pattern[(step // 2) % len(melody_pattern)]
                    synth_lead.append({"pitch": get_scale_note(note_deg, 1), "step": step, "duration": 1})

        elif genre == "lofi":
            # Laid back boom-bap beat
            drums["kick"][0] = 1
            drums["kick"][6] = 1
            drums["kick"][8] = 1
            drums["snare"][4] = 1
            drums["snare"][12] = 1
            # Chill steady hihats with some swing/gaps
            for step in [0, 2, 4, 6, 8, 10, 12, 14]:
                if random.random() > 0.15:
                    drums["hihat"][step] = 1

            # Lofi chords (Jazzier progression: i7 - iv7 - bVII7 - IIImaj7)
            # scale degrees (0, 3, 6, 2)
            progression = [0, 3, 6, 2]
            for bar in range(4):
                step = bar * 4
                root = progression[bar]
                # 7th chords: root + 3rd + 5th + 7th
                chord_notes = [
                    get_scale_note(root, 0),
                    get_scale_note(root+2, 0),
                    get_scale_note(root+4, 0),
                    get_scale_note(root+6, 0)
                ]
                synth_chords.append({"pitches": chord_notes, "step": step, "duration": 3.5})
                # Lazy bassline (long notes)
                synth_bass.append({"pitch": get_scale_note(root, -2), "step": step, "duration": 3.5})

            # Soft, sparse pentatonic-like melody
            melody_notes = [0, 2, 4, 7, 9] # pentatonic-ish
            for step in [2, 5, 8, 11, 14]:
                if random.random() > 0.3:
                    note_deg = random.choice(melody_notes)
                    synth_lead.append({"pitch": get_scale_note(note_deg, 1), "step": step, "duration": 1.5})

        elif genre == "hiphop":
            # Punchy hiphop drums
            drums["kick"][0] = 1
            drums["kick"][9] = 1
            drums["kick"][11] = 1
            drums["snare"][4] = 1
            drums["snare"][12] = 1
            # Hi-hat rolls (triplets / 16ths)
            for step in [0, 2, 3, 4, 6, 8, 10, 11, 12, 14]:
                drums["hihat"][step] = 1

            # Heavy minor triad/fifths progression (dark trap/hip-hop vibe)
            progression = [0, 1, 0, 4]
            for bar in range(4):
                step = bar * 4
                root = progression[bar]
                chord_notes = [get_scale_note(root, 0), get_scale_note(root+4, 0)] # power chords / empty thirds
                synth_chords.append({"pitches": chord_notes, "step": step, "duration": 4})
                # Deep sub bass
                synth_bass.append({"pitch": get_scale_note(root, -2), "step": step, "duration": 3.8})

            # Dark staccato synth melody
            melody_choices = [0, 1, 3, 4, 6]  # dark Phrygian-like scale degrees
            for step in range(0, 16, 2):
                if step % 4 != 0:
                    note_deg = random.choice(melody_choices)
                    synth_lead.append({"pitch": get_scale_note(note_deg, 1), "step": step, "duration": 0.5})

        elif genre == "ambient":
            # No beats, or extremely soft swells
            drums["hihat"][2] = 0  # empty
            # Long lush pads (slow atmospheric progression: i - VI - III - VII)
            progression = [0, 5, 2, 6]
            for bar in range(4):
                step = bar * 4
                root = progression[bar]
                chord_notes = [
                    get_scale_note(root, -1),
                    get_scale_note(root+2, 0),
                    get_scale_note(root+4, 0),
                    get_scale_note(root+6, 0)
                ]
                synth_chords.append({"pitches": chord_notes, "step": step, "duration": 4.0})
                synth_bass.append({"pitch": get_scale_note(root, -2), "step": step, "duration": 4.0})

            # Random floating high ambient notes
            ambient_degrees = [0, 2, 4, 7, 9, 11]
            for step in [0, 4, 8, 12]:
                if random.random() > 0.2:
                    note_deg = random.choice(ambient_degrees)
                    synth_lead.append({"pitch": get_scale_note(note_deg, 2), "step": step, "duration": 3.0})

        else: # synthwave
            # Driving Retro beats
            for step in [0, 4, 8, 12]:
                drums["kick"][step] = 1
            for step in [4, 12]:
                drums["snare"][step] = 1
                drums["clap"][step] = 1
            for step in range(0, 16, 2):
                drums["hihat"][step] = 1

            # Synthwave chord pads: i - VII - VI - v
            progression = [0, 6, 5, 4]
            for bar in range(4):
                step = bar * 4
                root = progression[bar]
                chord_notes = [get_scale_note(root, 0), get_scale_note(root+2, 0), get_scale_note(root+4, 0)]
                synth_chords.append({"pitches": chord_notes, "step": step, "duration": 3.8})
                
                # Driving 8th note bassline (pumping synthwave octave/root bass)
                bass_note = get_scale_note(root, -2)
                for b_step in range(step, step+4):
                    synth_bass.append({"pitch": bass_note, "step": b_step, "duration": 0.8})

            # Catchy neon lead line
            lead_melody = [0, 4, 7, 9, 7, 4, 2, 0, 7, 9, 11, 12, 11, 9, 7, 4]
            for step in range(16):
                note_deg = lead_melody[step % len(lead_melody)]
                synth_lead.append({"pitch": get_scale_note(note_deg, 1), "step": step, "duration": 1})

        # Ensure all steps are clean integers/floats in serialization
        return {
            "prompt": prompt,
            "genre": genre,
            "bpm": bpm,
            "scale": scale_name,
            "drums": drums,
            "synth_bass": synth_bass,
            "synth_chords": synth_chords,
            "synth_lead": synth_lead
        }
