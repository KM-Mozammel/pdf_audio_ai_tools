let extractedText = "";

async function uploadPDF() {
    const fileEl = document.getElementById("pdfFile");
    if (!fileEl.files || fileEl.files.length === 0) {
        alert("Please select a PDF file first!");
        return;
    }
    
    const file = fileEl.files[0];
    const statusEl = document.getElementById("pdfStatus");
    statusEl.innerText = "⏳ Extracting text from PDF...";
    statusEl.className = "status-working";
    
    let formData = new FormData();
    formData.append("file", file);

    try {
        const res = await fetch("/api/pdf", {
            method: "POST",
            body: formData
        });

        const data = await res.json();
        extractedText = data.text;
        
        // Load into lyrics panel
        const lyricsArea = document.getElementById("lyricsTextarea");
        if (lyricsArea) {
            lyricsArea.value = extractedText;
        }

        statusEl.innerText = "✅ PDF text extracted successfully!";
        statusEl.className = "status-success";
        
        // Auto trigger alignment if audio exists
        if (window.dawEngine && window.dawEngine.audioFileName) {
            alignText();
        }
    } catch(e) {
        console.error(e);
        statusEl.innerText = "❌ Extraction failed.";
        statusEl.className = "status-error";
    }
}