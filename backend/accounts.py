"""Tài khoản, đăng nhập và quản trị.

- Người đăng ký ĐẦU TIÊN là quản trị viên (admin), những người sau là người dùng thường.
- Mật khẩu chỉ lưu dạng băm (hash), không ai đọc lại được, kể cả admin.
- Quên mật khẩu admin:  python accounts.py <tên đăng nhập>
"""

import os
import re
import secrets
import sqlite3
import sys
import time
from contextlib import closing
from datetime import date, datetime, timedelta
from functools import wraps
from urllib.parse import urlsplit

from flask import Blueprint, abort, g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

HERE = os.path.dirname(os.path.abspath(__file__))
# Dữ liệu nằm ngoài thư mục website, nên cập nhật website không làm mất tài khoản
DATA_DIR = os.environ.get("DASENSE_DATA") or os.path.join(
    os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), "DaSense"
)
DB_PATH = os.path.join(DATA_DIR, "dasense.db")
OLD_DB_PATH = os.path.join(HERE, "history.db")

MIN_PASSWORD = 8
MAX_FAILS = 5
LOCK_SECONDS = 5 * 60
DUMMY_HASH = generate_password_hash(secrets.token_hex(8))
fails = {}  # tên đăng nhập -> [số lần sai, thời điểm sai gần nhất]

bp = Blueprint("accounts", __name__)


def now():
    return datetime.now().isoformat(timespec="seconds")


def connect():
    db = sqlite3.connect(DB_PATH, timeout=10)
    db.row_factory = sqlite3.Row
    return db


def init_db():
    os.makedirs(DATA_DIR, exist_ok=True)
    fresh = not os.path.exists(DB_PATH)
    with closing(connect()) as db, db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
                password TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
                stamp INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, last_login TEXT);
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY, user_id INTEGER, created TEXT, filename TEXT,
                model TEXT, results TEXT, thumb TEXT);
            CREATE TABLE IF NOT EXISTS analyses (
                id INTEGER PRIMARY KEY, user_id INTEGER, created TEXT NOT NULL,
                label TEXT NOT NULL, confidence REAL NOT NULL);
            """
        )
        # Chuyển lịch sử của bản cũ sang; sẽ thuộc về tài khoản đầu tiên
        if fresh and os.path.exists(OLD_DB_PATH):
            with closing(sqlite3.connect(OLD_DB_PATH)) as old:
                rows = old.execute("SELECT created, filename, model, results, thumb FROM history").fetchall()
            db.executemany(
                "INSERT INTO history (created, filename, model, results, thumb) VALUES (?,?,?,?,?)", rows
            )


def secret_key():
    path = os.path.join(DATA_DIR, "secret.key")
    if not os.path.exists(path):
        with open(path, "w", encoding="ascii") as f:
            f.write(secrets.token_hex(32))
    with open(path, encoding="ascii") as f:
        return f.read().strip()


def setup(app):
    init_db()
    app.config.update(
        SECRET_KEY=secret_key(),
        SESSION_COOKIE_NAME="dasense",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        PERMANENT_SESSION_LIFETIME=timedelta(days=7),
    )
    app.register_blueprint(bp)

    @app.before_request
    def load_user():
        g.user = None
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            origin = request.headers.get("Origin")
            if origin and urlsplit(origin).netloc != request.host:
                abort(403, "Yêu cầu đến từ một trang khác nên bị chặn.")
        if not request.path.startswith("/api/") or "uid" not in session:
            return
        with closing(connect()) as db:
            user = db.execute("SELECT * FROM users WHERE id = ?", (session["uid"],)).fetchone()
        # stamp đổi khi đặt lại mật khẩu, nên mọi phiên đăng nhập cũ hết hiệu lực
        if user and user["active"] and user["stamp"] == session.get("stamp"):
            g.user = user
        else:
            session.clear()


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        if g.user is None:
            return jsonify(error="Bạn cần đăng nhập."), 401
        return view(*args, **kwargs)

    return wrapper


def admin_required(view):
    @wraps(view)
    @login_required
    def wrapper(*args, **kwargs):
        if g.user["role"] != "admin":
            return jsonify(error="Chỉ quản trị viên mới dùng được phần này."), 403
        return view(*args, **kwargs)

    return wrapper


def public(user):
    return user and {k: user[k] for k in ("id", "username", "name", "role")}


def body():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def text(data, key):
    value = data.get(key)
    return value if isinstance(value, str) else ""


def password_error(password):
    if len(password) < MIN_PASSWORD:
        return f"Mật khẩu cần ít nhất {MIN_PASSWORD} ký tự."
    if len(password) > 200:
        return "Mật khẩu quá dài."
    return None


def start_session(user_id, stamp):
    session.clear()
    session.permanent = True
    session["uid"], session["stamp"] = user_id, stamp


def log_analysis(user, top):
    """Ghi số liệu cho trang quản trị: chỉ nhóm bệnh và tỷ lệ, không lưu ảnh."""
    with closing(connect()) as db, db:
        db.execute(
            "INSERT INTO analyses (user_id, created, label, confidence) VALUES (?,?,?,?)",
            (user["id"] if user else None, now(), top["label"], top["confidence"]),
        )


# ---------- Người dùng ----------


@bp.get("/api/me")
def me():
    with closing(connect()) as db:
        empty = db.execute("SELECT 1 FROM users LIMIT 1").fetchone() is None
    return jsonify(user=public(g.user), first_run=empty)


@bp.post("/api/register")
def register():
    data = body()
    username = text(data, "username").strip().lower()
    name = " ".join(text(data, "name").split())
    password = text(data, "password")
    if not 1 <= len(name) <= 60:
        return jsonify(error="Hãy nhập họ tên, tối đa 60 ký tự."), 400
    if not re.fullmatch(r"[a-z0-9_.]{3,30}", username):
        return jsonify(error="Tên đăng nhập dài 3 đến 30 ký tự, chỉ gồm chữ không dấu, số, dấu chấm và gạch dưới."), 400
    if password_error(password):
        return jsonify(error=password_error(password)), 400
    hashed = generate_password_hash(password)
    try:
        with closing(connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")  # hai người đăng ký cùng lúc không thể cùng thành admin
            first = db.execute("SELECT 1 FROM users LIMIT 1").fetchone() is None
            user_id = db.execute(
                "INSERT INTO users (username, name, password, role, created, last_login) VALUES (?,?,?,?,?,?)",
                (username, name, hashed, "admin" if first else "user", now(), now()),
            ).lastrowid
            if first:
                db.execute("UPDATE history SET user_id = ? WHERE user_id IS NULL", (user_id,))
            user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    except sqlite3.IntegrityError:
        return jsonify(error="Tên đăng nhập này đã có người dùng."), 409
    start_session(user_id, 0)
    return jsonify(user=public(user))


@bp.post("/api/login")
def login():
    data = body()
    username = text(data, "username").strip().lower()[:60]
    count, last = fails.get(username, (0, 0))
    if time.time() - last > LOCK_SECONDS:
        count = 0
    if count >= MAX_FAILS:
        return jsonify(error="Sai quá nhiều lần. Hãy thử lại sau 5 phút."), 429
    with closing(connect()) as db:
        user = db.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    # Luôn kiểm tra hash để thời gian trả lời không lộ tên nào có thật
    ok = check_password_hash(user["password"] if user else DUMMY_HASH, text(data, "password"))
    if not (user and ok):
        if len(fails) > 5000:
            fails.clear()
        fails[username] = (count + 1, time.time())
        return jsonify(error="Sai tên đăng nhập hoặc mật khẩu."), 401
    fails.pop(username, None)
    if not user["active"]:
        return jsonify(error="Tài khoản đã bị khóa. Hãy liên hệ quản trị viên."), 403
    with closing(connect()) as db, db:
        db.execute("UPDATE users SET last_login = ? WHERE id = ?", (now(), user["id"]))
    start_session(user["id"], user["stamp"])
    return jsonify(user=public(user))


@bp.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@bp.post("/api/me/password")
@login_required
def change_password():
    data = body()
    if not check_password_hash(g.user["password"], text(data, "current")):
        return jsonify(error="Mật khẩu hiện tại không đúng."), 400
    if password_error(text(data, "password")):
        return jsonify(error=password_error(text(data, "password"))), 400
    set_password(g.user["id"], text(data, "password"))
    start_session(g.user["id"], g.user["stamp"] + 1)
    return jsonify(ok=True)


def set_password(user_id, password):
    with closing(connect()) as db, db:
        db.execute(
            "UPDATE users SET password = ?, stamp = stamp + 1 WHERE id = ?",
            (generate_password_hash(password), user_id),
        )


# ---------- Quản trị ----------


@bp.get("/api/admin/stats")
@admin_required
def stats():
    days = [(date.today() - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    with closing(connect()) as db:
        one = lambda sql: db.execute(sql).fetchone()[0]
        totals = {
            "users": one("SELECT COUNT(*) FROM users"),
            "analyses": one("SELECT COUNT(*) FROM analyses"),
            "guests": one("SELECT COUNT(*) FROM analyses WHERE user_id IS NULL"),
            "saved": one("SELECT COUNT(*) FROM history"),
        }
        labels = dict(map(tuple, db.execute("SELECT label, COUNT(*) FROM analyses GROUP BY label")))
        by_day = dict(
            map(
                tuple,
                db.execute(
                    "SELECT substr(created, 1, 10) AS day, COUNT(*) FROM analyses WHERE created >= ? GROUP BY day",
                    (days[0],),
                ),
            )
        )
    return jsonify(totals=totals, labels=labels, days=[{"day": d, "count": by_day.get(d, 0)} for d in days])


@bp.get("/api/admin/users")
@admin_required
def list_users():
    with closing(connect()) as db:
        rows = db.execute(
            "SELECT id, username, name, role, active, created, last_login,"
            " (SELECT COUNT(*) FROM analyses a WHERE a.user_id = u.id) AS analyses"
            " FROM users u ORDER BY id"
        ).fetchall()
    return jsonify([dict(r) for r in rows])


def other_user(user_id):
    """Admin không tự khóa, hạ quyền hay xóa mình, nên luôn còn ít nhất một admin."""
    if user_id == g.user["id"]:
        abort(400, "Bạn không thể làm việc này với chính tài khoản của mình.")
    with closing(connect()) as db:
        user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if user is None:
        abort(404, "Không tìm thấy tài khoản.")
    return user


@bp.patch("/api/admin/users/<int:user_id>")
@admin_required
def update_user(user_id):
    other_user(user_id)
    data = body()
    if "password" in data:
        if password_error(text(data, "password")):
            return jsonify(error=password_error(text(data, "password"))), 400
        set_password(user_id, text(data, "password"))
    with closing(connect()) as db, db:
        if data.get("role") in ("admin", "user"):
            db.execute("UPDATE users SET role = ? WHERE id = ?", (data["role"], user_id))
        if isinstance(data.get("active"), bool):
            db.execute("UPDATE users SET active = ? WHERE id = ?", (int(data["active"]), user_id))
    return jsonify(ok=True)


@bp.delete("/api/admin/users/<int:user_id>")
@admin_required
def delete_user(user_id):
    other_user(user_id)
    with closing(connect()) as db, db:
        db.execute("DELETE FROM history WHERE user_id = ?", (user_id,))
        db.execute("UPDATE analyses SET user_id = NULL WHERE user_id = ?", (user_id,))
        db.execute("DELETE FROM users WHERE id = ?", (user_id,))
    return jsonify(ok=True)


if __name__ == "__main__":
    from getpass import getpass

    if len(sys.argv) != 2:
        raise SystemExit("Cách dùng: python accounts.py <tên đăng nhập>")
    init_db()
    with closing(connect()) as conn:
        found = conn.execute("SELECT id FROM users WHERE username = ?", (sys.argv[1].lower(),)).fetchone()
    if found is None:
        raise SystemExit("Không có tài khoản này.")
    new = getpass("Mật khẩu mới (chữ gõ vào không hiện ra): ")
    if password_error(new):
        raise SystemExit(password_error(new))
    set_password(found["id"], new)
    print("Đã đổi mật khẩu.")
