async function alignText() {
    const textEl = document.getElementById("lyricsTextarea");
    if (!textEl || !textEl.value.trim()) {
        alert("Please enter or extract text lyrics first!");
        return;
    }

    const statusEl = document.getElementById("alignStatus");
    statusEl.innerText = "⏳ Running AI vocal alignment...";
    statusEl.className = "status-working";

    const text = textEl.value.trim();
    const audioFilename = window.dawEngine ? window.dawEngine.audioFileName : null;

    try {
        const res = await fetch("/api/align", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                text: text,
                audio_filename: audioFilename
            })
        });

        const data = await res.json();
        const alignment = data.alignment;

        if (window.dawEngine) {
            window.dawEngine.alignmentStamps = alignment;
            window.dawEngine.vocalText = text;
        }

        // Render interactive lyrics timeline in UI
        renderLyricsTimeline(alignment);

        statusEl.innerText = "✅ AI alignment finished successfully!";
        statusEl.className = "status-success";
    } catch(e) {
        console.error(e);
        statusEl.innerText = "❌ Alignment failed.";
        statusEl.className = "status-error";
    }
}

function renderLyricsTimeline(alignment) {
    const container = document.getElementById("lyricsTimelineContainer");
    if (!container) return;

    container.innerHTML = "";

    alignment.forEach((stamp, index) => {
        const block = document.createElement("div");
        block.className = "lyric-block";
        block.id = `lyric-word-${index}`;
        
        // Show confidence with colored dots
        const confColor = stamp.confidence > 0.8 ? "#00ff66" : (stamp.confidence > 0.5 ? "#ffff00" : "#ff3300");
        
        block.innerHTML = `
            <span class="word-text">${stamp.word}</span>
            <span class="word-time">${stamp.start}s</span>
            <span class="word-conf-dot" style="background: ${confColor}" title="Confidence: ${stamp.confidence}"></span>
        `;

        // Click a word to jump playhead to it
        block.addEventListener("click", () => {
            if (window.dawEngine) {
                const isPlaying = window.dawEngine.playing;
                
                // If playing, restart clip from this offset
                if (isPlaying) {
                    window.dawEngine.stop();
                    window.dawEngine.playlistPlayheadOffset = stamp.start;
                    window.dawEngine.play();
                } else {
                    window.dawEngine.playlistPlayheadOffset = stamp.start;
                    const duration = window.dawEngine.getDuration();
                    const percent = duration > 0 ? (stamp.start / duration) * 100 : 0;
                    if (window.dawUI) {
                        window.dawUI.updatePlayheadPosition(percent);
                        window.dawUI.updateLyricsCaption(stamp.start);
                    }
                }
                
                // Highlight active block
                document.querySelectorAll(".lyric-block").forEach(el => el.classList.remove("active"));
                block.classList.add("active");
            }
        });

        container.appendChild(block);
    });
}