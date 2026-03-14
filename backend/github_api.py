import requests
import time
from datetime import datetime, timedelta
from typing import Optional

TAKEN_PHRASES = [
    "i am working", "i'm working", "working on this", "i'll pick",
    "i will work", "assigned to me", "i want to work on this",
    "i'd like to work", "i would like to work", "i plan to work",
    "taking this", "i'll take this", "i can work on this", "i'll work on this",
]

BEGINNER_LABELS = [
    "good first issue", "good-first-issue", "help wanted", "help-wanted",
    "beginner", "easy", "starter", "low-hanging-fruit", "first-timers-only",
]

SKIP_LABELS = [
    "wontfix", "duplicate", "invalid", "blocked",
    "needs-design", "epic",
]


def make_headers(token: str):
    return {
        "Authorization": f"token {token}",
        "Accept": "application/vnd.github.v3+json",
    }


def make_request(url: str, token: str, params: dict = None, extra_headers: dict = None) -> Optional[list | dict]:
    headers = make_headers(token)
    if extra_headers:
        headers.update(extra_headers)

    for attempt in range(3):
        try:
            response = requests.get(url, headers=headers, params=params, timeout=15)

            if response.status_code == 403:
                reset_time = int(response.headers.get("X-RateLimit-Reset", 0))
                wait = max(reset_time - int(time.time()), 1)
                time.sleep(min(wait, 30))
                continue

            if response.status_code == 404:
                return None

            response.raise_for_status()
            return response.json()

        except requests.exceptions.RequestException:
            time.sleep(2)

    return None


def get_issues(repo: str, token: str, days_back: int = 60) -> list:
    since = (datetime.now() - timedelta(days=days_back)).strftime("%Y-%m-%dT%H:%M:%SZ")
    url = f"https://api.github.com/repos/{repo}/issues"
    params = {
        "state": "open",
        "assignee": "none",
        "since": since,
        "per_page": 100,
        "sort": "updated",
        "direction": "desc",
    }

    all_issues = []
    page = 1

    while True:
        params["page"] = page
        data = make_request(url, token, params)

        if not data:
            break

        issues = [i for i in data if "pull_request" not in i]
        all_issues.extend(issues)

        if len(data) < 100:
            break

        page += 1

    return all_issues


def has_linked_pr(repo: str, issue_number: int, token: str) -> bool:
    url = f"https://api.github.com/repos/{repo}/issues/{issue_number}/timeline"
    extra = {"Accept": "application/vnd.github.mockingbird-preview+json"}
    events = make_request(url, token, extra_headers=extra)

    if events:
        for event in events:
            if event.get("event") == "cross-referenced":
                source = event.get("source", {})
                issue_ref = source.get("issue", {})
                pull_request = issue_ref.get("pull_request", {})

                if pull_request:
                    pr_url = pull_request.get("url", "")
                    if pr_url:
                        pr_data = make_request(pr_url, token)
                        if pr_data and pr_data.get("state") == "open":
                            return True
    return False


def is_being_worked_on(repo: str, issue_number: int, token: str) -> tuple[bool, str]:
    url = f"https://api.github.com/repos/{repo}/issues/{issue_number}/comments"
    comments = make_request(url, token)

    if not comments:
        return False, ""

    for comment in comments:
        body = comment.get("body", "").lower()
        author = comment.get("user", {}).get("login", "unknown")
        for phrase in TAKEN_PHRASES:
            if phrase in body:
                return True, f"@{author} said: '{phrase}'"

    return False, ""


def estimate_difficulty(issue: dict) -> str:
    labels = [l["name"].lower() for l in issue.get("labels", [])]
    title = issue.get("title", "").lower()
    body = issue.get("body", "") or ""

    if any(l in labels for l in ["easy", "beginner", "good first issue", "good-first-issue", "first-timers-only"]):
        return "EASY"

    easy_kw = ["typo", "documentation", "docs", "readme", "test", "fix typo", "update docs", "add test"]
    if any(kw in title for kw in easy_kw):
        return "EASY"

    hard_kw = ["refactor", "architecture", "redesign", "overhaul", "migration", "rewrite"]
    if any(kw in title for kw in hard_kw):
        return "HARD"

    if len(body) > 2000:
        return "MEDIUM-HARD"

    return "MEDIUM"


def score_issue(issue: dict, is_beginner: bool) -> int:
    score = 0
    title = issue.get("title", "").lower()

    if is_beginner:
        score += 40

    created = datetime.strptime(issue["created_at"], "%Y-%m-%dT%H:%M:%SZ")
    days_old = (datetime.now() - created).days
    if days_old < 7:
        score += 30
    elif days_old < 30:
        score += 20
    elif days_old < 60:
        score += 10

    good_keywords = ["test", "fix", "bug", "typo", "docs", "add", "update", "improve"]
    if any(kw in title for kw in good_keywords):
        score += 15

    if issue.get("comments", 0) > 0:
        score += 10

    return score


def format_issue(issue: dict, repo: str, difficulty: str, score: int, is_beginner: bool) -> dict:
    labels = [l["name"] for l in issue.get("labels", [])]
    created = datetime.strptime(issue["created_at"], "%Y-%m-%dT%H:%M:%SZ")
    updated = datetime.strptime(issue["updated_at"], "%Y-%m-%dT%H:%M:%SZ")

    return {
        "repo": repo,
        "number": issue["number"],
        "title": issue["title"],
        "url": issue["html_url"],
        "created": created.strftime("%Y-%m-%d"),
        "updated": updated.strftime("%Y-%m-%d"),
        "days_old": (datetime.now() - created).days,
        "labels": labels,
        "comments": issue.get("comments", 0),
        "difficulty": difficulty,
        "beginner_friendly": is_beginner,
        "score": score,
    }


def scan_repo(repo: str, token: str, days_back: int, check_prs: bool, check_comments: bool,
              progress_callback=None) -> list:
    """Scan a single repo and return filtered issues."""
    issues = get_issues(repo, token, days_back)
    results = []
    total = len(issues)

    for i, issue in enumerate(issues):
        number = issue["number"]
        labels = [l["name"].lower() for l in issue.get("labels", [])]

        if progress_callback:
            progress_callback(repo, i + 1, total, issue["title"][:60])

        if any(l in labels for l in SKIP_LABELS):
            continue

        if check_prs and has_linked_pr(repo, number, token):
            continue

        if check_comments:
            taken, _ = is_being_worked_on(repo, number, token)
            if taken:
                continue

        is_beginner = any(l in labels for l in BEGINNER_LABELS)
        difficulty = estimate_difficulty(issue)
        score = score_issue(issue, is_beginner)
        formatted = format_issue(issue, repo, difficulty, score, is_beginner)
        results.append(formatted)

    return results
