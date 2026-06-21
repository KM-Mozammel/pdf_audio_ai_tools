class DAWEngine {
    constructor() {
        this.ctx = null;
        this.playing = false;
        
        // Transport state
        this.bpm = 120;
        this.currentStep = 0; // 0 to 15 (sixteenth notes in 1 bar loop)
        this.totalSteps = 16;
        this.nextNoteTime = 0.0;
        this.schedulerTimerId = null;
        this.lookaheadMs = 25.0;
        this.scheduleAheadTime = 0.1; // seconds
        
        // Audio buffers
        this.audioBuffer = null;
        this.audioSource = null;
        this.audioFileName = null;
        this.audioStartTime = 0.0; // AudioContext time when playlist started
        this.playlistPlayheadOffset = 0.0; // Playhead offset in seconds
        
        // Project note grids
        this.resetGrid();
        
        // Mixer Node Graph references
        this.channels = {};
        this.fx = {};
        this.masterGain = null;
        this.analyser = null;
        
        // Event listeners for state changes
        this.onStepChange = null;
        this.onPlayToggle = null;
    }

    init() {
        if (this.ctx) return;
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        
        // Setup Nodes
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.8;
        
        // Route Master
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        
        // Setup FX: Reverb
        this.fx.reverb = this.createReverbNode();
        this.fx.reverbDry = this.ctx.createGain();
        this.fx.reverbWet = this.ctx.createGain();
        this.fx.reverbWet.gain.value = 0.3; // 30% wet
        
        this.fx.reverbDry.connect(this.masterGain);
        this.fx.reverb.connect(this.fx.reverbWet);
        this.fx.reverbWet.connect(this.masterGain);
        
        // Setup FX: Delay
        this.fx.delay = this.ctx.createDelay(1.0);
        this.fx.delay.delayTime.value = 0.25; // 1/8 note default
        this.fx.delayFeedback = this.ctx.createGain();
        this.fx.delayFeedback.gain.value = 0.4;
        
        this.fx.delayDry = this.ctx.createGain();
        this.fx.delayWet = this.ctx.createGain();
        this.fx.delayWet.gain.value = 0.2;
        
        this.fx.delayDry.connect(this.masterGain);
        this.fx.delay.connect(this.fx.delayWet);
        this.fx.delayWet.connect(this.masterGain);
        
        // feedback loop
        this.fx.delay.connect(this.fx.delayFeedback);
        this.fx.delayFeedback.connect(this.fx.delay);
        
        // Create Channel Nodes
        const channelList = ["drums", "bass", "chords", "synth", "audio"];
        channelList.forEach(name => {
            const chanGain = this.ctx.createGain();
            chanGain.gain.value = 0.8;
            
            // Connect to FX and dry paths
            chanGain.connect(this.fx.reverbDry);
            chanGain.connect(this.fx.reverb);
            
            chanGain.connect(this.fx.delayDry);
            chanGain.connect(this.fx.delay);
            
            this.channels[name] = chanGain;
        });
        
        // Specific EQ / Filters
        this.fx.lowpass = this.ctx.createBiquadFilter();
        this.fx.lowpass.type = "lowpass";
        this.fx.lowpass.frequency.value = 20000; // open by default
        
        // Re-route paths through filter
        this.fx.reverbDry.disconnect(this.masterGain);
        this.fx.delayDry.disconnect(this.masterGain);
        this.fx.reverbWet.disconnect(this.masterGain);
        this.fx.delayWet.disconnect(this.masterGain);
        
        this.fx.reverbDry.connect(this.fx.lowpass);
        this.fx.delayDry.connect(this.fx.lowpass);
        this.fx.reverbWet.connect(this.fx.lowpass);
        this.fx.delayWet.connect(this.fx.lowpass);
        
        this.fx.lowpass.connect(this.masterGain);
    }
    
    resetGrid() {
        this.drums = {
            kick:  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
            snare: [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
            hihat: [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
            clap:  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
        };
        this.bassSequence = [];
        this.chordSequence = [];
        this.leadSequence = [];
        this.alignmentStamps = [];
        this.vocalText = "";
    }

    createReverbNode() {
        const len = this.ctx.sampleRate * 2.0; // 2 sec reverb
        const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const data = buf.getChannelData(c);
            for (let i = 0; i < len; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.0);
            }
        }
        const convolver = this.ctx.createConvolver();
        convolver.buffer = buf;
        return convolver;
    }

    midiToFreq(midi) {
        return 440 * Math.pow(2, (midi - 69) / 12);
    }
    
    // Start playback
    play() {
        this.init();
        if (this.ctx.state === "suspended") {
            this.ctx.resume();
        }
        
        if (this.playing) return;
        
        this.playing = true;
        this.currentStep = 0;
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        this.audioStartTime = this.ctx.currentTime;
        
        // Start scheduler loop
        this.schedulerTimerId = setInterval(() => this.scheduler(), this.lookaheadMs);
        
        // Trigger Audio Clip Playback
        this.playAudioClip(this.ctx.currentTime, this.playlistPlayheadOffset);
        
        if (this.onPlayToggle) this.onPlayToggle(true);
    }
    
    // Stop playback
    stop() {
        if (!this.playing) {
            // If already stopped, reset playhead offset to 0
            this.playlistPlayheadOffset = 0.0;
            return;
        }
        
        this.playing = false;
        clearInterval(this.schedulerTimerId);
        this.schedulerTimerId = null;
        
        this.stopAudioClip();
        
        // Keep track of where we stopped
        const elapsed = this.ctx.currentTime - this.audioStartTime;
        this.playlistPlayheadOffset = (this.playlistPlayheadOffset + elapsed) % this.getDuration();
        
        if (this.onPlayToggle) this.onPlayToggle(false);
    }

    getDuration() {
        if (this.audioBuffer) {
            return this.audioBuffer.duration;
        }
        return 16 * (60 / this.bpm) / 4; // 1 bar duration default
    }

    // Audio Clip controls
    playAudioClip(time, offset) {
        if (!this.audioBuffer) return;
        this.stopAudioClip();
        
        this.audioSource = this.ctx.createBufferSource();
        this.audioSource.buffer = this.audioBuffer;
        this.audioSource.connect(this.channels.audio);
        
        // Prevent starting past the buffer length
        if (offset >= this.audioBuffer.duration) {
            offset = 0;
        }
        
        this.audioSource.start(time, offset);
    }
    
    stopAudioClip() {
        if (this.audioSource) {
            try {
                this.audioSource.stop();
            } catch(e) {}
            this.audioSource = null;
        }
    }

    // Clock Scheduler
    scheduler() {
        while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadTime) {
            this.scheduleNote(this.currentStep, this.nextNoteTime);
            this.advanceStep();
        }
    }

    advanceStep() {
        const secondsPerBeat = 60.0 / this.bpm;
        const stepDuration = secondsPerBeat / 4.0; // Sixteenth note
        
        this.nextNoteTime += stepDuration;
        
        this.currentStep = (this.currentStep + 1) % this.totalSteps;
        
        // Notify UI in real-time
        if (this.onStepChange) {
            // Convert nextNoteTime to visual time offset
            this.onStepChange(this.currentStep, this.nextNoteTime);
        }
    }

    scheduleNote(step, time) {
        // Drums
        if (this.drums.kick[step]) this.playKick(time);
        if (this.drums.snare[step]) this.playSnare(time);
        if (this.drums.hihat[step]) this.playHihat(time);
        if (this.drums.clap[step]) this.playClap(time);
        
        // Bass Sequence (filter notes starting on this step)
        this.bassSequence.forEach(note => {
            if (note.step === step) {
                const noteSecs = note.duration * (60.0 / this.bpm) / 4.0;
                this.playBass(note.pitch, time, noteSecs);
            }
        });
        
        // Chord Sequence
        this.chordSequence.forEach(chord => {
            if (chord.step === step) {
                const chordSecs = chord.duration * (60.0 / this.bpm) / 4.0;
                this.playChord(chord.pitches, time, chordSecs);
            }
        });
        
        // Lead Sequence
        this.leadSequence.forEach(note => {
            if (note.step === step) {
                const noteSecs = note.duration * (60.0 / this.bpm) / 4.0;
                this.playLead(note.pitch, time, noteSecs);
            }
        });
    }

    // Synths Synths Synths
    playKick(time) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.channels.drums);

        osc.frequency.setValueAtTime(120, time);
        osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.3);

        gain.gain.setValueAtTime(1.0, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.3);

        osc.start(time);
        osc.stop(time + 0.31);
    }

    playSnare(time) {
        // Synthesize noise buffer
        const bufferSize = this.ctx.sampleRate * 0.25;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 1200;

        const gain = this.ctx.createGain();
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.channels.drums);

        gain.gain.setValueAtTime(0.5, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.22);

        // Snap body oscillator
        const snap = this.ctx.createOscillator();
        const snapGain = this.ctx.createGain();
        snap.connect(snapGain);
        snapGain.connect(this.channels.drums);
        snap.type = "triangle";
        snap.frequency.setValueAtTime(180, time);
        snapGain.gain.setValueAtTime(0.4, time);
        snapGain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);

        noise.start(time);
        snap.start(time);
        noise.stop(time + 0.25);
        snap.stop(time + 0.11);
    }

    playHihat(time) {
        const bufferSize = this.ctx.sampleRate * 0.04;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 8000;

        const gain = this.ctx.createGain();
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.channels.drums);

        gain.gain.setValueAtTime(0.2, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.035);

        noise.start(time);
        noise.stop(time + 0.04);
    }

    playClap(time) {
        const bufferSize = this.ctx.sampleRate * 0.25;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1100;
        filter.Q.value = 2.5;

        const gain = this.ctx.createGain();
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.channels.drums);

        // Clap double/triple bounce amplitude shape
        gain.gain.setValueAtTime(0.4, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.012);
        gain.gain.setValueAtTime(0.35, time + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.026);
        gain.gain.setValueAtTime(0.3, time + 0.032);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);

        noise.start(time);
        noise.stop(time + 0.22);
    }

    playLead(note, time, duration) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.channels.synth);
        
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(this.midiToFreq(note), time);
        
        // filter envelope
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(2000, time);
        filter.frequency.exponentialRampToValueAtTime(600, time + duration);
        
        gain.gain.setValueAtTime(0.005, time);
        gain.gain.linearRampToValueAtTime(0.18, time + 0.015);
        gain.gain.setValueAtTime(0.18, time + duration - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.005, time + duration);
        
        osc.start(time);
        osc.stop(time + duration);
    }

    playBass(note, time, duration) {
        const osc = this.ctx.createOscillator();
        const subOsc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const subGain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.channels.bass);
        
        subOsc.connect(subGain);
        subGain.connect(this.channels.bass);
        
        // Main Bass: Sawtooth
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(this.midiToFreq(note), time);
        
        // Sub Bass: Sine 1 octave lower
        subOsc.type = "sine";
        subOsc.frequency.setValueAtTime(this.midiToFreq(note - 12), time);
        
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(500, time);
        
        gain.gain.setValueAtTime(0.01, time);
        gain.gain.linearRampToValueAtTime(0.15, time + 0.03);
        gain.gain.setValueAtTime(0.15, time + duration - 0.03);
        gain.gain.exponentialRampToValueAtTime(0.01, time + duration);
        
        subGain.gain.setValueAtTime(0.01, time);
        subGain.gain.linearRampToValueAtTime(0.25, time + 0.03);
        subGain.gain.setValueAtTime(0.25, time + duration - 0.03);
        subGain.gain.exponentialRampToValueAtTime(0.01, time + duration);
        
        osc.start(time);
        subOsc.start(time);
        osc.stop(time + duration);
        subOsc.stop(time + duration);
    }

    playChord(notes, time, duration) {
        notes.forEach(note => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const filter = this.ctx.createBiquadFilter();
            
            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.channels.chords);
            
            osc.type = "triangle";
            osc.frequency.setValueAtTime(this.midiToFreq(note), time);
            
            filter.type = "lowpass";
            filter.frequency.setValueAtTime(1000, time);
            filter.frequency.exponentialRampToValueAtTime(1600, time + 0.3);
            
            gain.gain.setValueAtTime(0.005, time);
            gain.gain.linearRampToValueAtTime(0.09, time + 0.08); // slow attack pad
            gain.gain.setValueAtTime(0.09, time + duration - 0.06);
            gain.gain.exponentialRampToValueAtTime(0.005, time + duration);
            
            osc.start(time);
            osc.stop(time + duration);
        });
    }
}
