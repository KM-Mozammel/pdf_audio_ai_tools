async function uploadAudio() {
    const file = document.getElementById("audioFile").files[0];

    let formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/audio", {
        method: "POST",
        body: formData
    });

    const data = await res.json();

    document.getElementById("audioOutput").innerText =
        "Tempo: " + data.tempo + "\nDuration: " + data.duration;

    document.getElementById("beatOutput").innerText =
        "Beats: " + data.beat_frames.slice(0, 20);

    document.getElementById("energyOutput").innerText =
        "Energy: " + data.energy.slice(0, 20);

    document.getElementById("waveformOutput").innerText =
        "Waveform Sample: " + data.waveform.slice(0, 50);
}