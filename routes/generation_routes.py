from flask import Blueprint, request, jsonify
from services.music_generation_service import MusicGenerationService

generation_bp = Blueprint("generation_bp", __name__)
service = MusicGenerationService()

@generation_bp.route("/generate-music", methods=["POST"])
def generate_music():
    data = request.get_json() or {}
    prompt = data.get("prompt", "chill synthwave beat")
    
    result = service.generate(prompt)
    
    return jsonify(result)
