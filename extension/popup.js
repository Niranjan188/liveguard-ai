from flask import Flask, request, jsonify
from flask_cors import CORS
from PIL import Image
import torch
import torchvision.transforms as transforms

app = Flask(__name__)
CORS(app)

# Dummy model (replace with your real model)
def predict_image(image):
    # Simulated prediction
    return "Safe"

@app.route("/")
def home():
    return "DeepGuard AI Backend Running"

@app.route("/predict", methods=["POST"])
def predict():
    file = request.files["file"]

    image = Image.open(file).convert("RGB")

    result = predict_image(image)

    return jsonify({"prediction": result})

if __name__ == "__main__":
    app.run(debug=True)