let extractedText = "";

async function uploadPDF() {
    const file = document.getElementById("pdfFile").files[0];

    let formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/pdf", {
        method: "POST",
        body: formData
    });

    const data = await res.json();

    extractedText = data.text;

    document.getElementById("pdfOutput").innerText = data.text;
}