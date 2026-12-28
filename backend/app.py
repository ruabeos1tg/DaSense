"""Máy chủ Flask của DaSense.

Chạy:  python app.py   rồi mở http://127.0.0.1:5000
"""

import base64
import glob
import io
import json
import os
from contextlib import closing

from flask import Flask, g, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException

import accounts
from accounts import connect, login_required, now
from model import (
    CLASS_INFO,
    CLASS_NAMES,
    BadImage,
    NotSkinImage,
    image_quality_warnings,
    load_classifier,
    open_image,
    predict,
    validate_skin_image,
)

HERE = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(HERE, "..", "frontend")
RESULTS_DIR = os.path.join(HERE, "results")
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "bmp"}

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 15 * 1024 * 1024
app.json.ensure_ascii = False
accounts.setup(app)
CLASSIFIER = load_classifier()


@app.errorhandler(HTTPException)
def http_error(exc):
    if request.path.startswith("/api/"):
        text = "Ảnh quá lớn. Hãy chọn ảnh dưới 15 MB." if exc.code == 413 else exc.description
        return jsonify(error=text), exc.code
    return exc


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/health")
def health():
    return jsonify(status="ok", model_loaded=CLASSIFIER is not None)


@app.get("/api/classes")
def classes():
    return jsonify([{"label": label, **CLASS_INFO[label]} for label in CLASS_NAMES])


@app.get("/api/model")
def model_info():
    """Mô hình đang chạy và các kết quả đánh giá do train_mamba.py ghi lại."""
    results = []
    for path in glob.glob(os.path.join(RESULTS_DIR, "*.json")):
        with open(path, encoding="utf-8") as f:
            results.append(json.load(f))
    order = ["base", "msa", "mamba", "full"]
    results.sort(key=lambda r: order.index(r["variant"]))
    active = CLASSIFIER and {"key": CLASSIFIER.key, "title": CLASSIFIER.title}
    return jsonify(active=active, results=results)


@app.post("/api/predict")
def api_predict():
    if CLASSIFIER is None:
        return jsonify(error="Chưa có file mô hình. Cần models/skin_mamba.pt hoặc model/skin_model.h5."), 503
    file = request.files.get("image")
    if file is None or not file.filename:
        return jsonify(error="Chưa chọn ảnh."), 400
    if file.filename.rsplit(".", 1)[-1].lower() not in ALLOWED_EXTENSIONS:
        return jsonify(error="Hãy chọn ảnh JPG, PNG, WEBP hoặc BMP."), 400
    try:
        img = open_image(file.read())
    except BadImage as exc:
        return jsonify(error=str(exc)), 400
    try:
        validate_skin_image(img)
    except NotSkinImage as exc:
        return jsonify(error=str(exc)), 400

    results, heatmap = predict(CLASSIFIER, img)
    accounts.log_analysis(g.user, results[0])

    saved = g.user is not None and request.form.get("save") == "1"
    if saved:
        thumb = img.copy()
        thumb.thumbnail((240, 240))
        buf = io.BytesIO()
        thumb.save(buf, "JPEG", quality=82)
        with closing(connect()) as db, db:
            db.execute(
                "INSERT INTO history (user_id, created, filename, model, results, thumb) VALUES (?,?,?,?,?,?)",
                (
                    g.user["id"],
                    now(),
                    file.filename,
                    CLASSIFIER.title,
                    json.dumps([{"label": r["label"], "confidence": r["confidence"]} for r in results]),
                    "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode(),
                ),
            )
    return jsonify(
        top=results[0],
        all=results,
        heatmap=heatmap,
        model=CLASSIFIER.title,
        saved=saved,
        quality_warnings=image_quality_warnings(img),
    )


@app.get("/api/history")
@login_required
def history():
    with closing(connect()) as db:
        rows = db.execute("SELECT * FROM history WHERE user_id = ? ORDER BY id DESC", (g.user["id"],)).fetchall()
    items = []
    for row in rows:
        results = [{**CLASS_INFO[r["label"]], **r} for r in json.loads(row["results"])]
        items.append({**dict(row), "results": results})
    return jsonify(items)


@app.delete("/api/history/<int:item_id>")
@login_required
def delete_one(item_id):
    with closing(connect()) as db, db:
        db.execute("DELETE FROM history WHERE id = ? AND user_id = ?", (item_id, g.user["id"]))
    return jsonify(ok=True)


@app.delete("/api/history")
@login_required
def delete_all():
    with closing(connect()) as db, db:
        db.execute("DELETE FROM history WHERE user_id = ?", (g.user["id"],))
    return jsonify(ok=True)


if __name__ == "__main__":
    # 127.0.0.1: chỉ máy này truy cập được
    app.run(host="127.0.0.1", port=5000, debug=False)
