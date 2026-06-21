from flask import Blueprint, request, jsonify
import os
from services.pdf_service import PDFService

pdf_bp = Blueprint("pdf_bp", __name__)
service = PDFService()

@pdf_bp.route("/pdf", methods=["POST"])
def pdf():
    file = request.files["file"]

    path = os.path.join("uploads", file.filename)
    file.save(path)

    text = service.extract(path)

    return jsonify({"text": text})