async function uploadAudio() {
    const fileEl = document.getElementById("audioFile");
    if (!fileEl.files || fileEl.files.length === 0) {
        alert("Please select an audio file first!");
        return;
    }
    
    const file = fileEl.files[0];
    const statusEl = document.getElementById("audioStatus");
    statusEl.innerText = "⏳ Loading and analyzing audio...";
    statusEl.className = "status-working";

    // Ensure DAW Engine is initialized
    if (window.dawEngine) {
        window.dawEngine.init();
        
        // Load audio locally into Web Audio API buffer for low-latency playback
        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                const arrayBuffer = e.target.result;
                window.dawEngine.audioBuffer = await window.dawEngine.ctx.decodeAudioData(arrayBuffer);
                window.dawEngine.audioFileName = file.name;
                
                // Draw local waveform in playlist track
                drawPlaylistWaveform(window.dawEngine.audioBuffer);
            } catch(err) {
                console.error("Local decoding error:", err);
            }
        };
        reader.readAsArrayBuffer(file);
    }

    // Post to backend for beat and energy analysis
    let formData = new FormData();
    formData.append("file", file);

    try {
        const res = await fetch("/api/audio", {
            method: "POST",
            body: formData
        });

        const data = await res.json();

        // Update UI with tempo analysis
        document.getElementById("audioTempoDisplay").innerText = `⚡ Tempo: ${Math.round(data.tempo)} BPM (Duration: ${Math.round(data.duration)}s)`;
        
        // Auto-match DAW BPM to analyzed tempo
        if (window.dawEngine) {
            window.dawEngine.bpm = Math.round(data.tempo);
            document.getElementById("bpmInput").value = Math.round(data.tempo);
            document.getElementById("bpmValue").innerText = Math.round(data.tempo) + " BPM";
        }

        statusEl.innerText = "✅ Audio analysis completed!";
        statusEl.className = "status-success";

        // Auto trigger alignment if text lyrics exist
        const lyricsArea = document.getElementById("lyricsTextarea");
        if (lyricsArea && lyricsArea.value.trim().length > 0) {
            alignText();
        }
    } catch(e) {
        console.error(e);
        statusEl.innerText = "❌ Analysis failed.";
        statusEl.className = "status-error";
    }
}

// Draw a beautiful preview waveform on the playlist Audio track
function drawPlaylistWaveform(audioBuffer) {
    const canvas = document.getElementById("playlistWaveformCanvas");
    if (!canvas) return;
    
    const ctx = canvas.getContext("2d");
    const width = canvas.width = canvas.parentElement.clientWidth;
    const height = canvas.height = canvas.parentElement.clientHeight || 60;
    
    ctx.clearRect(0, 0, width, height);
    
    // Draw grid lines
    ctx.strokeStyle = "rgba(45, 49, 60, 0.15)";
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }
    
    const data = audioBuffer.getChannelData(0);
    const step = Math.ceil(data.length / width);
    const amp = height / 2;
    
    // Draw glowing neon waveform
    ctx.shadowBlur = 4;
    ctx.shadowColor = "#00f3ff";
    ctx.strokeStyle = "#00f3ff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    
    for (let i = 0; i < width; i++) {
        let min = 1.0;
        let max = -1.0;
        for (let j = 0; j < step; j++) {
            const datum = data[(i * step) + j];
            if (datum < min) min = datum;
            if (datum > max) max = datum;
        }
        ctx.moveTo(i, amp + min * amp);
        ctx.lineTo(i, amp + max * amp);
    }
    
    ctx.stroke();
    ctx.shadowBlur = 0;
}