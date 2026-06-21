async function alignText() {
    const res = await fetch("/api/align", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: extractedText })
    });

    const data = await res.json();

    document.getElementById("alignOutput").innerText =
        JSON.stringify(data.alignment.slice(0, 15), null, 2);

    const timeline = document.getElementById("timeline");
    timeline.innerHTML = "";

    data.alignment.slice(0, 30).forEach(w => {
        const span = document.createElement("span");
        span.innerText = w.word + " ";
        span.style.padding = "3px";
        span.style.margin = "2px";
        span.style.display = "inline-block";
        span.style.background = "#222";
        span.style.borderRadius = "4px";

        timeline.appendChild(span);
    });
}