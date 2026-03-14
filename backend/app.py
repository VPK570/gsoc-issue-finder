from flask import Flask, jsonify, request
from flask_cors import CORS
import threading
import json

import db
import github_api

app = Flask(__name__)
CORS(app)

db.init_db()

# In-memory scan progress tracker
scan_progress = {}  # scan_id -> {repo, current, total, current_title}
scan_progress_lock = threading.Lock()

# ─── Config ──────────────────────────────────────────────────────────────────

@app.route("/api/config", methods=["GET", "POST"])
def config():
    """Get or set GitHub token (stored in a local config file)."""
    import os
    config_path = "config.json"

    if request.method == "GET":
        if os.path.exists(config_path):
            with open(config_path) as f:
                data = json.load(f)
            token = data.get("token", "")
            return jsonify({"has_token": bool(token), "token_preview": f"{token[:8]}..." if token else ""})
        return jsonify({"has_token": False, "token_preview": ""})

    data = request.get_json()
    token = data.get("token", "").strip()
    with open(config_path, "w") as f:
        json.dump({"token": token}, f)
    return jsonify({"ok": True})


def load_token():
    import os
    config_path = "config.json"
    if os.path.exists(config_path):
        with open(config_path) as f:
            return json.load(f).get("token", "")
    return ""


# ─── Repos ───────────────────────────────────────────────────────────────────

@app.route("/api/repos", methods=["GET"])
def get_repos():
    return jsonify(db.get_all_repos())


@app.route("/api/repos", methods=["POST"])
def add_repo():
    data = request.get_json()
    url = data.get("url", "").strip()
    if not url:
        return jsonify({"error": "URL required"}), 400
    # Normalize: strip https://github.com/ prefix if present
    if url.startswith("https://github.com/"):
        url = url[len("https://github.com/"):]
    url = url.strip("/")

    repo, error = db.add_repo(url)
    if error:
        return jsonify({"error": error}), 409
    return jsonify(repo), 201


@app.route("/api/repos/<int:repo_id>", methods=["DELETE"])
def delete_repo(repo_id):
    db.delete_repo(repo_id)
    return jsonify({"ok": True})


@app.route("/api/repos/<int:repo_id>/toggle", methods=["POST"])
def toggle_repo(repo_id):
    data = request.get_json()
    db.toggle_repo(repo_id, data.get("active", True))
    return jsonify({"ok": True})


# ─── Scans ────────────────────────────────────────────────────────────────────

@app.route("/api/scans", methods=["GET"])
def get_scans():
    scans = db.get_all_scans()
    for scan in scans:
        scan["repo_ids"] = json.loads(scan["repo_ids"])
    return jsonify(scans)


@app.route("/api/scans", methods=["POST"])
def create_scan():
    data = request.get_json()
    repo_ids = data.get("repo_ids", [])
    mode = data.get("mode", "full")
    days_back = data.get("days_back", 60)

    if not repo_ids:
        # Use all active repos
        repos = db.get_all_repos()
        repo_ids = [r["id"] for r in repos if r["active"]]

    if not repo_ids:
        return jsonify({"error": "No repos selected"}), 400

    token = load_token()
    if not token:
        return jsonify({"error": "GitHub token not configured"}), 400

    scan = db.create_scan(repo_ids, mode, days_back)
    scan_id = scan["id"]

    # Start background thread
    thread = threading.Thread(target=run_scan, args=(scan_id, repo_ids, token, mode, days_back))
    thread.daemon = True
    thread.start()

    return jsonify(scan), 201


@app.route("/api/scans/<int:scan_id>", methods=["GET"])
def get_scan(scan_id):
    scan = db.get_scan(scan_id)
    if not scan:
        return jsonify({"error": "Not found"}), 404
    scan["repo_ids"] = json.loads(scan["repo_ids"])

    # Attach progress if running
    with scan_progress_lock:
        progress = scan_progress.get(scan_id)
    if progress:
        scan["progress"] = progress

    return jsonify(scan)


@app.route("/api/scans/<int:scan_id>/refresh", methods=["POST"])
def refresh_scan(scan_id):
    """Re-run a scan with the same settings."""
    scan = db.get_scan(scan_id)
    if not scan:
        return jsonify({"error": "Not found"}), 404

    if scan["status"] == "running":
        return jsonify({"error": "Scan already running"}), 409

    token = load_token()
    if not token:
        return jsonify({"error": "GitHub token not configured"}), 400

    repo_ids = json.loads(scan["repo_ids"])
    mode = scan["mode"]
    days_back = scan["days_back"]

    # Reset scan status
    db.update_scan_status(scan_id, "pending")

    thread = threading.Thread(target=run_scan, args=(scan_id, repo_ids, token, mode, days_back))
    thread.daemon = True
    thread.start()

    return jsonify({"ok": True, "scan_id": scan_id})


@app.route("/api/scans/<int:scan_id>", methods=["DELETE"])
def delete_scan(scan_id):
    conn = db.get_db()
    conn.execute("DELETE FROM issues WHERE scan_id = ?", (scan_id,))
    conn.execute("DELETE FROM scans WHERE id = ?", (scan_id,))
    conn.commit()
    conn.close()
    return jsonify({"ok": True})


# ─── Issues ───────────────────────────────────────────────────────────────────

@app.route("/api/scans/<int:scan_id>/issues", methods=["GET"])
def get_issues(scan_id):
    filters = {
        "beginner_only": request.args.get("beginner_only") == "1",
        "difficulty": request.args.get("difficulty"),
        "repo": request.args.get("repo"),
    }
    issues = db.get_issues_for_scan(scan_id, filters)
    return jsonify(issues)


@app.route("/api/scans/<int:scan_id>/progress", methods=["GET"])
def get_scan_progress(scan_id):
    with scan_progress_lock:
        progress = scan_progress.get(scan_id, {})
    scan = db.get_scan(scan_id)
    status = scan["status"] if scan else "unknown"
    return jsonify({"status": status, "progress": progress})


# ─── Bookmarks ────────────────────────────────────────────────────────────────

@app.route("/api/bookmarks", methods=["GET"])
def get_bookmarks():
    return jsonify(db.get_all_bookmarks())


@app.route("/api/bookmarks", methods=["POST"])
def add_bookmark():
    data = request.get_json()
    result, error = db.add_bookmark(data)
    if error:
        return jsonify({"error": error}), 409
    return jsonify(result), 201


@app.route("/api/bookmarks/<int:bookmark_id>", methods=["DELETE"])
def delete_bookmark(bookmark_id):
    db.delete_bookmark(bookmark_id)
    return jsonify({"ok": True})


@app.route("/api/bookmarks/<int:bookmark_id>/notes", methods=["PATCH"])
def update_notes(bookmark_id):
    data = request.get_json()
    db.update_bookmark_notes(bookmark_id, data.get("notes", ""))
    return jsonify({"ok": True})


# ─── Background scan runner ───────────────────────────────────────────────────

def run_scan(scan_id: int, repo_ids: list, token: str, mode: str, days_back: int):
    check_prs = mode == "full"
    check_comments = mode == "full"

    db.update_scan_status(scan_id, "running")

    # Get repo URLs
    all_repos = db.get_all_repos()
    repo_map = {r["id"]: r["url"] for r in all_repos}
    repos = [repo_map[rid] for rid in repo_ids if rid in repo_map]

    all_issues = []

    with scan_progress_lock:
        scan_progress[scan_id] = {
            "repos_total": len(repos),
            "repos_done": 0,
            "current_repo": None,
            "current_issue": 0,
            "total_issues": 0,
            "current_title": "",
            "log": []
        }

    try:
        for repo in repos:
            with scan_progress_lock:
                scan_progress[scan_id]["current_repo"] = repo
                scan_progress[scan_id]["current_issue"] = 0

            def progress_cb(repo_name, current, total, title):
                with scan_progress_lock:
                    scan_progress[scan_id]["current_issue"] = current
                    scan_progress[scan_id]["total_issues"] = total
                    scan_progress[scan_id]["current_title"] = title

            issues = github_api.scan_repo(
                repo, token, days_back, check_prs, check_comments, progress_cb
            )
            all_issues.extend(issues)

            with scan_progress_lock:
                scan_progress[scan_id]["repos_done"] += 1
                scan_progress[scan_id]["log"].append(
                    f"✓ {repo}: {len(issues)} issues found"
                )

        db.save_issues(scan_id, all_issues)
        db.update_scan_status(scan_id, "done", total=len(all_issues))

    except Exception as e:
        db.update_scan_status(scan_id, "error", error=str(e))
    finally:
        # Keep progress for a while, then clean
        import time
        time.sleep(30)
        with scan_progress_lock:
            scan_progress.pop(scan_id, None)


if __name__ == "__main__":
    app.run(debug=True, port=5000, threaded=True)
