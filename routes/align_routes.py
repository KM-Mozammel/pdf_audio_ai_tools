from flask import Blueprint, request, jsonify
import os
from services.alignment_service import AlignmentService

align_bp = Blueprint("align_bp", __name__)

service = AlignmentService()

@align_bp.route("/align", methods=["POST"])
def align():
    data = request.get_json() or {}
    text = data.get("text", "")
    audio_filename = data.get("audio_filename", None)

    audio_path = None
    if audio_filename:
        # Prevent path traversal
        safe_filename = os.path.basename(audio_filename)
        audio_path = os.path.join("uploads", safe_filename)

    result = service.align(text, audio_path=audio_path)

    return jsonify({
        "alignment": result
    })