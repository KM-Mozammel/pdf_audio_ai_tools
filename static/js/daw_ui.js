class DAWUI {
    constructor(engine) {
        this.engine = engine;
        this.activeTrack = "lead"; // "lead" or "bass" or "chords" for piano roll edit
        this.activePianoRollKeyRange = { min: 48, max: 72 }; // C3 to C5
        this.canvasMode = "circular"; // "circular", "spectrum", "particle"
        this.particles = [];
        this.currentWord = "";
        this.lastWordIndex = -1;
        
        // Canvas reference
        this.canvas = null;
        this.ctx = null;
        this.animationFrameId = null;
    }

    init() {
        this.canvas = document.getElementById("visualizerCanvas");
        this.ctx = this.canvas.getContext("2d");
        
        this.resizeCanvas();
        window.addEventListener("resize", () => this.resizeCanvas());

        this.bindEvents();
        this.renderSequencer();
        this.renderPianoRoll();
        this.startVisualizerLoop();
        
        // Attach engine callbacks
        this.engine.onStepChange = (step, time) => {
            this.updateStepIndicator(step);
        };
        
        this.engine.onPlayToggle = (playing) => {
            const playBtn = document.getElementById("playBtn");
            if (playing) {
                playBtn.innerHTML = "⏸ Pause";
                playBtn.classList.add("playing");
            } else {
                playBtn.innerHTML = "▶ Play";
                playBtn.classList.remove("playing");
            }
        };

        // Initialize display values
        document.getElementById("bpmInput").value = this.engine.bpm;
    }

    resizeCanvas() {
        if (this.canvas) {
            this.canvas.width = this.canvas.parentElement.clientWidth;
            this.canvas.height = this.canvas.parentElement.clientHeight || 220;
        }
    }

    bindEvents() {
        // Transport Controls
        document.getElementById("playBtn").addEventListener("click", () => {
            if (this.engine.playing) {
                this.engine.stop();
            } else {
                this.engine.play();
            }
        });

        document.getElementById("stopBtn").addEventListener("click", () => {
            this.engine.stop();
            this.engine.playlistPlayheadOffset = 0.0;
            this.engine.currentStep = 0;
            this.updateStepIndicator(0);
            this.updatePlayheadPosition(0);
        });

        document.getElementById("bpmInput").addEventListener("input", (e) => {
            let bpm = parseInt(e.target.value) || 120;
            bpm = Math.max(50, Math.min(bpm, 220));
            this.engine.bpm = bpm;
            document.getElementById("bpmValue").innerText = bpm + " BPM";
        });
        
        // Metronome Toggle
        document.getElementById("metronomeBtn").addEventListener("click", (e) => {
            e.target.classList.toggle("active");
        });

        // Tab Selector for Piano Roll
        document.querySelectorAll(".roll-tab").forEach(tab => {
            tab.addEventListener("click", (e) => {
                document.querySelectorAll(".roll-tab").forEach(t => t.classList.remove("active"));
                e.target.classList.add("active");
                this.activeTrack = e.target.dataset.track;
                this.renderPianoRoll();
            });
        });

        // Prompt Music Generation
        document.getElementById("generateMusicBtn").addEventListener("click", () => {
            const prompt = document.getElementById("musicPrompt").value;
            if (!prompt) return;
            this.generateMusic(prompt);
        });

        // Mixer Sliders
        const channels = ["master", "drums", "bass", "chords", "synth", "audio"];
        channels.forEach(chan => {
            const slider = document.getElementById(`${chan}Vol`);
            if (slider) {
                slider.addEventListener("input", (e) => {
                    const gainVal = parseFloat(e.target.value);
                    if (chan === "master") {
                        this.engine.masterGain.gain.value = gainVal;
                    } else if (this.engine.channels[chan]) {
                        this.engine.channels[chan].gain.value = gainVal;
                    }
                });
            }
        });

        // FX Sliders
        document.getElementById("reverbWet").addEventListener("input", (e) => {
            const wet = parseFloat(e.target.value);
            if (this.engine.fx.reverbWet) {
                this.engine.fx.reverbWet.gain.setValueAtTime(wet, this.engine.ctx.currentTime);
            }
        });

        document.getElementById("delayWet").addEventListener("input", (e) => {
            const wet = parseFloat(e.target.value);
            if (this.engine.fx.delayWet) {
                this.engine.fx.delayWet.gain.setValueAtTime(wet, this.engine.ctx.currentTime);
            }
        });

        document.getElementById("filterCutoff").addEventListener("input", (e) => {
            const cutoff = parseFloat(e.target.value);
            if (this.engine.fx.lowpass) {
                // map log frequency scale (50Hz - 20000Hz)
                const freq = Math.round(50 + Math.pow(cutoff, 3.5) * 19950);
                this.engine.fx.lowpass.frequency.setValueAtTime(freq, this.engine.ctx.currentTime);
                document.getElementById("filterCutoffVal").innerText = freq + " Hz";
            }
        });

        // Visualizer mode toggles
        document.querySelectorAll(".vis-mode-btn").forEach(btn => {
            btn.addEventListener("click", (e) => {
                document.querySelectorAll(".vis-mode-btn").forEach(b => b.classList.remove("active"));
                e.target.classList.add("active");
                this.canvasMode = e.target.dataset.mode;
            });
        });
    }

    // Step Sequencer (FL Beat maker)
    renderSequencer() {
        const container = document.getElementById("stepSequencerContainer");
        container.innerHTML = "";
        
        const instruments = ["kick", "snare", "hihat", "clap"];
        
        instruments.forEach(inst => {
            const row = document.createElement("div");
            row.className = "seq-row";
            
            const label = document.createElement("div");
            label.className = "seq-label";
            label.innerText = inst.toUpperCase();
            row.appendChild(label);
            
            const grid = document.createElement("div");
            grid.className = "seq-grid";
            
            for (let i = 0; i < 16; i++) {
                const step = document.createElement("div");
                step.className = `seq-step step-${i}`;
                // Group by beats of 4
                if (Math.floor(i / 4) % 2 === 0) {
                    step.classList.add("beat-group-a");
                } else {
                    step.classList.add("beat-group-b");
                }
                
                if (this.engine.drums[inst][i]) {
                    step.classList.add("active");
                }
                
                step.addEventListener("click", () => {
                    this.engine.init();
                    this.engine.drums[inst][i] = this.engine.drums[inst][i] ? 0 : 1;
                    step.classList.toggle("active");
                });
                
                grid.appendChild(step);
            }
            row.appendChild(grid);
            container.appendChild(row);
        });
    }

    // Piano Roll Notes (Synthesizer Grid)
    renderPianoRoll() {
        const gridContainer = document.getElementById("pianoGrid");
        const keysContainer = document.getElementById("pianoKeys");
        
        gridContainer.innerHTML = "";
        keysContainer.innerHTML = "";
        
        const startKey = this.activePianoRollKeyRange.max;
        const endKey = this.activePianoRollKeyRange.min;
        const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
        
        // 1. Build keys
        for (let midi = startKey; midi >= endKey; midi--) {
            const keyEl = document.createElement("div");
            const noteIndex = midi % 12;
            const noteName = noteNames[noteIndex] + Math.floor(midi / 12);
            const isSharp = noteNames[noteIndex].includes("#");
            
            keyEl.className = `piano-key ${isSharp ? 'black-key' : 'white-key'}`;
            keyEl.innerText = noteName;
            keysContainer.appendChild(keyEl);
            
            // 2. Build row in piano grid
            const gridRow = document.createElement("div");
            gridRow.className = `piano-row ${isSharp ? 'black-row' : 'white-row'}`;
            
            for (let step = 0; step < 16; step++) {
                const cell = document.createElement("div");
                cell.className = `piano-cell step-${step}`;
                
                // Highlight active note
                if (this.isNoteInSequence(midi, step)) {
                    cell.classList.add("active");
                }
                
                cell.addEventListener("click", () => {
                    this.engine.init();
                    this.toggleNoteInSequence(midi, step);
                    cell.classList.toggle("active");
                });
                
                gridRow.appendChild(cell);
            }
            gridContainer.appendChild(gridRow);
        }
    }

    isNoteInSequence(midi, step) {
        let seq = [];
        if (this.activeTrack === "lead") seq = this.engine.leadSequence;
        else if (this.activeTrack === "bass") seq = this.engine.bassSequence;
        else if (this.activeTrack === "chords") {
            // Chords holds pitches as array
            return this.engine.chordSequence.some(c => c.step === step && c.pitches.includes(midi));
        }
        return seq.some(n => n.pitch === midi && n.step === step);
    }

    toggleNoteInSequence(midi, step) {
        if (this.activeTrack === "lead") {
            const idx = this.engine.leadSequence.findIndex(n => n.pitch === midi && n.step === step);
            if (idx >= 0) {
                this.engine.leadSequence.splice(idx, 1);
            } else {
                this.engine.leadSequence.push({ pitch: midi, step: step, duration: 1 });
            }
        } else if (this.activeTrack === "bass") {
            const idx = this.engine.bassSequence.findIndex(n => n.pitch === midi && n.step === step);
            if (idx >= 0) {
                this.engine.bassSequence.splice(idx, 1);
            } else {
                this.engine.bassSequence.push({ pitch: midi, step: step, duration: 1 });
            }
        } else if (this.activeTrack === "chords") {
            // Chord nodes
            const existingChordIdx = this.engine.chordSequence.findIndex(c => c.step === step);
            if (existingChordIdx >= 0) {
                const chordObj = this.engine.chordSequence[existingChordIdx];
                const pIdx = chordObj.pitches.indexOf(midi);
                if (pIdx >= 0) {
                    chordObj.pitches.splice(pIdx, 1);
                    if (chordObj.pitches.length === 0) {
                        this.engine.chordSequence.splice(existingChordIdx, 1);
                    }
                } else {
                    chordObj.pitches.push(midi);
                }
            } else {
                this.engine.chordSequence.push({ pitches: [midi], step: step, duration: 4 });
            }
        }
    }

    updateStepIndicator(step) {
        // Highlight step elements in Sequencer & Piano Roll
        document.querySelectorAll(".seq-step").forEach(el => el.classList.remove("current-play"));
        document.querySelectorAll(`.seq-step.step-${step}`).forEach(el => el.classList.add("current-play"));

        document.querySelectorAll(".piano-cell").forEach(el => el.classList.remove("current-play"));
        document.querySelectorAll(`.piano-cell.step-${step}`).forEach(el => el.classList.add("current-play"));
        
        // Metronome indicator highlight
        const metronomeBtn = document.getElementById("metronomeBtn");
        if (metronomeBtn.classList.contains("active") && step % 4 === 0) {
            metronomeBtn.classList.add("pulse-tick");
            setTimeout(() => metronomeBtn.classList.remove("pulse-tick"), 80);
            
            // Optional tiny sound click
            if (this.engine.ctx) {
                let osc = this.engine.ctx.createOscillator();
                let g = this.engine.ctx.createGain();
                osc.connect(g);
                g.connect(this.engine.ctx.destination);
                osc.frequency.setValueAtTime(step === 0 ? 880 : 440, this.engine.ctx.currentTime);
                g.gain.setValueAtTime(0.08, this.engine.ctx.currentTime);
                g.gain.exponentialRampToValueAtTime(0.001, this.engine.ctx.currentTime + 0.05);
                osc.start();
                osc.stop(this.engine.ctx.currentTime + 0.06);
            }
        }

        // Draw playlist scrolling progress line
        const totalSecs = this.engine.getDuration();
        if (totalSecs > 0 && this.engine.playing) {
            const elapsed = this.engine.ctx.currentTime - this.engine.audioStartTime;
            const progress = (this.engine.playlistPlayheadOffset + elapsed) / totalSecs;
            this.updatePlayheadPosition(progress * 100);
            this.updateLyricsCaption(this.engine.playlistPlayheadOffset + elapsed);
        }
    }

    updatePlayheadPosition(percent) {
        const line = document.getElementById("playlistPlayhead");
        if (line) {
            line.style.left = `${Math.min(99.5, Math.max(0, percent))}%`;
        }
        
        // Update Time display
        const display = document.getElementById("timeDisplay");
        if (display && this.engine.ctx) {
            const t = this.engine.playing ? 
                (this.engine.playlistPlayheadOffset + (this.engine.ctx.currentTime - this.engine.audioStartTime)) : 
                this.engine.playlistPlayheadOffset;
            const min = Math.floor(t / 60);
            const sec = Math.floor(t % 60);
            const ms = Math.floor((t % 1) * 1000);
            display.innerText = `${min.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}.${ms.toString().padStart(3,'0')}`;
        }
    }

    // AI Word Alignment Display (TikTok Auto Caption style)
    updateLyricsCaption(seconds) {
        if (!this.engine.alignmentStamps || this.engine.alignmentStamps.length === 0) return;
        
        let activeIdx = -1;
        for (let i = 0; i < this.engine.alignmentStamps.length; i++) {
            const stamp = this.engine.alignmentStamps[i];
            if (seconds >= stamp.start && seconds <= stamp.end) {
                activeIdx = i;
                break;
            }
        }

        const overlay = document.getElementById("tiktokCaptionOverlay");
        
        if (activeIdx !== -1) {
            const stamp = this.engine.alignmentStamps[activeIdx];
            if (this.lastWordIndex !== activeIdx) {
                this.lastWordIndex = activeIdx;
                this.currentWord = stamp.word;
                
                // Explode particles on new word entry
                this.triggerWordExplosion(stamp.word);
                
                // Render with bounce animation
                overlay.innerHTML = `<span class="tiktok-word active-bounce">${stamp.word}</span>`;
                
                // Highlight corresponding word block in timeline
                document.querySelectorAll(".lyric-block").forEach(el => el.classList.remove("active"));
                const wordBlock = document.getElementById(`lyric-word-${activeIdx}`);
                if (wordBlock) {
                    wordBlock.classList.add("active");
                    wordBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                }
            }
        } else {
            // Check if we are between words or past the end
            this.lastWordIndex = -1;
            this.currentWord = "";
            overlay.innerHTML = `<span class="tiktok-word idle">... AI listening ...</span>`;
        }
    }

    triggerWordExplosion(word) {
        if (!this.canvas) return;
        const x = this.canvas.width / 2;
        const y = this.canvas.height / 2;
        
        const colors = ["#ff6b00", "#00f3ff", "#00ff66", "#ffff00", "#ff00ff"];
        
        // Spawn particles
        for (let i = 0; i < 20; i++) {
            this.particles.push({
                x: x + (Math.random() * 40 - 20),
                y: y + (Math.random() * 40 - 20),
                vx: (Math.random() * 6 - 3),
                vy: (Math.random() * 6 - 3) - 2, // shoot upwards
                alpha: 1.0,
                color: colors[Math.floor(Math.random() * colors.length)],
                size: Math.random() * 4 + 2,
                char: word[i % word.length]
            });
        }
    }

    // Call Auto music generator in Python
    async generateMusic(prompt) {
        const statusEl = document.getElementById("aiStatus");
        statusEl.innerText = "⚡ AI is generating beats...";
        statusEl.className = "status-working";
        
        try {
            const res = await fetch("/api/generate-music", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ prompt: prompt })
            });
            const data = await res.json();
            
            // Set engine values
            this.engine.bpm = data.bpm;
            document.getElementById("bpmInput").value = data.bpm;
            document.getElementById("bpmValue").innerText = data.bpm + " BPM";
            
            document.getElementById("aiScaleDisplay").innerText = `🔑 Key: ${data.scale} (${data.genre.toUpperCase()})`;
            
            // Load sequences
            this.engine.drums = data.drums;
            this.engine.bassSequence = data.synth_bass;
            this.engine.chordSequence = data.synth_chords;
            this.engine.leadSequence = data.synth_lead;
            
            // Refresh visuals
            this.renderSequencer();
            this.renderPianoRoll();
            
            statusEl.innerText = "✨ Beat loaded in DAW successfully!";
            statusEl.className = "status-success";
        } catch(e) {
            console.error(e);
            statusEl.innerText = "❌ Beat generation failed.";
            statusEl.className = "status-error";
        }
    }

    // Visualizer Canvas drawing loops
    startVisualizerLoop() {
        const render = () => {
            this.drawVisualizer();
            this.animationFrameId = requestAnimationFrame(render);
        };
        this.animationFrameId = requestAnimationFrame(render);
    }

    drawVisualizer() {
        if (!this.canvas || !this.ctx) return;
        const w = this.canvas.width;
        const h = this.canvas.height;
        
        // Background clearing
        this.ctx.fillStyle = "rgba(13, 14, 18, 0.25)"; // slight trails
        this.ctx.fillRect(0, 0, w, h);
        
        // Draw subtle grid lines
        this.ctx.strokeStyle = "rgba(45, 49, 60, 0.1)";
        this.ctx.lineWidth = 1;
        for (let i = 0; i < w; i += 30) {
            this.ctx.beginPath();
            this.ctx.moveTo(i, 0);
            this.ctx.lineTo(i, h);
            this.ctx.stroke();
        }
        for (let i = 0; i < h; i += 20) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, i);
            this.ctx.lineTo(w, i);
            this.ctx.stroke();
        }

        // Get FFT data if playing
        let fData = new Uint8Array(128);
        if (this.engine.analyser && this.engine.playing) {
            this.engine.analyser.getByteFrequencyData(fData);
        } else {
            // Fill with small idle hum
            for(let i=0; i<128; i++) {
                fData[i] = 10 + Math.sin(Date.now() / 200 + i/5) * 5;
            }
        }

        // Bass average for pump effects
        let bassSum = 0;
        for (let i = 0; i < 10; i++) bassSum += fData[i];
        const bassAvg = bassSum / 10;
        const pumpFactor = 1 + (bassAvg / 255) * 0.25;

        // Render particles
        this.drawParticles();

        // Update mixer VU meters
        const vuBars = document.querySelectorAll(".vu-bar");
        if (vuBars.length >= 5) {
            if (this.engine.playing) {
                const drVal = (this.engine.drums.kick[this.engine.currentStep] || this.engine.drums.snare[this.engine.currentStep] || this.engine.drums.clap[this.engine.currentStep]) ? 65 + Math.random()*30 : 10 + Math.random()*15;
                const bsVal = this.engine.bassSequence.some(n => n.step === this.engine.currentStep) ? 55 + Math.random()*30 : 5 + Math.random()*10;
                const chVal = this.engine.chordSequence.some(n => n.step === this.engine.currentStep) ? 50 + Math.random()*25 : 5 + Math.random()*8;
                const syVal = this.engine.leadSequence.some(n => n.step === this.engine.currentStep) ? 60 + Math.random()*30 : 5 + Math.random()*12;
                
                let vocVal = 10;
                if (this.engine.audioBuffer && this.currentWord) {
                    vocVal = 55 + Math.random()*40;
                } else if (this.engine.audioBuffer) {
                    vocVal = 15 + Math.random()*12;
                }

                vuBars[0].style.height = `${drVal}%`;
                vuBars[1].style.height = `${bsVal}%`;
                vuBars[2].style.height = `${chVal}%`;
                vuBars[3].style.height = `${syVal}%`;
                vuBars[4].style.height = `${vocVal}%`;
            } else {
                vuBars.forEach(bar => bar.style.height = "0%");
            }
        }

        if (this.canvasMode === "circular") {
            this.drawCircularVisualizer(fData, w, h, pumpFactor);
        } else if (this.canvasMode === "spectrum") {
            this.drawSpectrumVisualizer(fData, w, h);
        } else if (this.canvasMode === "particle") {
            this.drawParticleWaveVisualizer(fData, w, h, pumpFactor);
        }
    }

    drawCircularVisualizer(fData, w, h, pumpFactor) {
        const cx = w / 2;
        const cy = h / 2;
        const baseRadius = 50 * pumpFactor;

        // Glow effect
        this.ctx.shadowBlur = 15;
        this.ctx.shadowColor = "#ff6b00";

        // Draw inner circular waveform
        this.ctx.beginPath();
        const numPoints = 64;
        for (let i = 0; i < numPoints; i++) {
            const angle = (i / numPoints) * Math.PI * 2;
            const magnitude = fData[i % 32] / 2.5;
            const r = baseRadius + magnitude;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;
            
            if (i === 0) this.ctx.moveTo(x, y);
            else this.ctx.lineTo(x, y);
        }
        this.ctx.closePath();
        this.ctx.strokeStyle = "linear-gradient";
        const grad = this.ctx.createRadialGradient(cx, cy, baseRadius - 10, cx, cy, baseRadius + 30);
        grad.addColorStop(0, "#00f3ff");
        grad.addColorStop(1, "#ff6b00");
        this.ctx.strokeStyle = grad;
        this.ctx.lineWidth = 3;
        this.ctx.stroke();

        // High frequency dots surrounding perimeter
        this.ctx.shadowColor = "#00ff66";
        for (let i = 0; i < 40; i++) {
            const angle = (i / 40) * Math.PI * 2 + (Date.now() / 4000);
            const intensity = fData[40 + i] / 20;
            const r = baseRadius + 25 + intensity;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;
            
            this.ctx.fillStyle = `rgba(0, 255, 102, ${0.4 + intensity})`;
            this.ctx.beginPath();
            this.ctx.arc(x, y, 2 + intensity, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Draw word in the circle
        if (this.currentWord) {
            this.ctx.shadowColor = "#00f3ff";
            this.ctx.fillStyle = "white";
            this.ctx.font = `bold ${16 * pumpFactor}px Outfit, Inter, sans-serif`;
            this.ctx.textAlign = "center";
            this.ctx.textBaseline = "middle";
            this.ctx.fillText(this.currentWord, cx, cy);
        }

        // Reset shadow
        this.ctx.shadowBlur = 0;
    }

    drawSpectrumVisualizer(fData, w, h) {
        const barWidth = (w / 40);
        this.ctx.shadowBlur = 4;
        this.ctx.shadowColor = "rgba(0, 243, 255, 0.4)";

        for (let i = 0; i < 40; i++) {
            const val = fData[i];
            const barHeight = (val / 255) * (h - 30);
            
            // Double gradient coloring
            const grad = this.ctx.createLinearGradient(0, h, 0, h - barHeight);
            grad.addColorStop(0, "rgba(0, 243, 255, 0.8)");
            grad.addColorStop(0.5, "rgba(255, 107, 0, 0.8)");
            grad.addColorStop(1, "rgba(0, 255, 102, 0.9)");

            this.ctx.fillStyle = grad;
            
            const x = i * barWidth + 2;
            const y = h - barHeight;
            
            // Draw glassmorphic bars
            this.ctx.fillRect(x, y, barWidth - 4, barHeight);
            
            // Tiny neon peak dots
            this.ctx.fillStyle = "#ffffff";
            this.ctx.fillRect(x, Math.max(0, y - 4), barWidth - 4, 2);
        }
        this.ctx.shadowBlur = 0;
    }

    drawParticleWaveVisualizer(fData, w, h, pumpFactor) {
        // Floating wave lines
        this.ctx.shadowBlur = 10;
        this.ctx.shadowColor = "#ff00ff";
        this.ctx.beginPath();
        this.ctx.lineWidth = 2;
        
        for (let i = 0; i < w; i += 8) {
            const idx = Math.floor((i / w) * 64);
            const val = fData[idx] || 0;
            const y = (h / 2) + Math.sin(i / 15 + Date.now() / 150) * (val / 5) * pumpFactor;
            
            if (i === 0) this.ctx.moveTo(i, y);
            else this.ctx.lineTo(i, y);
        }
        
        const grad = this.ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, "#00f3ff");
        grad.addColorStop(0.5, "#ff00ff");
        grad.addColorStop(1, "#ff6b00");
        this.ctx.strokeStyle = grad;
        this.ctx.stroke();

        this.ctx.shadowBlur = 0;
    }

    drawParticles() {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.alpha -= 0.02;
            p.vy += 0.05; // gravity gravity
            
            if (p.alpha <= 0) {
                this.particles.splice(i, 1);
                continue;
            }

            this.ctx.save();
            this.ctx.globalAlpha = p.alpha;
            this.ctx.fillStyle = p.color;
            this.ctx.shadowBlur = 8;
            this.ctx.shadowColor = p.color;
            
            // Draw character particles or sparkles
            this.ctx.font = `bold ${p.size * 2}px sans-serif`;
            this.ctx.fillText(p.char, p.x, p.y);
            this.ctx.restore();
        }
    }
}
