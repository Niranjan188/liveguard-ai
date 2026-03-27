// ================= IMAGE ANALYSIS =================

async function analyzeImage(imgElement) {
  try {
    if (imgElement.dataset.analyzed === "true") return;
    imgElement.dataset.analyzed = "true";

    const canvas = document.createElement('canvas');
    canvas.width = imgElement.naturalWidth || 224;
    canvas.height = imgElement.naturalHeight || 224;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgElement, 0, 0);

    const base64 = canvas.toDataURL('image/jpeg');

    const res = await fetch('http://localhost:5000/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64 })
    });

    const data = await res.json();
    addImageBadge(imgElement, data);

  } catch (err) {
    console.error("Image error:", err);
  }
}

// Add badge to image
function addImageBadge(img, result) {

  let wrapper = img.parentNode;

  if (!wrapper.classList.contains('liveguard-wrapper')) {
    wrapper = document.createElement('div');
    wrapper.className = 'liveguard-wrapper';
    wrapper.style.position = 'relative';
    wrapper.style.display = 'inline-block';

    img.parentNode.insertBefore(wrapper, img);
    wrapper.appendChild(img);
  }

  // Remove old badge
  const oldBadge = wrapper.querySelector('.liveguard-badge');
  if (oldBadge) oldBadge.remove();

  const badge = document.createElement('div');
  badge.className = 'liveguard-badge';

  const isAI = result.label === "AI Generated";

  badge.style.cssText = `
    position:absolute;
    top:5px;
    left:5px;
    background:${isAI ? '#dc2626' : '#16a34a'};
    color:white;
    font-size:11px;
    padding:3px 6px;
    border-radius:4px;
    z-index:9999;
    font-weight:bold;
  `;

  badge.textContent = `${result.label} ${result.confidence}%`;

  wrapper.appendChild(badge);
}

// Scan images
function scanImages() {
  document.querySelectorAll('img').forEach(img => {
    if (!img.dataset.analyzed && img.naturalWidth > 120) {
      if (img.complete) {
        analyzeImage(img);
      } else {
        img.onload = () => analyzeImage(img);
      }
    }
  });
}


// ================= VIDEO ANALYSIS (IMPROVED) =================

const videoResultsMap = new WeakMap();

function analyzeVideo(video) {

  if (video.dataset.analyzed === "true") return;
  video.dataset.analyzed = "true";

  videoResultsMap.set(video, []);

  setInterval(async () => {

    if (video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);

    const base64 = canvas.toDataURL('image/jpeg');

    try {
      const res = await fetch('http://localhost:5000/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64 })
      });

      const data = await res.json();

      let results = videoResultsMap.get(video);
      results.push(data.confidence);

      // Keep last 5 frames
      if (results.length > 5) results.shift();

      // Average
      const avg =
        results.reduce((a, b) => a + b, 0) / results.length;

      const label = avg > 50 ? "AI Generated" : "Real";

      addVideoBadge(video, {
        label: label,
        confidence: avg.toFixed(1)
      });

    } catch (err) {
      console.log("Video error:", err);
    }

  }, 2000); // every 2 sec
}
// Add badge to video
function addVideoBadge(video, result) {

  let wrapper = video.parentNode;

  if (!wrapper.classList.contains('liveguard-video-wrapper')) {
    wrapper = document.createElement('div');
    wrapper.className = 'liveguard-video-wrapper';
    wrapper.style.position = 'relative';
    wrapper.style.display = 'inline-block';

    video.parentNode.insertBefore(wrapper, video);
    wrapper.appendChild(video);
  }

  // Remove old badge
  const oldBadge = wrapper.querySelector('.liveguard-video-badge');
  if (oldBadge) oldBadge.remove();

  const badge = document.createElement('div');
  badge.className = 'liveguard-video-badge';

  const isAI = result.label === "AI Generated";

  badge.style.cssText = `
    position:absolute;
    top:10px;
    left:10px;
    background:${isAI ? '#dc2626' : '#16a34a'};
    color:white;
    font-size:14px;
    padding:6px 10px;
    border-radius:6px;
    z-index:9999;
    font-weight:bold;
  `;

  badge.textContent = `${result.label} ${result.confidence}%`;

  wrapper.appendChild(badge);
}

// Scan videos
function scanVideos() {
  document.querySelectorAll('video').forEach(video => {
    if (!video.dataset.analyzed) {
      analyzeVideo(video);
    }
  });
}


// ================= OBSERVER =================

// Observe page changes (important for Instagram, YouTube, etc.)
const observer = new MutationObserver(() => {
  scanImages();
  scanVideos();
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

// Initial run
scanImages();
scanVideos();