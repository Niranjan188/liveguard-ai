from flask import Flask, request, jsonify
from flask_cors import CORS
import numpy as np
import cv2
import torch
from torchvision import models, transforms
from pytorch_grad_cam import GradCAM
from pytorch_grad_cam.utils.image import show_cam_on_image
import base64, io
from PIL import Image
from scipy.fft import fft2, fftshift
import exifread

app = Flask(__name__)
CORS(app)

# Load pretrained EfficientNet (or ResNet)
model = models.efficientnet_b0(pretrained=True)
model.eval()

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize([0.485,0.456,0.406],[0.229,0.224,0.225])
])

def extract_fft_features(img_array):
    gray = cv2.cvtColor(img_array, cv2.COLOR_RGB2GRAY)
    f = fft2(gray)
    fshift = fftshift(f)
    magnitude = 20 * np.log(np.abs(fshift) + 1)
    return float(np.std(magnitude))   # higher std = more GAN artifacts

def analyze_metadata(img_bytes):
    tags = exifread.process_file(io.BytesIO(img_bytes))
    score = 1.0
    if not tags:
        score -= 0.4   # no EXIF = suspicious
    if 'Image Software' in tags:
        score -= 0.2   # AI generation tools often leave software tag
    return max(0.0, score)

@app.route('/analyze', methods=['POST'])
def analyze():
    data = request.json
    img_b64 = data['image'].split(',')[-1]
    img_bytes = base64.b64decode(img_b64)
    img = Image.open(io.BytesIO(img_bytes)).convert('RGB')
    img_array = np.array(img)

    # Spatial features (CNN)
    tensor = transform(img).unsqueeze(0)
    with torch.no_grad():
        features = model.features(tensor)
        pooled = features.mean([2,3]).squeeze().numpy()
    cnn_score = float(np.mean(pooled > 0))

    # Frequency features (FFT)
    fft_score = extract_fft_features(img_array)

    # Metadata
    meta_score = analyze_metadata(img_bytes)

    # Hybrid fusion (simple weighted average — replace with trained classifier)
    confidence = round((cnn_score * 0.5 + min(fft_score/50, 1.0) * 0.35 +
                        (1 - meta_score) * 0.15) * 100, 1)
    label = "AI Generated" if confidence > 50 else "Real"

    # Grad-CAM
    target_layer = model.features[-1]
    cam = GradCAM(model=model, target_layers=[target_layer])
    grayscale_cam = cam(input_tensor=tensor)[0]
    img_resized = cv2.resize(img_array, (224, 224)) / 255.0
    cam_image = show_cam_on_image(img_resized.astype(np.float32),
                                   grayscale_cam, use_rgb=True)
    _, buffer = cv2.imencode('.jpg', cv2.cvtColor(cam_image, cv2.COLOR_RGB2BGR))
    cam_b64 = base64.b64encode(buffer).decode('utf-8')

    return jsonify({
        "label": label,
        "confidence": confidence,
        "authenticity_score": round(100 - confidence),
        "gradcam": f"data:image/jpeg;base64,{cam_b64}",
        "reason": f"Prediction influenced by CNN texture patterns "
                  f"(FFT std: {fft_score:.1f}, metadata: {meta_score:.2f})"
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)