let audioContext;
let audioBuffer;
let audioSource;
let analyser;
let playbackStartTime = 0;
let pauseOffset = 0;
let isPlaying = false;
let beatTimes = [];
let alignmentData = [];

const canvas = document.getElementById("waveformCanvas");
const canvasCtx = canvas ? canvas.getContext("2d") : null;
const transportProgress = document.getElementById("transportProgress");
const transportTime = document.getElementById("transportTime");
const audioStatus = document.getElementById("audioStatus");

function formatTime(seconds) {
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${min}:${sec}`;
}

async function uploadAudio() {
    const file = document.getElementById("audioFile").files[0];
    if (!file) {
        alert("Select an audio file first.");
        return;
    }

    audioStatus.innerText = "Analyzing audio...";

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/audio", {
        method: "POST",
        body: formData
    });

    const data = await res.json();
    beatTimes = data.beat_times || [];
    audioStatus.innerText = `Loaded ${file.name} — tempo ${data.tempo} BPM, duration ${data.duration.toFixed(2)}s`;

    document.getElementById("audioOutput").innerText =
        `Tempo: ${data.tempo}\nDuration: ${data.duration.toFixed(2)}s\nSample Rate: ${data.sr}`;

    document.getElementById("beatOutput").innerText =
        `Beats: ${beatTimes.slice(0, 16).map(t => t.toFixed(2)).join(", ")}`;

    document.getElementById("energyOutput").innerText =
        `Energy Samples: ${data.energy.slice(0, 20).map(e => e.toFixed(4)).join(", ")}`;

    document.getElementById("waveformOutput").innerText =
        `Waveform Points: ${data.waveform.length}`;

    drawWaveform(data.waveform, beatTimes);
    await setupAudioPlayback(file);
}

async function setupAudioPlayback(file) {
    if (!window.AudioContext && !window.webkitAudioContext) {
        audioStatus.innerText = "Web Audio API not supported in this browser.";
        return;
    }

    audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    const arrayBuffer = await file.arrayBuffer();
    audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
}

function drawWaveform(waveform, beats = []) {
    if (!canvasCtx || !canvas) return;

    const width = canvas.width;
    const height = canvas.height;
    canvasCtx.clearRect(0, 0, width, height);
    canvasCtx.fillStyle = "#090b0e";
    canvasCtx.fillRect(0, 0, width, height);

    const middle = height / 2;
    const step = Math.max(1, Math.floor(waveform.length / width));

    canvasCtx.strokeStyle = "#36c2ff";
    canvasCtx.lineWidth = 1.2;
    canvasCtx.beginPath();

    for (let i = 0; i < width; i += 1) {
        const value = waveform[i * step] || 0;
        const y = middle + value * middle * 0.9;
        if (i === 0) {
            canvasCtx.moveTo(i, y);
        } else {
            canvasCtx.lineTo(i, y);
        }
    }

    canvasCtx.stroke();

    if (beats.length > 0) {
        canvasCtx.strokeStyle = "rgba(56, 235, 150, 0.8)";
        canvasCtx.lineWidth = 1;
        beats.forEach((time) => {
            const x = (time / (audioBuffer ? audioBuffer.duration : beats[beats.length-1])) * width;
            canvasCtx.beginPath();
            canvasCtx.moveTo(x, 0);
            canvasCtx.lineTo(x, height);
            canvasCtx.stroke();
        });
    }
}

function togglePlayback() {
    if (!audioBuffer) {
        alert("Upload an audio file before playing.");
        return;
    }

    if (isPlaying) {
        stopPlayback();
    } else {
        startPlayback();
    }
}

function startPlayback() {
    if (!audioContext || !audioBuffer) return;

    audioSource = audioContext.createBufferSource();
    audioSource.buffer = audioBuffer;
    audioSource.connect(audioContext.destination);
    audioSource.onended = () => {
        isPlaying = false;
        pauseOffset = 0;
        document.getElementById("transportPlay").innerText = "Play / Pause";
        document.getElementById("playPauseButton").innerText = "Play";
        updateTransport(0, audioBuffer.duration);
    };

    playbackStartTime = audioContext.currentTime;
    audioSource.start(0, pauseOffset);
    isPlaying = true;
    document.getElementById("transportPlay").innerText = "Pause";
    document.getElementById("playPauseButton").innerText = "Pause";
    requestAnimationFrame(updateAnimationFrame);
}

function stopPlayback() {
    if (!audioSource) return;

    audioSource.stop();
    pauseOffset += audioContext.currentTime - playbackStartTime;
    isPlaying = false;
    document.getElementById("transportPlay").innerText = "Play / Pause";
    document.getElementById("playPauseButton").innerText = "Play";
}

function updateTransport(current, duration) {
    transportTime.innerText = `${formatTime(current)} / ${formatTime(duration)}`;
    const percent = duration > 0 ? (current / duration) * 100 : 0;
    transportProgress.style.width = `${percent}%`;
}

function updateAnimationFrame() {
    if (!isPlaying || !audioBuffer) return;

    const elapsed = audioContext.currentTime - playbackStartTime + pauseOffset;
    updateTransport(elapsed, audioBuffer.duration);
    highlightTimeline(elapsed);

    if (elapsed < audioBuffer.duration) {
        requestAnimationFrame(updateAnimationFrame);
    }
}

function highlightTimeline(currentTime) {
    if (!alignmentData || alignmentData.length === 0) return;

    const timeline = document.getElementById("wordTimeline");
    const children = Array.from(timeline.children);
    children.forEach((child, index) => {
        const item = alignmentData[index];
        if (!item) return;
        const active = currentTime >= item.start && currentTime < item.end;
        child.style.background = active ? "rgba(56, 235, 150, 0.95)" : "rgba(8, 147, 255, 0.12)";
        child.style.color = active ? "#040d12" : "#eef2ff";
    });
}

async function syncLyrics() {
    const text = document.getElementById("lyricsInput").value.trim();
    if (!text) {
        alert("Enter lyrics or text first.");
        return;
    }

    const res = await fetch("/api/align", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, beats: beatTimes })
    });

    const data = await res.json();
    alignmentData = data.alignment || [];
    document.getElementById("alignOutput").innerText = JSON.stringify(alignmentData.slice(0, 20), null, 2);

    const timeline = document.getElementById("wordTimeline");
    timeline.innerHTML = "";

    alignmentData.slice(0, 60).forEach(item => {
        const span = document.createElement("div");
        span.className = "timetrack-word";
        span.innerText = item.word;
        timeline.appendChild(span);
    });
}

function clearTimeline() {
    alignmentData = [];
    document.getElementById("wordTimeline").innerHTML = "";
    document.getElementById("alignOutput").innerText = "";
}

async function generateMusic() {
    const prompt = document.getElementById("promptInput").value.trim();
    if (!prompt) {
        alert("Enter a prompt for music generation.");
        return;
    }

    const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
    });

    const data = await res.json();
    document.getElementById("generationOutput").innerText = JSON.stringify(data, null, 2);
}
