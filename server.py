from flask import Flask, render_template
import os

from routes.pdf_routes import pdf_bp
from routes.audio_routes import audio_bp
from routes.align_routes import align_bp
from routes.generation_routes import generation_bp

app = Flask(__name__)

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER

@app.route("/")
def home():
    return render_template("index.html")


# Register APIs
app.register_blueprint(pdf_bp, url_prefix="/api")
app.register_blueprint(audio_bp, url_prefix="/api")
app.register_blueprint(align_bp, url_prefix="/api")
app.register_blueprint(generation_bp, url_prefix="/api")


if __name__ == "__main__":
    app.run(debug=True)