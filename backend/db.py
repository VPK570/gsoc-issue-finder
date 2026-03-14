import sqlite3
import json
from datetime import datetime

DB_PATH = "gsoc_finder.db"


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_db()
    c = conn.cursor()

    c.executescript("""
        CREATE TABLE IF NOT EXISTS repos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            url TEXT UNIQUE NOT NULL,
            added_at TEXT NOT NULL,
            active INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS scans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            repo_ids TEXT NOT NULL,
            created_at TEXT NOT NULL,
            started_at TEXT,
            finished_at TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            mode TEXT NOT NULL DEFAULT 'full',
            days_back INTEGER NOT NULL DEFAULT 60,
            total_found INTEGER DEFAULT 0,
            error TEXT
        );

        CREATE TABLE IF NOT EXISTS issues (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scan_id INTEGER NOT NULL,
            repo TEXT NOT NULL,
            number INTEGER NOT NULL,
            title TEXT NOT NULL,
            url TEXT NOT NULL,
            created_at TEXT,
            updated_at TEXT,
            labels TEXT,
            comments INTEGER DEFAULT 0,
            difficulty TEXT,
            score INTEGER DEFAULT 0,
            beginner_friendly INTEGER DEFAULT 0,
            days_old INTEGER DEFAULT 0,
            FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS bookmarks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            issue_url TEXT NOT NULL UNIQUE,
            issue_title TEXT NOT NULL,
            issue_repo TEXT NOT NULL,
            issue_number INTEGER NOT NULL,
            difficulty TEXT,
            score INTEGER DEFAULT 0,
            beginner_friendly INTEGER DEFAULT 0,
            labels TEXT,
            added_at TEXT NOT NULL,
            notes TEXT DEFAULT ''
        );
    """)

    conn.commit()
    conn.close()


# ─── Repos ───────────────────────────────────────────────────────────────────

def get_all_repos():
    conn = get_db()
    rows = conn.execute("SELECT * FROM repos ORDER BY added_at DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def add_repo(url: str):
    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO repos (url, added_at) VALUES (?, ?)",
            (url.strip(), datetime.utcnow().isoformat())
        )
        conn.commit()
        row = conn.execute("SELECT * FROM repos WHERE url = ?", (url.strip(),)).fetchone()
        return dict(row), None
    except sqlite3.IntegrityError:
        return None, "Repo already exists"
    finally:
        conn.close()


def delete_repo(repo_id: int):
    conn = get_db()
    conn.execute("DELETE FROM repos WHERE id = ?", (repo_id,))
    conn.commit()
    conn.close()


def toggle_repo(repo_id: int, active: bool):
    conn = get_db()
    conn.execute("UPDATE repos SET active = ? WHERE id = ?", (1 if active else 0, repo_id))
    conn.commit()
    conn.close()


# ─── Scans ────────────────────────────────────────────────────────────────────

def create_scan(repo_ids: list, mode: str, days_back: int):
    conn = get_db()
    conn.execute(
        "INSERT INTO scans (repo_ids, created_at, status, mode, days_back) VALUES (?, ?, 'pending', ?, ?)",
        (json.dumps(repo_ids), datetime.utcnow().isoformat(), mode, days_back)
    )
    conn.commit()
    row = conn.execute("SELECT * FROM scans ORDER BY id DESC LIMIT 1").fetchone()
    conn.close()
    return dict(row)


def update_scan_status(scan_id: int, status: str, error: str = None, total: int = None):
    conn = get_db()
    updates = {"status": status}
    if error:
        updates["error"] = error
    if total is not None:
        updates["total_found"] = total
    if status == "running":
        updates["started_at"] = datetime.utcnow().isoformat()
    if status in ("done", "error"):
        updates["finished_at"] = datetime.utcnow().isoformat()

    set_clause = ", ".join(f"{k} = ?" for k in updates)
    conn.execute(f"UPDATE scans SET {set_clause} WHERE id = ?", (*updates.values(), scan_id))
    conn.commit()
    conn.close()


def get_scan(scan_id: int):
    conn = get_db()
    row = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def get_all_scans():
    conn = get_db()
    rows = conn.execute("SELECT * FROM scans ORDER BY created_at DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


# ─── Issues ───────────────────────────────────────────────────────────────────

def save_issues(scan_id: int, issues: list):
    conn = get_db()
    conn.execute("DELETE FROM issues WHERE scan_id = ?", (scan_id,))
    for issue in issues:
        conn.execute("""
            INSERT INTO issues (scan_id, repo, number, title, url, created_at, updated_at,
                                labels, comments, difficulty, score, beginner_friendly, days_old)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            scan_id,
            issue["repo"],
            issue["number"],
            issue["title"],
            issue["url"],
            issue.get("created"),
            issue.get("updated"),
            json.dumps(issue.get("labels", [])),
            issue.get("comments", 0),
            issue.get("difficulty", "MEDIUM"),
            issue.get("score", 0),
            1 if issue.get("beginner_friendly") else 0,
            issue.get("days_old", 0),
        ))
    conn.execute("UPDATE scans SET total_found = ? WHERE id = ?", (len(issues), scan_id))
    conn.commit()
    conn.close()


def get_issues_for_scan(scan_id: int, filters: dict = None):
    conn = get_db()
    query = "SELECT * FROM issues WHERE scan_id = ?"
    params = [scan_id]

    if filters:
        if filters.get("beginner_only"):
            query += " AND beginner_friendly = 1"
        if filters.get("difficulty"):
            query += " AND difficulty = ?"
            params.append(filters["difficulty"])
        if filters.get("repo"):
            query += " AND repo = ?"
            params.append(filters["repo"])

    query += " ORDER BY score DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    result = []
    for r in rows:
        d = dict(r)
        d["labels"] = json.loads(d.get("labels") or "[]")
        result.append(d)
    return result


# ─── Bookmarks ────────────────────────────────────────────────────────────────

def get_all_bookmarks():
    conn = get_db()
    rows = conn.execute("SELECT * FROM bookmarks ORDER BY added_at DESC").fetchall()
    conn.close()
    result = []
    for r in rows:
        d = dict(r)
        d["labels"] = json.loads(d.get("labels") or "[]")
        result.append(d)
    return result


def add_bookmark(data: dict):
    conn = get_db()
    try:
        conn.execute("""
            INSERT INTO bookmarks (issue_url, issue_title, issue_repo, issue_number,
                                   difficulty, score, beginner_friendly, labels, added_at, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            data["issue_url"],
            data["issue_title"],
            data["issue_repo"],
            data["issue_number"],
            data.get("difficulty"),
            data.get("score", 0),
            1 if data.get("beginner_friendly") else 0,
            json.dumps(data.get("labels", [])),
            datetime.utcnow().isoformat(),
            data.get("notes", ""),
        ))
        conn.commit()
        row = conn.execute("SELECT * FROM bookmarks WHERE issue_url = ?", (data["issue_url"],)).fetchone()
        result = dict(row)
        result["labels"] = json.loads(result.get("labels") or "[]")
        return result, None
    except sqlite3.IntegrityError:
        return None, "Already bookmarked"
    finally:
        conn.close()


def delete_bookmark(bookmark_id: int):
    conn = get_db()
    conn.execute("DELETE FROM bookmarks WHERE id = ?", (bookmark_id,))
    conn.commit()
    conn.close()


def update_bookmark_notes(bookmark_id: int, notes: str):
    conn = get_db()
    conn.execute("UPDATE bookmarks SET notes = ? WHERE id = ?", (notes, bookmark_id))
    conn.commit()
    conn.close()
