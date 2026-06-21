from flask import Blueprint, request, jsonify
from services.alignment_service import AlignmentService

align_bp = Blueprint("align_bp", __name__)

service = AlignmentService()

@align_bp.route("/align", methods=["POST"])
def align():
    data = request.get_json()
    text = data.get("text", "")

    result = service.align(text)

    return jsonify({
        "alignment": result
    })