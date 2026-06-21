from flask import Blueprint, request, jsonify
import os
from services.music_analysis_service import MusicAnalysisService
from services.music_generation_service import MusicGenerationService

audio_bp = Blueprint("audio_bp", __name__)
service = MusicAnalysisService()

@audio_bp.route("/audio", methods=["POST"])
def audio():
    file = request.files["file"]

    path = os.path.join("uploads", file.filename)
    file.save(path)

    result = service.analyze(path)

    return jsonify(result)