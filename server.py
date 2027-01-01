#!/usr/bin/env python3
"""StudyTracker 2 — local, dependency-free study tracker with per-user files.

Never expose this service on the public network: binds only to 127.0.0.1.
Polybox is file sync, NOT a multi-writer database: use one running computer at a time.
"""
from __future__ import annotations

import argparse
import copy
import csv
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import shutil
import stat
import tempfile
import threading
import time
import unicodedata
import uuid
import webbrowser
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("STUDYTRACKER_DATA_DIR", ROOT / "data")).expanduser().resolve()
BACKUP_DIR = Path(os.environ.get("STUDYTRACKER_BACKUP_DIR", Path.home() / ".local/share/studytracker/backups")).expanduser().resolve()
STATIC = ROOT / "static"
LOCK = threading.RLock()
SESSIONS: dict[str, str] = {}  # ephemeral browser session -> user id
MAX_REQUEST = 8 * 1024 * 1024
ITERATIONS = 450_000
COLORS = ["#7065EF", "#1AA59A", "#F4A35D", "#488FDD", "#CE6A98", "#9A78D5"]
VALID_STATES = {"todo", "doing", "done"}
PRIORITIES = {"low", "normal", "high"}
REVIEW_OUTCOMES = {"correct", "partial", "incorrect"}
REVIEW_ISSUES = {"concept", "approach", "calculation", "implementation", "instructions", "careless", "time", "verification"}
REVIEW_HELP_TYPES = {"verification", "hint", "guiding_questions", "concept_explanation", "approach_selection", "step_by_step", "debugging", "calculation", "code_generation", "full_solution", "error_identification"}
REVIEW_KEYS = ("difficulty", "outcome", "issue", "help_total", "help_chatgpt", "issues", "strength", "weakness", "skill_gap", "next_action", "chatgpt_interventions")
REVIEW_TEXT_LIMITS = {"strength": 200, "weakness": 200, "skill_gap": 100, "next_action": 160}


def review_multi(value, allowed, label):
    if value in (None, ""):
        return None
    if not isinstance(value, list) or len(value) > 3 or any(not isinstance(x, str) or x not in allowed for x in value) or len(set(value)) != len(value):
        err(f"Ungültige Liste: {label} (maximal drei unterschiedliche Einträge).")
    return value or None



def validate_exercise_review(payload):
    """One optional assessment per task; every value may independently be null.

    Empty data is equivalent to no assessment. All five ratings remain separate
    from timer sessions and cannot accidentally be interpreted as retries.
    """
    if payload is None:
        return None
    if not isinstance(payload, dict):
        err("Exercise-Bewertung muss ein Objekt sein.")
    if set(payload) - set(REVIEW_KEYS):
        err("Unbekanntes Bewertungsfeld.")
    result = {}
    for k in ("difficulty", "help_total", "help_chatgpt"):
        value = payload.get(k)
        result[k] = None if value is None or value == "" else number(value, k, 0 if k != "difficulty" else 1, 5)
    for k, choices in (("outcome", REVIEW_OUTCOMES), ("issue", REVIEW_ISSUES)):
        value = payload.get(k)
        if value in (None, ""):
            result[k] = None
        elif not isinstance(value, str) or value not in choices:
            err("Ungültige Exercise-Bewertung: " + k)
        else:
            result[k] = value
    result["issues"] = review_multi(payload.get("issues"), REVIEW_ISSUES, "issues")
    if result["issue"] and result["issues"] is None:
        result["issues"] = [result["issue"]]
    if result["issue"] and result["issues"] and result["issue"] not in result["issues"]:
        err("Das Hauptproblem muss zu den ausgewählten Problemen gehören.")
    if result["issues"] and not result["issue"]:
        result["issue"] = result["issues"][0]
    for key, limit in REVIEW_TEXT_LIMITS.items():
        value = payload.get(key)
        result[key] = None if value in (None, "") else txt(value, key, limit) or None
    result["chatgpt_interventions"] = review_multi(payload.get("chatgpt_interventions"), REVIEW_HELP_TYPES, "chatgpt_interventions")
    if result["help_total"] is not None and result["help_chatgpt"] is not None and result["help_chatgpt"] > result["help_total"]:
        err("ChatGPT-Hilfe kann nicht höher als gesamte Hilfe sein.")
    return result if any(value is not None for value in result.values()) else None



def now() -> datetime:
    return datetime.now(timezone.utc)


def iso() -> str:
    return now().isoformat(timespec="seconds")


def uid() -> str:
    return uuid.uuid4().hex


def err(msg: str, status: int = 400):
    raise ClientError(msg, status)


class ClientError(Exception):
    def __init__(self, message: str, status: int = 400):
        self.message, self.status = message, status
        super().__init__(message)


def txt(value, label="Text", limit=180, required=False) -> str:
    if not isinstance(value, str):
        err(f"{label} muss Text sein.")
    value = value.strip()
    if len(value) > limit or (required and not value):
        err(f"{label}: bitte 1 bis {limit} Zeichen verwenden.")
    return value


def number(value, label="Zahl", lo=0, hi=100000) -> int:
    if isinstance(value, bool):
        err(f"{label} ist ungültig.")
    try:
        x = int(value)
        if float(value) != x or not lo <= x <= hi:
            raise ValueError()
        return x
    except (TypeError, ValueError, OverflowError):
        err(f"{label} muss eine ganze Zahl zwischen {lo} und {hi} sein.")


def optional_goal(value, label="Wochenziel"):
    """No weekly target is a normal, supported state; 0 means unset for legacy data."""
    if value is None or value == "" or value == 0:
        return None
    return number(value, label, 1, 10080)


def semester_id(state, value):
    if value is None or value == "":
        return None
    sid = txt(value, "Semester-ID", 80, True)
    if not any(x["id"] == sid for x in state.get("semesters", [])):
        err("Semester nicht gefunden.", 404)
    return sid


def check_color(v):
    if not isinstance(v, str) or not re.fullmatch(r"#[a-fA-F0-9]{6}", v):
        err("Ungültige Farbe.")
    return v.upper()


def timestamp(v):
    try:
        if not isinstance(v, str):
            raise ValueError()
        d = datetime.fromisoformat(v.replace("Z", "+00:00"))
        if d.tzinfo is None:
            raise ValueError()
        return d.astimezone(timezone.utc)
    except ValueError:
        err("Datum benötigt ISO-8601 mit Zeitzone.")


def due(v):
    if v is None or v == "":
        return None
    if not isinstance(v, str):
        err("Fälligkeit muss YYYY-MM-DD sein.")
    try:
        d = date.fromisoformat(v)
        if d.isoformat() != v:
            raise ValueError()
    except ValueError:
        err("Fälligkeit muss YYYY-MM-DD sein.")
    return v


def atomic(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(value, ensure_ascii=False, indent=2).encode("utf-8")
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".write-", delete=False) as fp:
            tmp = Path(fp.name)
            fp.write(raw)
            fp.flush()
            os.fsync(fp.fileno())
        os.replace(tmp, path)
    finally:
        if tmp and tmp.exists():
            tmp.unlink()


def read_json(path: Path, default):
    return json.loads(path.read_text("utf-8")) if path.exists() else copy.deepcopy(default)


def accounts_path():
    return DATA_DIR / "accounts.json"


def profile_path(user_id: str):
    if not re.fullmatch(r"[0-9a-f]{32}", user_id):
        err("Ungültige Profil-ID.")
    return DATA_DIR / "profiles" / (user_id + ".json")


_accounts_cache = None


def file_signature(st):
    """Detect replacements even when a sync client preserves mtime/size."""
    return (st.st_dev, st.st_ino, st.st_size, st.st_mtime_ns, st.st_ctime_ns)


def accounts():
    global _accounts_cache
    path = accounts_path()
    with LOCK:
        try:
            signature = file_signature(path.stat())
        except FileNotFoundError:
            _accounts_cache = None
            return {"version": 2, "users": []}
        if _accounts_cache is not None and _accounts_cache[:2] == (path, signature):
            return copy.deepcopy(_accounts_cache[2])
        # Bind the cached signature to the file actually opened, not an earlier
        # path.stat() that could refer to a replaced file.
        with path.open("r", encoding="utf-8") as fp:
            before = file_signature(os.fstat(fp.fileno()))
            data = json.load(fp)
            after = file_signature(os.fstat(fp.fileno()))
        if data.get("version") != 2:
            err("Unbekanntes Kontoformat.", 500)
        _accounts_cache = (path, after, data) if before == after else None
        return copy.deepcopy(data)


def profile_revision(user_id):
    return ":".join(map(str, file_signature(profile_path(user_id).stat())))


def profile_snapshot(user_id):
    with LOCK:
        for _ in range(3):
            revision = profile_revision(user_id)
            data = load_profile(user_id)
            if profile_revision(user_id) == revision:
                return data, revision
        err("Profil wird gerade synchronisiert. Bitte erneut versuchen.", 503)


def empty_productivity():
    """Optional execution-planning data, separate from legacy Today pins."""
    return {"daily_plans": {}, "weekly_reviews": {}, "weekly_plans": {}, "lectures": []}


def clock_time(value):
    if not isinstance(value, str) or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value):
        err("Uhrzeit muss HH:MM sein.")
    return value


def lecture_fields(state, body, existing=None):
    if not isinstance(body, dict):
        err("Vorlesung muss ein Objekt sein.")
    current = existing or {}
    sid = txt(body.get("subject_id", current.get("subject_id", "")), "Fach-ID", 80, True)
    subject(state, sid)
    title = txt(body.get("title", current.get("title", "")), "Vorlesungstitel", 140, True)
    weekday = number(body.get("weekday", current.get("weekday")), "Wochentag", 0, 6)
    start = clock_time(body.get("start_time", current.get("start_time")))
    end = clock_time(body.get("end_time", current.get("end_time")))
    if end <= start:
        err("Vorlesung muss am selben Tag nach ihrem Beginn enden.")
    first = due(body.get("first_date", current.get("first_date")))
    last = due(body.get("last_date", current.get("last_date")))
    if not first or (last and last < first):
        err("Ungültiger Zeitraum der Vorlesung.")
    tz = txt(body.get("timezone", current.get("timezone", "UTC")), "Zeitzone", 80, True)
    try:
        ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError, KeyError):
        err("Unbekannte Zeitzone.")
    attendance = body.get("attendance", current.get("attendance", {}))
    if not isinstance(attendance, dict) or len(attendance) > 350:
        err("Ungültige Anwesenheitsliste.")
    clean = {}
    for day, status in attendance.items():
        if due(day) != day or date.fromisoformat(day).weekday() != weekday or day < first or (last and day > last):
            err("Anwesenheit liegt außerhalb des Vorlesungsplans.")
        if status not in ("attended", "missed", "excused"):
            err("Ungültiger Anwesenheitsstatus.")
        clean[day] = status
    return {"title": title, "subject_id": sid, "weekday": weekday,
            "start_time": start, "end_time": end, "first_date": first,
            "last_date": last, "timezone": tz, "attendance": clean}


def weekly_plan_fields(state, week, value):
    if not week or date.fromisoformat(week).weekday() != 0 or not isinstance(value, dict):
        err("Ungültiger Wochenbeginn oder Wochenplan.")
    days = value.get("days", {})
    outcomes = value.get("outcome_ids", [])
    known = {t["id"] for t in state["tasks"]}
    if not isinstance(days, dict) or len(days) > 7:
        err("Ein Wochenplan umfasst maximal sieben Tage.")
    cleaned = {}
    for day, ids in days.items():
        if due(day) != day or not (date.fromisoformat(week) <= date.fromisoformat(day) < date.fromisoformat(week)+timedelta(days=7)):
            err("Geplanter Tag liegt außerhalb der Woche.")
        if not isinstance(ids, list) or len(ids) > 30 or any(not isinstance(x, str) or x not in known for x in ids) or len(set(ids)) != len(ids):
            err("Ungültige Aufgaben im Wochenplan.")
        cleaned[day] = ids
    if not isinstance(outcomes, list) or len(outcomes) > 3 or any(not isinstance(x, str) or x not in known for x in outcomes) or len(set(outcomes)) != len(outcomes):
        err("Bis zu drei unterschiedliche Wochenziele auswählen.")
    # Optional effort commitments, independent from task estimates and completion.
    raw_subjects = value.get("subject_minutes", {})
    if not isinstance(raw_subjects, dict) or len(raw_subjects) > 500:
        err("Ungültiges Lernzeitbudget je Fach.")
    known_subjects = {entry["id"] for entry in state["subjects"]}
    subject_minutes = {}
    for sid, minutes in raw_subjects.items():
        if not isinstance(sid, str) or sid not in known_subjects:
            err("Unbekanntes Fach im Wochenbudget.")
        if isinstance(minutes, bool):
            err("Lernzeitbudget muss eine Zahl sein.")
        if minutes is None or minutes == "" or minutes == 0:
            continue
        subject_minutes[sid] = number(minutes, "Lernzeitbudget", 1, 10080)
    if sum(subject_minutes.values()) > 10080:
        err("Insgesamt können höchstens 168 Stunden pro Woche geplant werden.")
    return {"days": cleaned, "outcome_ids": outcomes, "subject_minutes": subject_minutes}


def validate_productivity(value, state):
    """Validate persisted daily plans and weekly reflections (including backups)."""
    if value is None:
        return empty_productivity()
    if not isinstance(value, dict):
        err("Produktivitätsdaten müssen ein Objekt sein.")
    raw_days, raw_weeks = value.get("daily_plans", {}), value.get("weekly_reviews", {})
    raw_plans, raw_lectures = value.get("weekly_plans", {}), value.get("lectures", [])
    if (not isinstance(raw_days, dict) or len(raw_days) > 1000 or not isinstance(raw_weeks, dict) or len(raw_weeks) > 200
            or not isinstance(raw_plans, dict) or len(raw_plans) > 260
            or not isinstance(raw_lectures, list) or len(raw_lectures) > 100):
        err("Zu viele oder ungültige Planungseinträge.")
    days, weeks = {}, {}
    known = {t["id"] for t in state.get("tasks", [])}
    for day, plan in raw_days.items():
        if due(day) != day or not isinstance(plan, dict):
            err("Ungültiger Tagesplan.")
        ids = plan.get("priority_ids", [])
        if not isinstance(ids, list) or len(ids) > 3 or any(not isinstance(x, str) or x not in known for x in ids) or len(set(ids)) != len(ids):
            err("Tagesprioritäten müssen unterschiedliche bestehende Aufgaben sein (max. 3).")
        cap = plan.get("capacity_minutes")
        capacity = None if cap is None or cap == "" else number(cap, "Tageskapazität", 1, 1440)
        days[day] = {"priority_ids": ids, "capacity_minutes": capacity}
    for week, review in raw_weeks.items():
        if due(week) != week or date.fromisoformat(week).weekday() != 0 or not isinstance(review, dict):
            err("Ungültiger Wochenreview.")
        weeks[week] = {key: txt(review.get(key, ""), key, limit) for key, limit in
                       (("worked", 1000), ("obstacle", 1000), ("adjustment", 1000), ("if_then", 400))}
    plans = {week: weekly_plan_fields(state, due(week), plan) for week, plan in raw_plans.items()}
    lectures, ids = [], set()
    for raw in raw_lectures:
        if not isinstance(raw, dict):
            err("Ungültige Vorlesung.")
        ident = txt(raw.get("id", ""), "Vorlesungs-ID", 80, True)
        if ident in ids:
            err("Doppelte Vorlesungs-ID.")
        ids.add(ident)
        lectures.append({"id": ident, **lecture_fields(state, raw)})
    return {"daily_plans": days, "weekly_reviews": weeks, "weekly_plans": plans, "lectures": lectures}


def blank_profile():
    return {"version": 2, "subjects": [
        {"id": "mathe", "name": "Mathematik", "color": COLORS[0], "weekly_goal_minutes": None, "semester_id": None, "archived": False},
        {"id": "info", "name": "Informatik", "color": COLORS[1], "weekly_goal_minutes": None, "semester_id": None, "archived": False},
        {"id": "physik", "name": "Physik", "color": COLORS[2], "weekly_goal_minutes": None, "semester_id": None, "archived": False},
    ], "tags": [
        {"id": "uebungen", "name": "Übungen", "color": COLORS[0]},
        {"id": "lesen", "name": "Neuer Stoff", "color": COLORS[1]},
        {"id": "wiederholen", "name": "Wiederholung", "color": COLORS[2]},
        {"id": "pruefung", "name": "Prüfung", "color": COLORS[4]},
        {"id": "vorlesung", "name": "Vorlesung", "color": COLORS[3]},
        {"id": "videos", "name": "Videos", "color": COLORS[5]},
    ], "semesters": [], "tasks": [], "sessions": [], "active_timer": None, "settings": {"weekly_goal_minutes": None, "v4_default_categories_initialized": True, "focus_mode_enabled": True}, "productivity": empty_productivity(), "imports": []}


def migrate_v1_if_needed() -> dict:
    """Adopt a StudyTracker v1 data/state.json on initial account setup only."""
    profile = blank_profile()
    legacy_path = DATA_DIR / "state.json"
    if not legacy_path.exists():
        return profile
    legacy = read_json(legacy_path, {})
    if legacy.get("version") != 1:
        return profile
    profile.update({"subjects": legacy.get("subjects", profile["subjects"]), "tags": legacy.get("tags", profile["tags"]),
                    "sessions": legacy.get("sessions", []), "settings": legacy.get("settings", profile["settings"])})
    for s in profile["sessions"]:
        s.setdefault("task_id", None)
        s.setdefault("break_seconds", 0)
        s.setdefault("breaks", [])
    # Never restore potentially stale live timers.
    archive = DATA_DIR / "legacy-state-v1.json"
    if not archive.exists():
        shutil.copy2(legacy_path, archive)
    return profile


def load_profile(user_id: str):
    p = profile_path(user_id)
    if not p.exists():
        err("Profil nicht gefunden.", 404)
    data = read_json(p, {})
    if data.get("version") != 2:
        err("Profilformat nicht unterstützt.", 500)
    # Non-destructive migration for existing v2 accounts and JSON files.
    data.setdefault("exams", [])
    data.setdefault("semesters", [])
    data.setdefault("settings", {}).setdefault("weekly_goal_minutes", None)
    data["settings"].setdefault("focus_mode_enabled", True)
    data.setdefault("productivity", empty_productivity())
    data["productivity"].setdefault("weekly_plans", {})
    data["productivity"].setdefault("lectures", [])
    for sub in data.get("subjects", []):
        sub.setdefault("semester_id", None)
        sub.setdefault("weekly_goal_minutes", None)
    # One-time upgrade. Users are free to delete or rename the seeded tags later.
    if not data["settings"].get("v4_default_categories_initialized"):
        for ident, name, color in (("vorlesung", "Vorlesung", COLORS[3]), ("videos", "Videos", COLORS[5])):
            if not any(t.get("name", "").casefold() == name.casefold() for t in data.setdefault("tags", [])):
                unique_id = ident if not any(t.get("id") == ident for t in data["tags"]) else uid()
                data["tags"].append({"id": unique_id, "name": name, "color": color})
        data["settings"]["v4_default_categories_initialized"] = True
    for t in data.get("tasks", []):
        t.setdefault("parent_id", None)
        t.setdefault("planned_for", None)
        t.setdefault("exercise_review", None)
        t.setdefault("exercise_review_gpt", None)
        t.setdefault("next_action", "")
        t.setdefault("resume_note", "")
    return data


def save_profile(user_id: str, state):
    p = profile_path(user_id)
    if p.exists():
        try:
            BACKUP_DIR.mkdir(parents=True, exist_ok=True)
            backup = BACKUP_DIR / f"{user_id}-{now().date().isoformat()}.json"
            if not backup.exists():
                shutil.copy2(p, backup)
            old = sorted(BACKUP_DIR.glob(f"{user_id}-????-??-??.json"))
            for item in old[:-30]:
                item.unlink(missing_ok=True)
        except OSError as e:
            print(f"WARNUNG: Backup fehlgeschlagen: {e}")
    atomic(p, state)


def hash_password(password: str, salt: bytes | None = None):
    if salt is None:
        salt = secrets.token_bytes(24)
    return salt.hex(), hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS).hex()


def validate_password(password):
    if not isinstance(password, str) or len(password) < 10 or len(password) > 150:
        err("Passwort: mindestens 10 und höchstens 150 Zeichen.")
    return password


def create_user(body, first=False):
    with LOCK:
        a = accounts()
        if first != (len(a["users"]) == 0):
            err("Kontenerstellung hier nicht erlaubt.", 403)
        name = txt(body.get("display_name", ""), "Anzeigename", 60, True)
        username = txt(body.get("username", ""), "Benutzername", 24, True).lower()
        if not re.fullmatch(r"[a-z][a-z0-9_-]{2,23}", username):
            err("Benutzername: 3–24 Zeichen, Kleinbuchstaben, Zahlen, _ oder -.")
        if any(u["username"] == username for u in a["users"]):
            err("Benutzername bereits vergeben.")
        salt, digest = hash_password(validate_password(body.get("password")))
        user_id = uid()
        record = {"id": user_id, "username": username, "display_name": name, "role": "admin" if first else "user",
                  "salt": salt, "password_hash": digest, "iterations": ITERATIONS, "created_at": iso()}
        # Write the profile first so failed account creation cannot reference a missing file.
        atomic(profile_path(user_id), migrate_v1_if_needed() if first else blank_profile())
        a["users"].append(record)
        atomic(accounts_path(), a)
        return public_user(record)


def public_user(u):
    return {**{k: u[k] for k in ("id", "username", "display_name", "role")},
            "password_required": not u.get("passwordless", False)}


def sign_in(username, password):
    if not isinstance(username, str) or (password is not None and not isinstance(password, str)):
        err("Benutzername oder Passwort falsch.", 401)
    a = accounts()
    u = next((u for u in a["users"] if u["username"] == username.strip().lower()), None)
    if u is None:
        # Timing padding for nonexistent accounts; no password hash leaks.
        hashlib.pbkdf2_hmac("sha256", b"invalid", b"0" * 24, ITERATIONS)
        err("Benutzername oder Passwort falsch.", 401)
    # Passwordless is explicitly opted into by this account, not a server-wide
    # default. Existing accounts without this key always require a password.
    if not u.get("passwordless", False):
        if not isinstance(password, str):
            err("Benutzername oder Passwort falsch.", 401)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(u["salt"]), int(u.get("iterations", ITERATIONS)))
        if not hmac.compare_digest(digest, bytes.fromhex(u["password_hash"])):
            err("Benutzername oder Passwort falsch.", 401)
    token = secrets.token_urlsafe(36)
    with LOCK:
        SESSIONS[token] = u["id"]
    return public_user(u), token


def configure_account_password(user_id, body, current_token=None):
    """Toggle only the authenticated account; no profile or session data changes.

    Disabling requires the current password. Re-enabling requires a new strong
    password, and other sessions for this user are revoked on re-enable.
    """
    if not isinstance(body, dict) or set(body) - {"password_required", "current_password", "new_password"}:
        err("Ungültige Passwort-Einstellungen.")
    required = body.get("password_required")
    if not isinstance(required, bool):
        err("password_required muss true oder false sein.")
    with LOCK:
        a = accounts()
        record = next((u for u in a["users"] if u["id"] == user_id), None)
        if record is None:
            err("Konto nicht gefunden.", 404)
        currently_required = not record.get("passwordless", False)
        if required == currently_required:
            return public_user(record)
        if not required:
            password = body.get("current_password")
            if not isinstance(password, str):
                err("Aktuelles Passwort erforderlich.", 403)
            digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(record["salt"]),
                                         int(record.get("iterations", ITERATIONS)))
            if not hmac.compare_digest(digest, bytes.fromhex(record["password_hash"])):
                err("Aktuelles Passwort falsch.", 403)
            record["passwordless"] = True
        else:
            password = validate_password(body.get("new_password"))
            salt, digest = hash_password(password)
            record.update({"salt": salt, "password_hash": digest, "iterations": ITERATIONS,
                           "passwordless": False})
        atomic(accounts_path(), a)
        if required:
            for token, uid_ in list(SESSIONS.items()):
                if uid_ == user_id and token != current_token:
                    SESSIONS.pop(token, None)
        return public_user(record)


def account_by_id(user_id):
    return next((u for u in accounts()["users"] if u["id"] == user_id), None)


def subject(state, sid):
    x = next((s for s in state["subjects"] if s["id"] == sid), None)
    if not x:
        err("Fach unbekannt.", 404)
    return x


def task(state, tid):
    x = next((s for s in state["tasks"] if s["id"] == tid), None)
    if not x:
        err("Aufgabe unbekannt.", 404)
    return x


def session(state, sid):
    x = next((s for s in state["sessions"] if s["id"] == sid), None)
    if not x:
        err("Lerneinheit unbekannt.", 404)
    return x


def valid_tags(state, values):
    if not isinstance(values, list) or len(values) > 30:
        err("Tags müssen eine Liste mit höchstens 30 Einträgen sein.")
    known = {t["id"] for t in state["tags"]}
    if any(not isinstance(v, str) or v not in known for v in values):
        err("Unbekannter Tag.")
    return list(dict.fromkeys(values))


def validate_parent(state, parent_id, task_id=None, subject_id=None):
    """Only one level of child tasks; all children share the parent's subject."""
    if parent_id is None or parent_id == "":
        return None
    pid = txt(parent_id, "Hauptaufgaben-ID", 80, True)
    if pid == task_id:
        err("Eine Aufgabe kann nicht ihre eigene Hauptaufgabe sein.")
    parent = task(state, pid)
    if parent.get("parent_id"):
        err("Unteraufgaben können keine weiteren Unteraufgaben enthalten.")
    if task_id and any(t.get("parent_id") == task_id for t in state["tasks"]):
        err("Eine Hauptaufgabe mit Unteraufgaben kann nicht selbst Unteraufgabe werden.")
    if parent["subject_id"] != subject_id:
        err("Hauptaufgabe und Unteraufgabe müssen zum gleichen Fach gehören.")
    return pid


def update_task_status(state, row, new_status):
    """Apply bidirectional parent/child completion without changing unrelated children."""
    when = iso()
    status_changed = row["status"] != new_status
    if status_changed:
        row["status"] = new_status
        row["completed_at"] = when if new_status == "done" else None
        row["updated_at"] = when
    children = [t for t in state["tasks"] if t.get("parent_id") == row["id"]]
    if children and status_changed and new_status in ("done", "todo"):
        # Only explicitly completing or reopening the parent cascades to its children.
        # Moving it to in-progress, or editing metadata, preserves child states.
        for child in children:
            child_status = new_status
            if child["status"] != child_status:
                child["status"] = child_status
                child["completed_at"] = when if child_status == "done" else None
                child["updated_at"] = when
    if row.get("parent_id"):
        parent = task(state, row["parent_id"])
        siblings = [t for t in state["tasks"] if t.get("parent_id") == parent["id"]]
        desired = "done" if all(t["status"] == "done" for t in siblings) else "doing" if any(t["status"] != "todo" for t in siblings) else "todo"
        if parent["status"] != desired:
            parent["status"] = desired
            parent["completed_at"] = when if desired == "done" else None
            parent["updated_at"] = when


def reconcile_parent(state, parent_id):
    if not parent_id:
        return
    parent = task(state, parent_id)
    siblings = [t for t in state["tasks"] if t.get("parent_id") == parent_id]
    if siblings:
        desired = "done" if all(t["status"] == "done" for t in siblings) else "doing" if any(t["status"] != "todo" for t in siblings) else "todo"
        if parent["status"] != desired:
            parent["status"] = desired
            parent["completed_at"] = iso() if desired == "done" else None
            parent["updated_at"] = iso()


def task_fields(state, body, existing=None):
    sid = txt(body.get("subject_id", existing["subject_id"] if existing else ""), "Fach-ID", 80, True)
    subject(state, sid)
    raw_planned = body.get("planned_minutes", existing.get("planned_minutes") if existing else None)
    planned = None if raw_planned is None or raw_planned == "" else number(raw_planned, "Schätzung (Minuten)", 1, 100000)
    parent = validate_parent(state, body.get("parent_id", existing.get("parent_id") if existing else None),
                             existing["id"] if existing else None, sid)
    status = body.get("status", existing["status"] if existing else "todo")
    priority = body.get("priority", existing["priority"] if existing else "normal")
    if status not in VALID_STATES or priority not in PRIORITIES:
        err("Status oder Priorität ungültig.")
    fields = {"title": txt(body.get("title", existing["title"] if existing else ""), "Aufgabentitel", 180, True),
              "description": txt(body.get("description", existing["description"] if existing else ""), "Beschreibung", 3000),
              "subject_id": sid, "planned_minutes": planned, "parent_id": parent, "status": status, "priority": priority,
              "due_date": due(body.get("due_date", existing["due_date"] if existing else None)),
              "planned_for": due(body.get("planned_for", existing.get("planned_for") if existing else None)),
              "tags": valid_tags(state, body.get("tags", existing["tags"] if existing else [])),
              "next_action": txt(body.get("next_action", existing.get("next_action", "") if existing else ""), "Nächster Schritt", 200),
              "resume_note": txt(body.get("resume_note", existing.get("resume_note", "") if existing else ""), "Wiederaufnahme", 400)}
    if existing and status != existing["status"]:
        fields["completed_at"] = iso() if status == "done" else None
    return fields


def exam_session_reference(state, body, subject_id, exam_time, existing=None, *, historical=False):
    """Use explicit exam + task IDs, never a title or a semester task ID."""
    old = existing or {}
    eid = body.get("exam_id", old.get("exam_id")) or None
    tid = body.get("exam_task_id", old.get("exam_task_id")) or None
    if not exam_time:
        if eid or tid:
            err("Prüfungszuordnung benötigt den Prüfungsmodus.")
        return {}
    if not eid:
        if tid:
            err("Prüfungsaufgabe benötigt eine Prüfung.")
        return {"exam_id": None, "exam_task_id": None}
    eid = txt(eid, "Prüfung", 80, True)
    exam = next((e for e in state.get("exams", []) if e["id"] == eid), None)
    if not exam or exam["subject_id"] != subject_id:
        err("Prüfung und Fach stimmen nicht überein.")
    if tid:
        tid = txt(tid, "Prüfungsaufgabe", 80, True)
        row = task(state, tid)
        if row["subject_id"] != subject_id or row.get("exam_id", eid) != eid:
            err("Aufgabe und Prüfung stimmen nicht überein.")
        unchanged = old.get("exam_id") == eid and old.get("exam_task_id") == tid
        if not (historical or unchanged):
            if is_project(exam) and row.get("exam_id") != eid:
                err("Aufgabe gehört nicht zu diesem Projekt.")
            # A wall row may represent selected subtasks without selecting the parent itself.
            selected = any(i["task_id"] == tid and i["selected"] for i in exam["items"])
            if not selected and tid not in wall_rows(state, exam):
                err("Aufgabe nicht für diese Prüfung ausgewählt.")
    return {"exam_id": eid, "exam_task_id": tid}


def session_fields(state, body, existing=None, *, historical=False):
    sid = txt(body.get("subject_id", existing["subject_id"] if existing else ""), "Fach-ID", 80, True)
    subject(state, sid)
    task_id = body.get("task_id", existing.get("task_id") if existing else None) or None
    if task_id is not None and task(state, task_id)["subject_id"] != sid:
        err("Aufgabe und Fach stimmen nicht überein.")
    exam_time = (existing or body).get("exam_time") is True
    reference = exam_session_reference(state, body, sid, exam_time, existing, historical=historical)
    if task_id and reference.get("exam_id"):
        err("Semester- und Prüfungsaufgabe dürfen nicht zugleich zugeordnet sein.")
    if exam_time and task_id and not (historical or (existing and existing.get("task_id") == task_id)):
        err("Für Prüfungsaufgaben die Prüfungszuordnung verwenden.")
    start = timestamp(body.get("started_at", existing["started_at"] if existing else None))
    duration = number(body.get("duration_seconds", existing["duration_seconds"] if existing else None), "Lernzeit (Sekunden)", 1, 86400)
    if start > now() + timedelta(days=1):
        err("Startdatum zu weit in der Zukunft.")
    selected_tags = valid_tags(state, body.get("tags", existing["tags"] if existing else []))
    primary = body.get("category_tag_id", existing.get("category_tag_id") if existing else (selected_tags[0] if selected_tags else None))
    if primary in (None, ""):
        primary = None
    elif primary not in {t["id"] for t in state["tags"]}:
        err("Kategorie nicht gefunden.")
    if primary and primary not in selected_tags:
        selected_tags.insert(0, primary)
    timing_unchanged = bool(existing and start == timestamp(existing["started_at"]) and duration == existing["duration_seconds"])
    end = timestamp(existing["ended_at"]) if timing_unchanged else start + timedelta(seconds=duration)
    return {"exam_time": exam_time, **reference,
            "subject_id": sid, "task_id": task_id,
            "category_tag_id": primary,
            "title": txt(body.get("title", existing.get("title", "") if existing else ""), "Beschreibung", 180),
            "notes": txt(body.get("notes", existing.get("notes", "") if existing else ""), "Notizen", 3000),
            "tags": selected_tags,
            "started_at": start.isoformat(timespec="seconds"), "ended_at": end.isoformat(timespec="seconds"),
            "duration_seconds": duration,
            # Edits intentionally retain original break records, and cannot change them.
            "break_seconds": existing.get("break_seconds", 0) if existing else 0,
            "breaks": existing.get("breaks", []) if existing else [],
            # Retain exact focus intervals only if the session timing was unchanged.
            "focus_intervals": existing.get("focus_intervals", []) if timing_unchanged else []}


def active_seconds(t, mode):
    base = t["focus_seconds"] if mode == "focus" else t["break_seconds"]
    if t["mode"] == mode and t["mode_since"]:
        base += max(0, int((now() - timestamp(t["mode_since"])).total_seconds()))
    return base


def timer_switch(t, to_mode):
    old_mode = t["mode"]
    moment = now()
    if old_mode == "focus":
        t["focus_seconds"] = active_seconds(t, "focus")
        t.setdefault("focus_intervals", []).append({
            "started_at": timestamp(t["mode_since"]).isoformat(timespec="seconds"),
            "ended_at": moment.isoformat(timespec="seconds")})
    if old_mode == "break":
        t["break_seconds"] = active_seconds(t, "break")
        begun = timestamp(t["mode_since"])
        t["breaks"].append({"started_at": begun.isoformat(timespec="seconds"),
                            "ended_at": moment.isoformat(timespec="seconds"),
                            "duration_seconds": max(0, int((moment - begun).total_seconds()))})
    t["mode"] = to_mode
    t["mode_since"] = moment.isoformat(timespec="seconds") if to_mode != "paused" else None


def safe_batch_key(v):
    return txt(v, "Batch-ID", 100, True)


def dependency_fields(row):
    if "depends_on" not in row:
        return {}
    refs = row["depends_on"]
    if not isinstance(refs, list) or len(refs) > 150:
        err("Abhängigkeiten als Liste externer IDs angeben.")
    return {"depends_on": list(dict.fromkeys(txt(v, "Abhängigkeit", 160, True) for v in refs))}


def blocked_tasks(exam, tasks):
    """Resolve explicit references locally. Ambiguous or missing prerequisites stay blocked."""
    aliases = {}
    done = set()
    dependencies = {}
    for item in exam["items"]:
        tid = item["task_id"]
        t = tasks[tid]
        complete = item.get("project_completed_at") if is_project(exam) else item["done"]
        if complete:
            done.add(tid)
        code = re.search(r"(?i)\bQ\d+(?:\.\d+)*\b", t["title"])
        for name in (t.get("external_id"), tid, t["title"], code and code.group()):
            if name:
                aliases.setdefault(name.casefold(), set()).add(tid)
        refs = list(t.get("depends_on") or [])
        for line in re.findall(r"(?im)^[ \t*-]*(?:dependenc(?:y|ies)|depends on|prerequisites?|requires|abhängigkeiten|voraussetzungen?)[ \t]*:[ \t]*([^\n]+)", t.get("description") or ""):
            refs.extend(v.strip() for v in re.split(r"[,;]", line) if v.strip().casefold() not in ("", "-", "none", "keine"))
        if refs:
            dependencies[tid] = refs
    blocked = set()
    for tid, refs in dependencies.items():
        for ref in refs:
            ids = aliases.get(ref.casefold(), set())
            if len(ids) != 1 or not ids <= done:
                blocked.add(tid)
                break
    return blocked


def source_week(item):
    """Preserve a printed sheet label, never infer one from exercise numbers or dates."""
    label = item.get("source_week")
    if label is None:
        return {}
    if type(label) is int:
        label = f"Woche {number(label, 'Woche', 1, 999)}"
    return {"source_week": txt(label, "Woche / Blatt", 48, True)}


def is_project(exam):
    return exam.get("kind") == "project"


def exam_active(exam, today):
    # Project deadlines inform planning, not availability. Archive manually.
    return not exam.get("project_archived", False) if is_project(exam) else exam["deadline"] >= today


def project_day(value):
    if value is None or value == "":
        return None
    return number(value, "Projektblock", 1, 366)


def original_project_day(row):
    if "project_day" in row:
        return row["project_day"]
    # Existing imports often put an explicit Day/Night label in the title.
    # Do not infer from exercise numbers, calendar dates or import order.
    for text in (row.get("source_week", ""), row.get("title", "")):
        match = re.search(r"(?i)\b(?:day|night|tag|nacht|block)\s*[:#-]?\s*0*(\d{1,3})\b", text or "")
        if match and 1 <= int(match.group(1)) <= 366:
            return int(match.group(1))
    return None


def project_completion(item, done):
    if done:
        item.setdefault("project_completed_at", None)
        if not item["project_completed_at"]:
            item["project_completed_at"] = iso()
    else:
        item["project_completed_at"] = None


def add_agent_tasks(state, payload, exam=None):
    """Atomic, idempotent import; relationships reference stable external task IDs."""
    if not isinstance(payload, dict) or payload.get("format") != "studytracker.tasks.v1":
        err("Erwartet format: studytracker.tasks.v1.")
    scope = exam["id"] if exam else None
    batch_id = safe_batch_key(payload.get("batch_id"))
    items = payload.get("tasks")
    if not isinstance(items, list) or not 1 <= len(items) <= 150:
        err("Eine Importdatei braucht 1 bis 150 Aufgaben.")
    if any(i.get("batch_id") == batch_id and i.get("exam_id") == scope for i in state["imports"]):
        return {"added": 0, "skipped": len(items), "batch_id": batch_id, "already_imported": True}
    staged = copy.deepcopy(state)
    known_external = {t.get("external_id"): t for t in staged["tasks"] if t.get("external_id") and t.get("exam_id") == scope}
    added, skipped, links = 0, 0, []
    for item in items:
        if not isinstance(item, dict):
            err("Jede Aufgabe muss ein JSON-Objekt sein.")
        ext = txt(item.get("external_id", ""), "Externe Aufgaben-ID", 160, True)
        if ext in known_external:
            skipped += 1
            continue
        # Agents may pin an import to an EXISTING module by its internal ID.
        # Name-based imports remain compatible, but IDs never create new modules.
        requested_sid = item.get("subject_id")
        subject_name = txt(item.get("subject") or "", "Fach", 60)
        sem_name = txt(item.get("semester") or "", "Semester", 80)
        if exam:
            if requested_sid is not None and requested_sid != exam["subject_id"]:
                err("Falsches Prüfungsfach.")
            requested_sid = exam["subject_id"]
        if requested_sid is not None:
            requested_sid = txt(requested_sid, "Fach-ID", 80, True)
            sub = subject(staged, requested_sid)
            if subject_name and subject_name.casefold() != sub["name"].casefold():
                err("Fach-ID und Fachname passen nicht zusammen.")
            if sem_name:
                selected_sem = next((x for x in staged["semesters"] if x["id"] == sub.get("semester_id")), None)
                if not selected_sem or selected_sem["name"].casefold() != sem_name.casefold():
                    err("Semester passt nicht zur gewählten Fach-ID.")
        elif not subject_name:
            err("Entweder 'subject_id' oder 'subject' ist erforderlich.")
        else:
            sub = None
        sem = None
        if requested_sid is None and sem_name:
            sem = next((x for x in staged["semesters"] if x["name"].casefold() == sem_name.casefold()), None)
            if sem is None:
                sem = {"id": uid(), "name": sem_name}
                staged["semesters"].append(sem)
        if requested_sid is None:
            matches = [x for x in staged["subjects"] if x["name"].casefold() == subject_name.casefold()]
            if sem:
                sub = next((x for x in matches if x.get("semester_id") == sem["id"]), None)
            elif len(matches) > 1:
                err("Mehrere Fächer mit diesem Namen. Bitte 'semester' im Import angeben.")
            else:
                sub = matches[0] if matches else None
        if not sub:
            sub = {"id": uid(), "name": subject_name, "color": COLORS[len(staged["subjects"]) % len(COLORS)],
                   "weekly_goal_minutes": None, "semester_id": sem["id"] if sem else None, "archived": False}
            staged["subjects"].append(sub)
        tag_ids = []
        incoming_tags = item.get("tags", [])
        if not isinstance(incoming_tags, list) or len(incoming_tags) > 12:
            err("Pro Aufgabe höchstens 12 Tags.")
        for tag_name in incoming_tags:
            tag_name = txt(tag_name, "Tag", 50, True)
            tag = next((x for x in staged["tags"] if x["name"].casefold() == tag_name.casefold()), None)
            if not tag:
                tag = {"id": uid(), "name": tag_name, "color": COLORS[len(staged["tags"]) % len(COLORS)]}
                staged["tags"].append(tag)
            if tag["id"] not in tag_ids:
                tag_ids.append(tag["id"])
        row = task_fields(staged, {"subject_id": sub["id"], "title": item.get("title", ""),
                                   "description": item.get("description", ""),
                                   "planned_minutes": item.get("planned_minutes"),
                                   "status": "todo", "priority": item.get("priority", "normal"),
                                   "due_date": item.get("due_date"), "planned_for": item.get("planned_for"),
                                   "tags": tag_ids})
        created = {"id": uid(), **row, "external_id": ext,
                   "created_at": iso(), "updated_at": iso(), "completed_at": None, "exercise_review": None, "exercise_review_gpt": None}
        if "project_day" in item and not (exam and is_project(exam)):
            err("Projektblock nur für Projektimporte.")
        if exam:
            created["exam_id"] = scope
            created.update(source_week(item), **dependency_fields(item))
            if is_project(exam) and "project_day" in item:
                created["project_day"] = project_day(item["project_day"])
        staged["tasks"].append(created)
        known_external[ext] = created
        parent_external = item.get("parent_external_id")
        parent_internal = item.get("parent_id")
        if parent_external and parent_internal:
            err("Nur 'parent_id' oder 'parent_external_id' angeben, nicht beide.")
        if parent_internal is not None:
            links.append((created, "internal", txt(parent_internal, "Hauptaufgaben-ID", 80, True)))
        elif parent_external:
            links.append((created, "external", txt(parent_external, "Externe Hauptaufgaben-ID", 160, True)))
        added += 1
    # Resolve parent links in a separate pass, regardless of JSON task order.
    for child, kind, parent_key in links:
        parent = known_external.get(parent_key) if kind == "external" else task(staged, parent_key)
        if not parent or parent.get("exam_id") != scope:
            err(f"Hauptaufgabe nicht gefunden: {parent_key}")
        child["parent_id"] = validate_parent(staged, parent["id"], child["id"], child["subject_id"])
    for parent_id in {child["parent_id"] for child, _, _ in links}:
        reconcile_parent(staged, parent_id)
    if exam:
        target = next(e for e in staged["exams"] if e["id"] == scope)
        if len(target["items"]) + added > 5000:
            err("Zu viele Prüfungsaufgaben.")
        for row in staged["tasks"][len(state["tasks"]):]:
            target["items"].append({"task_id": row["id"], "selected": True, "done": False, "attempts": []})
    staged["imports"].append({**({"exam_id": scope} if scope else {}), "batch_id": batch_id, "at": iso(), "added": added, "skipped": skipped})
    state.clear()
    state.update(staged)
    return {"added": added, "skipped": skipped, "batch_id": batch_id, "already_imported": False}


def exam_fields(s, data):
    if not isinstance(data, dict):
        err("Ungültige Prüfung.")
    sid = txt(data.get("subject_id"), "Fach", 80, True)
    subject(s, sid)
    deadline = due(data.get("deadline"))
    if not deadline:
        err("Datum fehlt.")
    kind = data.get("kind", "exam")
    if kind not in ("exam", "project"):
        err("Ungültiger Termintyp.")
    archived = data.get("project_archived", False)
    if not isinstance(archived, bool):
        err("Ungültiger Projektarchivstatus.")
    return {"title": txt(data.get("title"), "Titel", 140, True),
            "subject_id": sid, "deadline": deadline, **({"kind": kind} if "kind" in data else {}),
            **({"project_archived": archived} if kind == "project" or "project_archived" in data else {})}


# A wall is a view of the selected exam items. Only notes and manual labels
# are persisted. Neither board status nor calendar dates determine practice.
SOURCE_LABEL = re.compile(
    r"(?i)^(?:übungsblatt|blatt|(?:exercise\s+)?sheet|woche|week)\s*[:#-]?\s*\d{1,3}\b")
EXERCISE_TITLE = re.compile(r"(?i)^(?:aufgabe|exercise|problem)\s*\d+\b")


def wall_rows(state, exam, tasks=None, tags=None):
    if tasks is None:
        tasks = {t["id"]: t for t in state["tasks"]}
    if tags is None:
        tags = {t["id"]: t["name"] for t in state["tags"]}
    if is_project(exam):
        rows = {}
        for item in exam["items"]:
            t = tasks[item["task_id"]]
            if t.get("exam_id") != exam["id"]:
                continue
            block = original_project_day(t)
            rows[t["id"]] = {"id": t["id"], "source": f"Day {block}" if block else "",
                             "project_day": block, "members": [t["id"]]}
        return rows
    rows, containers = {}, set()
    for item in exam["items"]:
        if not item["selected"]:
            continue
        taskrow = tasks[item["task_id"]]
        parent = tasks.get(taskrow.get("parent_id"))
        # Imports allow one level. A sheet containing explicitly numbered
        # exercises is a container, whereas parts a/b/c belong to their parent.
        is_sheet = parent and SOURCE_LABEL.fullmatch(parent["title"]) and EXERCISE_TITLE.match(taskrow["title"])
        if is_sheet:
            containers.add(parent["id"])
        main = taskrow if not parent or is_sheet else parent
        key = main["id"]
        if key not in rows:
            sources = [tags.get(tag, "") for tag in main["tags"]]
            sources += [main["title"]]
            if is_sheet:
                sources.append(parent["title"])
            label = next((m.group() for text in sources if (m := SOURCE_LABEL.match(text))), "")
            label = main.get("source_week") or (parent or {}).get("source_week") or label
            rows[key] = {"id": key, "source": label, "members": []}
        if not rows[key]["source"] and taskrow.get("source_week"):
            rows[key]["source"] = taskrow["source_week"]
        rows[key]["members"].append(item["task_id"])
    # A selected sheet header is not a third exercise on a two-exercise sheet.
    for key in containers:
        if key in rows and rows[key]["members"] == [key]:
            del rows[key]
    return rows


def exam_import_hints(state):
    """Read-only candidates. Only external IDs within an exam establish identity."""
    practiced = {i["task_id"] for e in state["exams"] for i in e["items"] if i["attempts"]}
    index = {}
    candidates = {}
    result = []
    project_ids = {e["id"] for e in state["exams"] if is_project(e)}
    for t in state["tasks"]:
        if t.get("exam_id") in project_ids:
            result.append(dict(t))
            continue
        normalized = unicodedata.normalize("NFKC", t["title"]).casefold()
        title = " ".join(re.findall(r"[^\W_]+", normalized))
        # Require a compound exercise number. A lone 7 is too ambiguous.
        match = re.search(r"(?<![\d.])\d+(?:\s*\.\s*\d+)+(?!\d|\.\d)", normalized)
        keys = []
        if title:
            keys.append((t["subject_id"], "title", title))
        if match:
            keys.append((t["subject_id"], "number", re.sub(r"\s+", "", match.group())))
        if t.get("exam_id"):
            row = dict(t)
            matches = list(dict.fromkeys(tid for key in keys for tid in candidates.get(key, [])))
            if matches:
                row["match_ids"] = matches
            for key in keys:
                if key in index:
                    row["possible_match"] = index[key]
                    break
            result.append(row)
        if t["id"] in practiced or t.get("exam_id") or t["status"] == "done":
            kind = "practiced" if t["id"] in practiced else "known" if t.get("exam_id") else "solved"
            for key in keys:
                candidates.setdefault(key, []).append(t["id"])
                if key not in index or kind == "practiced" or index[key]["kind"] == "known":
                    index[key] = {"id": t["id"], "kind": kind, "title": t["title"]}
    return result


# A bare number must lead the title. Explicit exercise labels may follow a
# course or block prefix. Do not pick arbitrary numbers out of topic prose.
WALL_NUMBER = re.compile(
    r"(?i)(?:^#?|\b(?:problem|exercise|aufgabe|task|question|frage|q|nr\.?)\s*[:#]?\s*)"
    r"(\d{1,3}(?:[.\-–]\d+)*)(?!\w|\.\d)")


def number_wall_rows(state, exam, tasks, tags, rows):
    # Keep slots for deselected exercises so a retry, filter or temporary
    # deselection never renumbers its neighbours. Nothing goes into backups.
    catalog = rows
    if not is_project(exam) and any(not i["selected"] for i in exam["items"]):
        all_items = [dict(i, selected=True) for i in exam["items"]]
        catalog = wall_rows(state, dict(exam, items=all_items), tasks, tags)
    groups = exam.get("wall", {}).get("groups", {}) if not is_project(exam) else {}
    positions, occurrences = {}, {}
    for tid, entry in {**catalog, **rows}.items():
        group = groups.get(tid, entry["source"])
        positions[group] = positions.get(group, 0) + 1
        match = WALL_NUMBER.search(tasks[tid]["title"])
        number = match[1] if match else f'#{positions[group]}'
        occurrences.setdefault((group, number), []).append(tid)
    for (_, number), ids in occurrences.items():
        for n, tid in enumerate(ids, 1):
            if tid in rows:
                rows[tid]["number"] = number
                if len(ids) > 1:
                    rows[tid]["occurrence"] = n


def wall_with_readiness(state, exam, tasks, tags):
    rows = wall_rows(state, exam, tasks, tags)
    number_wall_rows(state, exam, tasks, tags, rows)
    blocked = blocked_tasks(exam, tasks)
    for row in rows.values():
        if blocked.intersection(row["members"] + [row["id"]]):
            row["blocked"] = True
    return list(rows.values())


def wall_view(state):
    # Derived references belong only in the response, never in backups.
    if not state.get("exams"):
        return state
    tasks = {t["id"]: t for t in state["tasks"]}
    tags = {t["id"]: t["name"] for t in state["tags"]}
    # Use the same explicit sheet metadata for solved but not yet selected tasks.
    solved = {"items": [{"task_id": t["id"], "selected": True}
                        for t in tasks.values() if t["status"] == "done"]}
    return {**state,
        "solved_rows": list(wall_rows(state, solved, tasks, tags).values()),
        "tasks": [t for t in tasks.values() if not t.get("exam_id")],
        "exam_tasks": exam_import_hints(state),
        "exams": [
        {**exam, "wall_rows": wall_with_readiness(state, exam, tasks, tags)}
        for exam in state["exams"]]}


def validate_wall(raw, valid_ids):
    if not isinstance(raw, dict):
        err("Ungültige Lernwand.")
    groups, days = raw.get("groups", {}), raw.get("days", {})
    if not isinstance(groups, dict) or not isinstance(days, dict):
        err("Ungültige Lernwand.")
    clean = {}
    for key, name in groups.items():
        if key not in valid_ids:
            err("Unbekannte Aufgabe auf der Lernwand.")
        clean[key] = txt(name, "Blatt / Woche", 48)
    for day, ids in days.items():
        if (not day or due(day) != day or not isinstance(ids, list) or len(ids) > 5000
                or any(not isinstance(i, str) or i not in valid_ids for i in ids)
                or len(set(ids)) != len(ids)):
            err("Ungültiger Tageszettel.")
    return {"groups": clean, "days": days}


def restore_baseline(value):
    if not isinstance(value, dict):
        err("Ungültiger Vergleich.")
    result = {"task_id": txt(value.get("task_id"), "ID", 80, True),
              "title": txt(value.get("title"), "Titel", 180, True),
              "self": validate_exercise_review(value.get("self")),
              "gpt": validate_exercise_review(value.get("gpt"))}
    if value.get("exam_id"):
        result.update(exam_id=txt(value["exam_id"], "ID", 80, True),
                      exam_title=txt(value.get("exam_title"), "Prüfung", 180, True),
                      index=number(value.get("index"), "Versuch", 0, 999),
                      at=timestamp(value.get("at")).isoformat(timespec="seconds"))
    if not result["self"] and not result["gpt"]:
        err("Keine frühere Bewertung.")
    return result


def baseline_snapshot(state, target, ref):
    # Attempt arrays only grow. Store the selected observation, never a chain of earlier comparisons.
    if not isinstance(ref, dict):
        err("Ungültiger Vergleich.")
    source = task(state, ref.get("task_id"))
    if source["id"] != target["id"]:
        hint = next((t for t in exam_import_hints(state) if t["id"] == target["id"]), {})
        if source["id"] not in hint.get("match_ids", []):
            err("Unpassender Vergleich.")
    snapshot = {"task_id": source["id"], "title": source["title"]}
    if ref.get("exam_id"):
        exam = next((e for e in state["exams"] if e["id"] == ref["exam_id"]), None)
        if not exam or is_project(exam):
            err("Prüfung nicht gefunden.")
        attempts = next((i["attempts"] for i in exam["items"] if i["task_id"] == source["id"]), [])
        index = number(ref.get("index"), "Versuch", 0, len(attempts)-1)
        a = attempts[index]
        snapshot.update(exam_id=exam["id"], exam_title=exam["title"], index=index,
                        at=a["at"], self=a["self"], gpt=a["gpt"])
    else:
        snapshot.update(self=source.get("exercise_review"), gpt=source.get("exercise_review_gpt"))
    return restore_baseline(snapshot)


def record_exam_attempt(item, body, baseline=None):
    if item["done"] or len(item["attempts"]) >= 1000:
        err("Kein offener Versuch.")
    attempt = {"at": iso(), "self": validate_exercise_review(body.get("self")),
               "gpt": validate_exercise_review(body.get("gpt"))}
    if baseline and (attempt["self"] or attempt["gpt"]):
        attempt["baseline"] = baseline
    item["attempts"].append(attempt)
    item["done"] = True
    return attempt


def finish_exam_timer(state, timer):
    """Use wall grouping, but rate only the specific newly completed exercise."""
    tid = timer["exam_task_id"]
    exam_session_reference(state, timer, timer["subject_id"], True)
    exam = next(e for e in state["exams"] if e["id"] == timer["exam_id"])
    members = set(wall_rows(state, exam).get(tid, {}).get("members", [tid]))
    if is_project(exam):
        return change_exam(state, {"action": "project-complete", "exam_id": exam["id"], "task_id": tid})
    pending = [item for item in exam["items"] if item["task_id"] in members
               and item["selected"] and not item["done"]]
    if not pending:
        return {}
    # A parent may represent only selected children. Never rate a closed parent.
    target = next((i for i in pending if i["task_id"] == tid), pending[0])
    for item in pending:
        record_exam_attempt(item, {})
    return {"focus_attempt": {"task_id": target["task_id"], "index": len(target["attempts"]) - 1,
                              "at": target["attempts"][-1]["at"]}}


def change_wall(state, exam, body):
    rows = wall_rows(state, exam)
    action = body["action"]
    key = txt(body.get("task_id"), "Aufgabe", 80, True)
    if key not in rows:
        err("Wähle zuerst eine Aufgabe für die Prüfung.")
    if action in ("wall-mark", "wall-retry"):
        members = set(rows[key]["members"])
        items = [i for i in exam["items"] if i["task_id"] in members]
        for item in items:
            if is_project(exam):
                project_completion(item, action == "wall-mark")
            elif action == "wall-mark" and not item["done"]:
                record_exam_attempt(item, {})
            elif action == "wall-retry":
                item["done"] = False
        return {}
    wall = exam.setdefault("wall", {"groups": {}, "days": {}})
    if action == "wall-group":
        if body.get("label") is None:
            wall["groups"].pop(key, None)
        else:
            wall["groups"][key] = txt(body["label"], "Blatt / Woche", 48)
        return {}
    day = due(body.get("date"))
    if not day:
        err("Datum für Tageszettel fehlt.")
    # Membership stays in each exam's original note. The shared order is a
    # permutation of (exam, main task) references, never a second task list.
    order = wall_order(state, day)
    ref = (exam["id"], key)
    if action == "wall-add":
        if ref not in order:
            order.append(ref)
    elif action == "wall-remove":
        if ref in order:
            order.remove(ref)
    elif action in ("wall-up", "wall-down") and ref in order:
        direction = 1 if action == "wall-down" else -1
        # Legacy clients move inside a single exam. A filtered view swaps
        # only the visible neighbours, leaving hidden notes in their slots.
        local_day = due(body.get("today"))
        visible = {e["id"] for e in state["exams"] if local_day and exam_active(e, local_day)}
        if body.get("all_subjects") is not True:
            visible = {exam["id"]}
        indices = [i for i, pair in enumerate(order) if pair[0] in visible]
        start = order.index(ref)
        if start not in indices:
            err("Prüfung nicht aktiv.")
        target = indices.index(start) + direction
        if 0 <= target < len(indices):
            end = indices[target]
            order[start], order[end] = order[end], order[start]
    else:
        err("Ungültige Zettelaktion.")
    return write_wall_order(state, day, order)


def append_wall_selection(state, body):
    day, today = due(body.get("date")), due(body.get("today"))
    refs = body.get("refs")
    if not day or not today or not isinstance(refs, list) or not 1 <= len(refs) <= 5000:
        err("Ungültige Tagesauswahl.")
    active = {e["id"]: e for e in state["exams"] if exam_active(e, today)}
    rows = {}
    order = dict.fromkeys(wall_order(state, day))
    # Validate every pair before changing any exam's note.
    for pair in refs:
        if not isinstance(pair, list) or len(pair) != 2:
            err("Ungültige Referenz.")
        eid, tid = (txt(value, "ID", 80, True) for value in pair)
        if eid not in active:
            err("Prüfung nicht aktiv.")
        if eid not in rows:
            rows[eid] = wall_rows(state, active[eid])
        if tid not in rows[eid]:
            err("Aufgabe nicht mehr in der Prüfungsauswahl.")
        order[eid, tid] = None
    return write_wall_order(state, day, list(order))


def write_wall_order(state, day, order):
    if order:
        state.setdefault("wall_order", {})[day] = [list(pair) for pair in order]
    else:
        state.get("wall_order", {}).pop(day, None)
    local = {}
    for eid, tid in order:
        local.setdefault(eid, []).append(tid)
    for e in state["exams"]:
        if e["id"] in local:
            wall = e.setdefault("wall", {"groups": {}, "days": {}})
            wall["days"][day] = local[e["id"]]
        elif "wall" in e:
            e["wall"]["days"].pop(day, None)
    return {}


def wall_order(state, day):
    """Read existing single-exam notes in stable creation order on first use."""
    refs = {(e["id"], tid): None for e in state["exams"]
            for tid in e.get("wall", {}).get("days", {}).get(day, [])}
    saved = state.get("wall_order", {}).get(day, [])
    ordered = dict.fromkeys(tuple(pair) for pair in saved if tuple(pair) in refs)
    ordered.update(refs)
    return list(ordered)


def clean_wall_order(state):
    for day in list(state.get("wall_order", {})):
        ordered = wall_order(state, day)
        if ordered:
            state["wall_order"][day] = [list(pair) for pair in ordered]
        else:
            del state["wall_order"][day]


def restore_wall_order(state, raw):
    if not isinstance(raw, dict):
        err("Ungültige Reihenfolge.")
    valid = {(day, e["id"], tid) for e in state["exams"]
             for day, ids in e.get("wall", {}).get("days", {}).items() for tid in ids}
    for day, pairs in raw.items():
        if not due(day) or not isinstance(pairs, list):
            err("Ungültiger Tageszettel.")
        seen = set()
        for pair in pairs:
            if (not isinstance(pair, list) or len(pair) != 2 or not all(isinstance(i, str) for i in pair)
                    or (day, *pair) not in valid or tuple(pair) in seen):
                err("Ungültiger Verweis auf dem Tageszettel.")
            seen.add(tuple(pair))
    return raw


def restore_exams(s, rows):
    if not isinstance(rows, list) or len(rows) > 500:
        err("Ungültige Prüfungsliste.")
    seen, exams = set(), []
    valid_ids = {t["id"] for t in s["tasks"]}
    for raw in rows:
        exam = exam_fields(s, raw)
        eid = txt(raw.get("id"), "ID", 80, True)
        items = raw.get("items")
        if eid in seen or not isinstance(items, list) or len(items) > 5000:
            err("Ungültige Prüfungsauswahl.")
        seen.add(eid)
        selected = set()
        exam.update(id=eid, items=[])
        notes = raw.get("resume_notes", {})
        if not isinstance(notes, dict) or not notes.keys() <= valid_ids:
            err("Ungültige Wiederaufnahme-Notizen.")
        if notes:
            exam["resume_notes"] = {key: txt(value, "Wiederaufnahme", 400) for key, value in notes.items()}
        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get("selected"), bool) or not isinstance(item.get("done"), bool):
                err("Ungültige Auswahl.")
            tid = txt(item.get("task_id"), "Aufgabe", 80, True)
            attempts = item.get("attempts")
            if tid not in valid_ids or tid in selected or not isinstance(attempts, list) or len(attempts) > 1000:
                err("Ungültige Versuche.")
            selected.add(tid)
            history = []
            for a in attempts:
                if not isinstance(a, dict):
                    err("Ungültiger Versuch.")
                history.append({**({"baseline": restore_baseline(a["baseline"])} if "baseline" in a else {}),
                                "at": timestamp(a.get("at")).isoformat(timespec="seconds"),
                                "self": validate_exercise_review(a.get("self")),
                                "gpt": validate_exercise_review(a.get("gpt"))})
            exam["items"].append({**{k: item[k] for k in ("selected", "done")},
                                  "task_id": tid, "attempts": history,
                                  **({"project_completed_at": timestamp(item["project_completed_at"]).isoformat(timespec="seconds") if item["project_completed_at"] else None} if "project_completed_at" in item else {})})
        if "wall" in raw:
            exam["wall"] = validate_wall(raw["wall"], valid_ids)
        exams.append(exam)
    return exams


def change_exam(s, body):
    # Mutate only the requested link. Never replace history from client state.
    action = body.get("action")
    if action == "wall-append":
        return append_wall_selection(s, body)
    if action == "create":
        if len(s["exams"]) >= 500:
            err("Maximal 500 Prüfungen.")
        exam = dict(exam_fields(s, body), id=uid(), items=[])
        s["exams"].append(exam)
        return {"exam_id": exam["id"]}
    exam = next((e for e in s["exams"] if e["id"] == body.get("exam_id")), None)
    if not exam:
        err("Prüfung nicht gefunden.", 404)
    if action == "edit":
        exam.update(exam_fields(s, {**exam, "title": body.get("title"), "deadline": body.get("deadline"),
                                    "kind": body.get("kind", exam.get("kind", "exam"))}))
        return {}
    if action == "resume-note":
        timer = s.get("active_timer") or {}
        tid = timer.get("exam_task_id")
        if not tid or timer.get("exam_id") != exam["id"] or body.get("task_id") != tid:
            err("Timer hat sich geändert.", 409)
        note = txt(body.get("resume_note"), "Wiederaufnahme", 400)
        if note:
            exam.setdefault("resume_notes", {})[tid] = note
        else:
            exam.get("resume_notes", {}).pop(tid, None)
        return {}
    if action in ("archive-project", "restore-project"):
        if not is_project(exam):
            err("Kein Projekt.")
        exam["project_archived"] = action == "archive-project"
        return {}
    if is_project(exam) and exam.get("project_archived"):
        err("Projekt ist archiviert.")
    if action == "import":
        return add_agent_tasks(s, body.get("payload"), exam)
    if action == "project-create-task":
        if not is_project(exam):
            err("Kein Projekt.")
        fields = {k: body.get(k) for k in ("title", "planned_minutes", "project_day")}
        fields["description"] = body.get("description", "")
        fields.update(subject_id=exam["subject_id"], external_id="manual:" + uid())
        return add_agent_tasks(s, {"format": "studytracker.tasks.v1", "batch_id": "manual:" + uid(),
                                   "tasks": [fields]}, exam)
    if action in ("project-complete", "project-reopen", "project-plan-task"):
        if not is_project(exam):
            err("Kein Projekt.")
        t = task(s, body.get("task_id"))
        item = next((i for i in exam["items"] if i["task_id"] == t["id"]), None)
        if not item or t.get("exam_id") != exam["id"]:
            err("Unpassende Projektaufgabe.")
        if action == "project-plan-task":
            t["project_day"] = project_day(body.get("project_day"))
            t["updated_at"] = iso()
        else:
            project_completion(item, action == "project-complete")
        return {}
    if is_project(exam) and action in ("practice-again", "select", "remove", "retry", "attempt"):
        err("Projektaufgaben werden als To-dos erledigt, nicht als Übungsversuche.")
    if action == "practice-again":
        ids = body.get("task_ids")
        if not isinstance(ids, list) or not 1 <= len(ids) <= 5000:
            err("Ungültige Auswahl.")
        tasks = {t["id"]: t for t in s["tasks"]}
        links = {i["task_id"]: i for i in exam["items"]}
        for tid in dict.fromkeys(txt(x, "ID", 80, True) for x in ids):
            t, link = tasks.get(tid), links.get(tid)
            if not t or t["subject_id"] != exam["subject_id"] or t.get("exam_id", exam["id"]) != exam["id"]:
                err("Unpassende Aufgabe.")
            if t["status"] != "done" and not (link and link["attempts"]):
                err("Aufgabe noch nicht gelöst.")
            if not link:
                if len(exam["items"]) >= 5000:
                    err("Zu viele Prüfungsaufgaben.")
                link = {"task_id": tid, "attempts": []}
                exam["items"].append(link)
            link.update(selected=True, done=False)
        return {}
    if isinstance(action, str) and action.startswith("wall-"):
        return change_wall(s, exam, body)
    if action == "budget":
        week = due(body.get("week_start"))
        plans = s["productivity"]["weekly_plans"]
        old = plans.get(week, {})
        budgets = {**old.get("subject_minutes", {}), exam["subject_id"]: body.get("minutes")}
        plans[week] = weekly_plan_fields(s, week, {**old, "subject_minutes": budgets})
        for key in sorted(plans)[:-156]:
            plans.pop(key)
        return {}
    t = task(s, body.get("task_id"))
    item = next((i for i in exam["items"] if i["task_id"] == t["id"]), None)
    if action == "select":
        if t.get("exam_id", exam["id"]) != exam["id"]:
            err("Falsche Prüfung.")
        if not item:
            if len(exam["items"]) >= 5000 or t["subject_id"] != exam["subject_id"]:
                err("Unpassende Auswahl.")
            item = {"task_id": t["id"], "attempts": [], "done": False, "selected": False}
            exam["items"].append(item)
        if not item["selected"]:
            item.update(selected=True, done=False)
    elif not item or not item["selected"]:
        err("Aufgabe nicht ausgewählt.")
    elif action == "remove":
        item["selected"] = False
        if "wall" in exam:
            active = wall_rows(s, exam)
            for ids in exam["wall"]["days"].values():
                ids[:] = [key for key in ids if key in active]
            clean_wall_order(s)
    elif action == "retry":
        item["done"] = False
    elif action == "rate-focus":
        index = body.get("index")
        if (is_project(exam) or not item["done"] or type(index) is not int or index < 0
                or index != len(item["attempts"]) - 1):
            err("Versuch hat sich geändert.", 409)
        attempt = item["attempts"][index]
        if attempt["at"] != body.get("at") or attempt["self"] or attempt["gpt"]:
            err("Versuch hat sich geändert.", 409)
        baseline = baseline_snapshot(s, t, body["compare"]) if body.get("compare") is not None else None
        attempt.update(self=validate_exercise_review(body.get("self")), gpt=validate_exercise_review(body.get("gpt")))
        if baseline and (attempt["self"] or attempt["gpt"]):
            attempt["baseline"] = baseline
        return {"attempt": attempt}
    elif action == "attempt":
        baseline = baseline_snapshot(s, t, body["compare"]) if body.get("compare") is not None else None
        return {"attempt": record_exam_attempt(item, body, baseline)}
    else:
        err("Ungültige Prüfungsaktion.")
    return {}


def phase_date(value):
    if not due(value) or value < "1000-01-01":
        err("Datum im Format YYYY-MM-DD erforderlich.")
    return value


def calendar_events(rows, limit=2000):
    if not isinstance(rows, list) or len(rows) > limit:
        err("Ungültige Terminliste.")
    result, seen = [], set()
    for row in rows:
        if not isinstance(row, dict) or set(row) - {"id", "date", "title", "kind", "start", "end"}:
            err("Ungültige Terminfelder.")
        key = txt(row.get("id"), "ID", 100, True)
        if key in seen or row.get("kind") not in ("event", "blocked"):
            err("Doppelte ID oder ungültige Terminart.")
        seen.add(key)
        event = dict(id=key, date=phase_date(row.get("date")), kind=row["kind"],
                     title=txt(row.get("title"), "Titel", 100, True))
        if "start" in row or "end" in row:
            for k in ("start", "end"):
                if not isinstance(row.get(k), str) or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", row[k]):
                    err("Start und Ende als HH:MM angeben.")
                event[k] = row[k]
            if event["end"] <= event["start"]:
                err("Ende muss nach Start liegen.")
        result.append(event)
    return result


def validate_phase(s, raw):
    if not isinstance(raw, dict) or not isinstance(raw.get("days"), dict) or not isinstance(raw.get("aliases"), dict):
        err("Ungültige Prüfungsphase.")
    phase = dict(id=txt(raw.get("id"), "ID", 80, True), start=phase_date(raw.get("start")),
                 end=phase_date(raw.get("end")), revision=number(raw.get("revision"), "Revision", 0, 10**9),
                 aliases={}, days={}, events=calendar_events(raw.get("events")))
    if phase["end"] < phase["start"]:
        err("Start liegt nach dem letzten Termin.")
    for sid, alias in raw["aliases"].items():
        subject(s, sid)
        phase["aliases"][sid] = txt(alias, "Kürzel", 10, True)
    for day, entry in raw["days"].items():
        if (not isinstance(entry, dict) or not isinstance(entry.get("free"), bool)
                or not isinstance(entry.get("blocks"), list) or not isinstance(entry.get("milestones"), list)):
            err("Ungültiger Plantag.")
        if entry["free"] and entry["blocks"]:
            err("Freie Tage dürfen keine Lernblöcke enthalten.")
        for sid in entry["blocks"]:
            subject(s, sid)
        marks = []
        for mark in entry["milestones"]:
            if not isinstance(mark, dict):
                err("Ungültiger Meilenstein.")
            sid = mark.get("subject")
            subject(s, sid)
            marks.append(dict(subject=sid, text=txt(mark.get("text"), "Meilenstein", 120, True)))
        phase["days"][phase_date(day)] = dict(free=entry["free"], blocks=entry["blocks"], milestones=marks)
    return phase


def save_phase(s, body):
    phases = s.setdefault("exam_phases", [])
    plan = validate_phase(s, body.get("plan"))
    old = next((p for p in phases if p["id"] == plan["id"]), None)
    if plan["revision"] != (old["revision"] if old else 0):
        err("Plan wurde geändert. Bitte neu laden. / Plan changed. Reload.", 409)
    # Imported events use their own append-only path. A plan edit cannot replace them.
    plan["events"] = list(old["events"]) if old else []
    if "payload" in body:
        payload = body["payload"]
        if (not isinstance(payload, dict) or set(payload) != {"format", "events"}
                or payload["format"] != "studytracker.calendar.v1" or not payload["events"]):
            err("studytracker.calendar.v1 mit Terminen erwartet.")
        known = {e["id"]: e for e in plan["events"]}
        added = []
        for event in calendar_events(payload["events"], 250):
            if not plan["start"] <= event["date"] <= plan["end"]:
                err("Termin ausserhalb der Phase.")
            if event["id"] in known:
                if known[event["id"]] != event:
                    err("ID bereits anders belegt.")
            else:
                added.append(event)
        if len(added) + len(known) > 2000:
            err("Zu viele Termine.")
        if body.get("confirm") is not True:
            return {"preview": added, "skipped": len(payload["events"]) - len(added)}
        if not added:
            return {"already_imported": True}
        if old:
            # The import can only append events, even if the submitted plan was modified.
            plan = {**old, "events": list(old["events"]), "end": plan["end"]}
        plan["events"].extend(added)
    plan["revision"] += 1
    if old:
        phases[phases.index(old)] = plan
    else:
        phases.append(plan)
    return {}


def mutate(user_id, method, path, body):
    with LOCK:
        s = load_profile(user_id)
        parts = path.strip("/").split("/")
        message = {}
        if path == "/api/exam-phase" and method == "POST":
            message = save_phase(s, body)
            if "preview" in message:
                return message
        elif path == "/api/exams" and method == "POST":
            message = change_exam(s, body)
        elif path == "/api/semesters" and method == "POST":
            name = txt(body.get("name", ""), "Semestername", 80, True)
            if any(x["name"].casefold() == name.casefold() for x in s["semesters"]):
                err("Semester existiert bereits.")
            s["semesters"].append({"id": uid(), "name": name})
        elif len(parts) == 3 and parts[1] == "semesters" and method == "PATCH":
            current = next((x for x in s["semesters"] if x["id"] == parts[2]), None)
            if current is None:
                err("Semester nicht gefunden.", 404)
            name = txt(body.get("name", current["name"]), "Semestername", 80, True)
            if any(x["id"] != current["id"] and x["name"].casefold() == name.casefold() for x in s["semesters"]):
                err("Semester existiert bereits.")
            current["name"] = name
        elif len(parts) == 3 and parts[1] == "semesters" and method == "DELETE":
            sid = semester_id(s, parts[2])
            s["semesters"] = [x for x in s["semesters"] if x["id"] != sid]
            for sub in s["subjects"]:
                if sub.get("semester_id") == sid:
                    sub["semester_id"] = None
        elif path == "/api/subjects" and method == "POST":
            name = txt(body.get("name", ""), "Fach", 60, True)
            sem = semester_id(s, body.get("semester_id"))
            if any(x["name"].casefold() == name.casefold() and x.get("semester_id") == sem for x in s["subjects"]):
                err("Fach existiert in diesem Semester bereits.")
            s["subjects"].append({"id": uid(), "name": name, "color": check_color(body.get("color", COLORS[0])),
                                  "weekly_goal_minutes": optional_goal(body.get("weekly_goal_minutes"), "Fachziel"),
                                  "semester_id": sem, "archived": False})
        elif len(parts) == 3 and parts[1] == "subjects" and method == "PATCH":
            sub = subject(s, parts[2])
            next_name = txt(body.get("name", sub["name"]), "Fach", 60, True)
            next_sem = semester_id(s, body.get("semester_id", sub.get("semester_id")))
            if any(x["id"] != sub["id"] and x["name"].casefold() == next_name.casefold() and x.get("semester_id") == next_sem for x in s["subjects"]):
                err("Fach existiert in diesem Semester bereits.")
            sub["name"] = next_name
            sub["semester_id"] = next_sem
            if "color" in body:
                sub["color"] = check_color(body["color"])
            if "weekly_goal_minutes" in body:
                sub["weekly_goal_minutes"] = optional_goal(body["weekly_goal_minutes"], "Fachziel")
            if "archived" in body:
                if not isinstance(body["archived"], bool):
                    err("Archivierungswert ungültig.")
                sub["archived"] = body["archived"]
        elif path == "/api/tags" and method == "POST":
            name = txt(body.get("name", ""), "Tag", 50, True)
            if any(t["name"].casefold() == name.casefold() for t in s["tags"]):
                err("Tag existiert bereits.")
            s["tags"].append({"id": uid(), "name": name, "color": check_color(body.get("color", COLORS[0]))})
        elif len(parts) == 3 and parts[1] == "tags" and method == "DELETE":
            tid = parts[2]
            if tid not in {t["id"] for t in s["tags"]}:
                err("Tag nicht gefunden.", 404)
            s["tags"] = [t for t in s["tags"] if t["id"] != tid]
            for taskrow in s["tasks"]:
                taskrow["tags"] = [x for x in taskrow["tags"] if x != tid]
            for sr in s["sessions"]:
                sr["tags"] = [x for x in sr["tags"] if x != tid]
                if sr.get("category_tag_id") == tid:
                    sr["category_tag_id"] = None
            active_timer = s.get("active_timer")
            if active_timer:
                active_timer["tags"] = [x for x in active_timer.get("tags", []) if x != tid]
                if active_timer.get("category_tag_id") == tid:
                    active_timer["category_tag_id"] = None
        elif path == "/api/settings" and method == "PATCH":
            if "weekly_goal_minutes" in body:
                s["settings"]["weekly_goal_minutes"] = optional_goal(body["weekly_goal_minutes"], "Wochenziel")
            if "focus_mode_enabled" in body:
                if not isinstance(body["focus_mode_enabled"], bool):
                    err("Fokusmodus muss ein Wahrheitswert sein.")
                s["settings"]["focus_mode_enabled"] = body["focus_mode_enabled"]
        elif path == "/api/productivity/daily-plan" and method == "PATCH":
            day = due(body.get("date"))
            if not day:
                err("Tagesplan benötigt ein Datum.")
            plans = s["productivity"]["daily_plans"]
            previous = plans.get(day, {})
            ids = body.get("priority_ids", previous.get("priority_ids", []))
            cap = body.get("capacity_minutes", previous.get("capacity_minutes"))
            validated = validate_productivity({"daily_plans": {day: {"priority_ids": ids, "capacity_minutes": cap}}}, s)
            plans[day] = validated["daily_plans"][day]
            for old in sorted(plans)[:-365]:
                plans.pop(old, None)
        elif path == "/api/productivity/weekly-review" and method == "PATCH":
            week = due(body.get("week_start"))
            if not week:
                err("Wochenreview benötigt einen Wochenbeginn.")
            previous = s["productivity"]["weekly_reviews"].get(week, {})
            reviewed = {k: body.get(k, previous.get(k, "")) for k in ("worked", "obstacle", "adjustment", "if_then")}
            validated = validate_productivity({"weekly_reviews": {week: reviewed}}, s)
            reviews = s["productivity"]["weekly_reviews"]
            reviews[week] = validated["weekly_reviews"][week]
            for old in sorted(reviews)[:-104]:
                reviews.pop(old, None)
        elif path == "/api/productivity/weekly-plan" and method == "PATCH":
            week = due(body.get("week_start"))
            plans = s["productivity"]["weekly_plans"]
            # A partial PATCH must not silently erase time budgets, days, or goals.
            previous = plans.get(week, {})
            plan = weekly_plan_fields(s, week, {**previous, **body})
            plans[week] = plan
            for old in sorted(plans)[:-156]:
                plans.pop(old, None)
        elif path == "/api/productivity/lectures" and method == "POST":
            if len(s["productivity"]["lectures"]) >= 100:
                err("Maximal 100 wiederkehrende Vorlesungen.")
            fields = lecture_fields(s, body)
            ident = uid()
            s["productivity"]["lectures"].append({"id": ident, **fields})
            message["lecture_id"] = ident
        elif len(parts) == 4 and parts[1:3] == ["productivity", "lectures"] and method == "PATCH":
            lecture = next((x for x in s["productivity"]["lectures"] if x["id"] == parts[3]), None)
            if lecture is None:
                err("Vorlesung nicht gefunden.", 404)
            lecture.update(lecture_fields(s, body, lecture))
        elif len(parts) == 4 and parts[1:3] == ["productivity", "lectures"] and method == "DELETE":
            before = len(s["productivity"]["lectures"])
            s["productivity"]["lectures"] = [x for x in s["productivity"]["lectures"] if x["id"] != parts[3]]
            if len(s["productivity"]["lectures"]) == before:
                err("Vorlesung nicht gefunden.", 404)
        elif len(parts) == 5 and parts[1:3] == ["productivity", "lectures"] and parts[4] == "attendance" and method == "PATCH":
            lecture = next((x for x in s["productivity"]["lectures"] if x["id"] == parts[3]), None)
            if lecture is None:
                err("Vorlesung nicht gefunden.", 404)
            day = due(body.get("date"))
            if not day or date.fromisoformat(day).weekday() != lecture["weekday"] or day < lecture["first_date"] or (lecture["last_date"] and day > lecture["last_date"]):
                err("Keine geplante Vorlesung an diesem Tag.")
            # Mark attendance only after the lecture ended in its declared timezone.
            end = datetime.combine(date.fromisoformat(day),
                                   datetime.strptime(lecture["end_time"], "%H:%M").time(),
                                   ZoneInfo(lecture["timezone"]))
            if end.astimezone(timezone.utc) > now():
                err("Anwesenheit kann erst nach der Vorlesung bestätigt werden.")
            status = body.get("status")
            if status not in ("attended", "missed", "excused"):
                err("Ungültiger Anwesenheitsstatus.")
            attendance = lecture["attendance"]
            attendance[day] = status
            if len(attendance) > 350:
                for old in sorted(attendance)[:-350]:
                    attendance.pop(old, None)
        elif path == "/api/tasks" and method == "POST":
            taskrow = {"id": uid(), **task_fields(s, body), "external_id": None, "created_at": iso(), "updated_at": iso(), "completed_at": None, "exercise_review": None}
            if taskrow["status"] == "done":
                taskrow["completed_at"] = iso()
            s["tasks"].append(taskrow)
            reconcile_parent(s, taskrow.get("parent_id"))
            message["task_id"] = taskrow["id"]
        elif len(parts) == 3 and parts[1] == "tasks" and method == "PATCH":
            row = task(s, parts[2])
            fields = task_fields(s, body, row)
            if fields["subject_id"] != row["subject_id"] and (
                (s["active_timer"] and row["id"] in (s["active_timer"].get("task_id"), s["active_timer"].get("exam_task_id"))) or
                any(row["id"] in (entry.get("task_id"), entry.get("exam_task_id")) for entry in s["sessions"])
            ):
                err("Fach einer Aufgabe mit erfasster Lernzeit kann nicht geändert werden.")
            # Changing a task's subject must not leave its descendants behind.
            if fields["subject_id"] != row["subject_id"] and any(x.get("parent_id") == row["id"] for x in s["tasks"]):
                err("Fach einer Hauptaufgabe mit Unteraufgaben kann nicht geändert werden.")
            prior_parent = row.get("parent_id")
            desired_status = fields.pop("status")
            fields.pop("completed_at", None)
            row.update(fields)
            row["updated_at"] = iso()
            update_task_status(s, row, desired_status)
            if prior_parent != row.get("parent_id"):
                reconcile_parent(s, prior_parent)
                reconcile_parent(s, row.get("parent_id"))
        elif len(parts) == 4 and parts[1] == "tasks" and parts[3] == "review" and method == "PATCH":
            row = task(s, parts[2])
            if not isinstance(body, dict):
                err("Ungültige Bewertung.")
            # Keep student and AI ratings independently, while accepting old clients.
            if "self" in body or "gpt" in body:
                if set(body) - {"self", "gpt"}:
                    err("Unbekanntes Bewertungsfeld.")
                student = validate_exercise_review(body["self"]) if "self" in body else row.get("exercise_review")
                ai = validate_exercise_review(body["gpt"]) if "gpt" in body else row.get("exercise_review_gpt")
                row["exercise_review"] = student
                row["exercise_review_gpt"] = ai
            else:
                row["exercise_review"] = validate_exercise_review(body)
            row["updated_at"] = iso()
        elif len(parts) == 3 and parts[1] == "tasks" and method == "DELETE":
            row = task(s, parts[2])
            if s["active_timer"] and row["id"] in (s["active_timer"].get("task_id"), s["active_timer"].get("exam_task_id")):
                err("Aufgabe hat einen aktiven Timer.")
            # Historical sessions remain retained and detached for analytics.
            for sr in s["sessions"]:
                if sr.get("task_id") == row["id"]:
                    sr["task_id"] = None
                if sr.get("exam_task_id") == row["id"]:
                    sr["exam_task_id"] = None
            old_parent = row.get("parent_id")
            for child in s["tasks"]:
                if child.get("parent_id") == row["id"]:
                    # Deleting a parent never deletes valuable children or their sessions.
                    child["parent_id"] = None
            s["tasks"] = [t for t in s["tasks"] if t["id"] != row["id"]]
            for exam in s["exams"]:
                exam.get("resume_notes", {}).pop(row["id"], None)
                exam["items"] = [i for i in exam["items"] if i["task_id"] != row["id"]]
                if "wall" in exam:
                    exam["wall"]["groups"].pop(row["id"], None)
                    for ids in exam["wall"]["days"].values():
                        ids[:] = [key for key in ids if key != row["id"]]
            clean_wall_order(s)
            for plan in s["productivity"]["daily_plans"].values():
                plan["priority_ids"] = [i for i in plan["priority_ids"] if i != row["id"]]
            for weekplan in s["productivity"]["weekly_plans"].values():
                weekplan["outcome_ids"] = [i for i in weekplan["outcome_ids"] if i != row["id"]]
                for day, task_ids in weekplan["days"].items():
                    weekplan["days"][day] = [i for i in task_ids if i != row["id"]]
            reconcile_parent(s, old_parent)
        elif path == "/api/timer/start" and method == "POST":
            if s["active_timer"]:
                err("Ein Timer läuft bereits.")
            tid = body.get("task_id") or None
            t = task(s, tid) if tid else None
            exam_time = body.get("exam_time") is True
            if exam_time and tid:
                err("Für Prüfungsaufgaben die Prüfungszuordnung verwenden.")
            if t and t.get("exam_id"):
                err("Prüfungsaufgabe benötigt den Prüfungsmodus.")
            if t and t["status"] == "done":
                err("Abgeschlossene Aufgabe zuerst wieder öffnen.")
            sid = t["subject_id"] if t else txt(body.get("subject_id", ""), "Fach-ID", 80, True)
            if subject(s, sid)["archived"]:
                err("Archiviertes Fach.")
            reference = exam_session_reference(s, body, sid, exam_time)
            exam_task = task(s, reference["exam_task_id"]) if reference.get("exam_task_id") else None
            tracked_task = t or exam_task
            if t and t["status"] == "todo":
                # A parent starts work without marking every child as in progress.
                t["status"], t["updated_at"] = "doing", iso()
                reconcile_parent(s, t.get("parent_id"))
            chosen = body.get("category_tag_id", tracked_task["tags"][0] if tracked_task and tracked_task["tags"] else None)
            if chosen in (None, ""):
                chosen = None
            elif chosen not in {tag["id"] for tag in s["tags"]}:
                err("Kategorie nicht gefunden.")
            tracking_tags = list(tracked_task["tags"]) if tracked_task else valid_tags(s, body.get("tags", []))
            if chosen and chosen not in tracking_tags:
                tracking_tags.insert(0, chosen)
            s["active_timer"] = {"exam_time": exam_time, **reference, "subject_id": sid, "task_id": tid, "title": tracked_task["title"] if tracked_task else txt(body.get("title", ""), "Beschreibung", 180),
                                 "tags": tracking_tags, "category_tag_id": chosen, "notes": "",
                                 "first_started_at": iso(), "mode_since": iso(), "mode": "focus",
                                 "focus_seconds": 0, "break_seconds": 0, "breaks": [],
                                 "focus_intervals": []}
        elif path in ("/api/timer/pause", "/api/timer/resume", "/api/timer/break-start", "/api/timer/break-end") and method == "POST":
            t = s.get("active_timer")
            if not t:
                err("Kein aktiver Timer.")
            required, target = {
                "/api/timer/pause": ("focus", "paused"), "/api/timer/resume": ("paused", "focus"),
                "/api/timer/break-start": ("focus", "break"), "/api/timer/break-end": ("break", "focus")
            }[path]
            if t["mode"] != required:
                err("Timer ist nicht im richtigen Modus.")
            timer_switch(t, target)
        elif path == "/api/timer/stop" and method == "POST":
            t = s.get("active_timer")
            if not t:
                err("Kein aktiver Timer.")
            if t["mode"] in ("focus", "break"):
                timer_switch(t, "paused")
            if t["focus_seconds"] < 1:
                err("Mindestens eine Sekunde Fokuszeit nötig.")
            finish_task = body.get("complete_task", False)
            if not isinstance(finish_task, bool):
                err("Aufgabenabschluss muss ein Wahrheitswert sein.")
            if finish_task and t.get("exam_time") and t.get("exam_task_id"):
                message.update(finish_exam_timer(s, t))
            elif finish_task and not t.get("task_id"):
                err("Zum Abschließen muss der Timer mit einer Aufgabe verknüpft sein.")
            begun = timestamp(t["first_started_at"])
            s["sessions"].append({"id": uid(), "subject_id": t["subject_id"], "task_id": t["task_id"],
                                  "title": t["title"], "notes": t.get("notes", ""), "tags": t["tags"],
                                  "category_tag_id": t.get("category_tag_id"),
                                  "started_at": begun.isoformat(timespec="seconds"), "ended_at": iso(),
                                  "duration_seconds": t["focus_seconds"], "break_seconds": t["break_seconds"], "breaks": t["breaks"],
                                  "focus_intervals": t.get("focus_intervals", []),
                                  "exam_time": t.get("exam_time", False),
                                  **({k: t.get(k) for k in ("exam_id", "exam_task_id")} if t.get("exam_time") else {}),
                                  "source": "timer", "created_at": iso()})
            if finish_task and not t.get("exam_time"):
                row = task(s, t["task_id"])
                update_task_status(s, row, "done")
                message["completed_task_id"] = row["id"]
            s["active_timer"] = None
        elif path == "/api/timer/discard" and method == "POST":
            if not s["active_timer"]:
                err("Kein Timer aktiv.")
            s["active_timer"] = None
        elif path == "/api/sessions" and method == "POST":
            s["sessions"].append({"id": uid(), **session_fields(s, body), "source": "manual", "created_at": iso()})
        elif len(parts) == 3 and parts[1] == "sessions" and method == "PATCH":
            row = session(s, parts[2])
            row.update(session_fields(s, body, row))
        elif len(parts) == 3 and parts[1] == "sessions" and method == "DELETE":
            if body.get("expected_user_id", user_id) != user_id:
                err("Profil gewechselt. Bitte neu laden.", 409)
            session(s, parts[2])
            s["sessions"] = [x for x in s["sessions"] if x["id"] != parts[2]]
        elif path == "/api/import/tasks" and method == "POST":
            message = add_agent_tasks(s, body)
        elif path == "/api/import/backup" and method == "POST":
            if body.get("app") != "StudyTracker" or body.get("version") != 2 or body.get("filtered"):
                err("Ungültiges vollständiges StudyTracker-v2-Backup.")
            restored = validate_backup(body.get("data"))
            # Active timer is deliberately not restored.
            s = restored
        else:
            err("Unbekannter API-Endpunkt.", 404)
        if not message.get("already_imported"):
            save_profile(user_id, s)
        return {"ok": True, "state": s, **message}


def validate_backup(v):
    if not isinstance(v, dict) or v.get("version") != 2:
        err("Backup-Version ungültig.")
    if any(not isinstance(v.get(k), list) for k in ("subjects", "tags", "tasks", "sessions")):
        err("Backup unvollständig.")
    if len(v["subjects"]) > 500 or len(v["tags"]) > 500 or len(v["tasks"]) > 50000 or len(v["sessions"]) > 150000:
        err("Backup zu groß.")
    s = {"version": 2, "subjects": [], "semesters": [], "tags": [], "tasks": [], "sessions": [], "active_timer": None,
         "settings": {"weekly_goal_minutes": None, "focus_mode_enabled": True}, "productivity": empty_productivity(), "imports": []}
    raw_semesters = v.get("semesters", [])
    if not isinstance(raw_semesters, list) or len(raw_semesters) > 100:
        err("Ungültige Semester im Backup.")
    for semester in raw_semesters:
        sid = txt(semester.get("id"), "Semester-ID", 80, True)
        name = txt(semester.get("name"), "Semestername", 80, True)
        if any(x["id"] == sid or x["name"].casefold() == name.casefold() for x in s["semesters"]):
            err("Doppelte Semester im Backup.")
        s["semesters"].append({"id": sid, "name": name})
    for su in v["subjects"]:
        sid = txt(su.get("id"), "Fach-ID", 80, True)
        if any(x["id"] == sid for x in s["subjects"]):
            err("Doppelte Fach-ID.")
        s["subjects"].append({"id": sid, "name": txt(su.get("name"), "Fach", 60, True),
                              "color": check_color(su.get("color")), "weekly_goal_minutes": optional_goal(su.get("weekly_goal_minutes"), "Ziel"),
                              "semester_id": semester_id(s, su.get("semester_id")),
                              "archived": bool(su.get("archived", False))})
    for ta in v["tags"]:
        tid = txt(ta.get("id"), "Tag-ID", 80, True)
        if any(x["id"] == tid for x in s["tags"]):
            err("Doppelte Tag-ID.")
        s["tags"].append({"id": tid, "name": txt(ta.get("name"), "Tag", 50, True), "color": check_color(ta.get("color"))})
    for tr in v["tasks"]:
        tid = txt(tr.get("id"), "Task-ID", 80, True)
        if any(x["id"] == tid for x in s["tasks"]):
            err("Doppelte Task-ID.")
        # Validate parent links in a second pass: the parent may occur later in JSON.
        fields = task_fields(s, {**tr, "parent_id": None})
        scope = {"exam_id": txt(tr["exam_id"], "Prüfung", 80, True)} if tr.get("exam_id") else {}
        s["tasks"].append({"id": tid, **scope, **source_week(tr), **dependency_fields(tr), **({"project_day": project_day(tr["project_day"])} if "project_day" in tr else {}), **fields, "external_id": txt(tr.get("external_id") or "", "Extern-ID", 160) or None,
                           "created_at": timestamp(tr.get("created_at", iso())).isoformat(timespec="seconds"),
                           "updated_at": timestamp(tr.get("updated_at", iso())).isoformat(timespec="seconds"),
                           "completed_at": timestamp(tr["completed_at"]).isoformat(timespec="seconds") if tr.get("completed_at") else None,
                           "exercise_review": validate_exercise_review(tr.get("exercise_review")),
                           "exercise_review_gpt": validate_exercise_review(tr.get("exercise_review_gpt"))})
    for raw in v["tasks"]:
        row = task(s, raw["id"])
        row["parent_id"] = validate_parent(s, raw.get("parent_id"), row["id"], row["subject_id"])
    for parent in [x for x in s["tasks"] if not x.get("parent_id") and any(c.get("parent_id") == x["id"] for c in s["tasks"])]:
        siblings = [c for c in s["tasks"] if c.get("parent_id") == parent["id"]]
        if (parent["status"] == "done") != all(c["status"] == "done" for c in siblings):
            err("Hauptaufgabe und Unteraufgaben haben widersprüchliche Stati.")
    s["exams"] = restore_exams(s, v.get("exams", []))
    for sr in v["sessions"]:
        sid = txt(sr.get("id"), "Session-ID", 80, True)
        if any(x["id"] == sid for x in s["sessions"]):
            err("Doppelte Session-ID.")
        # Validate break entries and task link.
        raw_breaks = sr.get("breaks", [])
        if not isinstance(raw_breaks, list) or len(raw_breaks) > 200:
            err("Ungültige Pausenhistorie.")
        cleaned_breaks = []
        for b in raw_breaks:
            cleaned_breaks.append({"started_at": timestamp(b.get("started_at")).isoformat(timespec="seconds"),
                                   "ended_at": timestamp(b.get("ended_at")).isoformat(timespec="seconds"),
                                   "duration_seconds": number(b.get("duration_seconds"), "Pause", 0, 86400)})
        fields = session_fields(s, sr, historical=True)
        fields["break_seconds"] = number(sr.get("break_seconds", 0), "Pausenzeit", 0, 86400)
        if sr.get("ended_at"):
            original_end = timestamp(sr["ended_at"])
            if original_end < timestamp(fields["started_at"]) + timedelta(seconds=fields["duration_seconds"]):
                err("Session-Ende liegt vor Ablauf der Fokuszeit.")
            fields["ended_at"] = original_end.isoformat(timespec="seconds")
        fields["breaks"] = cleaned_breaks
        raw_focus = sr.get("focus_intervals", [])
        if not isinstance(raw_focus, list) or len(raw_focus) > 2000:
            err("Ungültige Fokusintervalle.")
        cleaned_focus = []
        total_focus_ms = 0
        for interval in raw_focus:
            if not isinstance(interval, dict):
                err("Ungültiges Fokusintervall.")
            a, b = timestamp(interval.get("started_at")), timestamp(interval.get("ended_at"))
            if b <= a or a < timestamp(fields["started_at"]) or b > timestamp(fields["ended_at"]) + timedelta(seconds=2):
                err("Fokusintervall liegt außerhalb der Lerneinheit.")
            total_focus_ms += (b - a).total_seconds() * 1000
            cleaned_focus.append({"started_at": a.isoformat(timespec="seconds"),
                                  "ended_at": b.isoformat(timespec="seconds")})
        if cleaned_focus and abs(total_focus_ms/1000 - fields["duration_seconds"]) > len(cleaned_focus) + 2:
            err("Fokusintervalle und erfasste Lernzeit stimmen nicht überein.")
        fields["focus_intervals"] = cleaned_focus
        s["sessions"].append({"id": sid, **fields, "source": "timer" if sr.get("source") == "timer" else "manual",
                              "created_at": timestamp(sr.get("created_at", iso())).isoformat(timespec="seconds")})
    settings = v.get("settings", {})
    if isinstance(settings, dict):
        s["settings"]["weekly_goal_minutes"] = optional_goal(settings.get("weekly_goal_minutes"), "Wochenziel")
        if not isinstance(settings.get("focus_mode_enabled", True), bool):
            err("Fokusmodus muss ein Wahrheitswert sein.")
        s["settings"]["focus_mode_enabled"] = settings.get("focus_mode_enabled", True)
        s["settings"]["v4_default_categories_initialized"] = bool(settings.get("v4_default_categories_initialized", False))
    imported = v.get("imports", [])
    if isinstance(imported, list):
        for line in imported[:5000]:
            if isinstance(line, dict):
                scope = {"exam_id": txt(line["exam_id"], "Prüfung", 80, True)} if line.get("exam_id") else {}
                s["imports"].append({**scope, "batch_id": txt(line.get("batch_id", ""), "Batch-ID", 100, True),
                                     "at": timestamp(line.get("at", iso())).isoformat(timespec="seconds"),
                                     "added": number(line.get("added", 0), "Importanzahl", 0, 10000),
                                     "skipped": number(line.get("skipped", 0), "Duplikate", 0, 10000)})
    scopes = {e["id"]: e["subject_id"] for e in s["exams"]}
    for row in s["tasks"]:
        if row.get("exam_id") and scopes.get(row["exam_id"]) != row["subject_id"]:
            err("Ungültige Prüfungsaufgabe.")
        if row.get("parent_id") and task(s, row["parent_id"]).get("exam_id") != row.get("exam_id"):
            err("Ungültige Prüfungsgruppe.")
    if "exam_phases" in v:
        if not isinstance(v["exam_phases"], list):
            err("Ungültige Phasen.")
        phases = [validate_phase(s, p) for p in v["exam_phases"]]
        if len({p["id"] for p in phases}) != len(phases):
            err("Doppelte Phase.")
        s["exam_phases"] = phases
    if "wall_order" in v:
        s["wall_order"] = restore_wall_order(s, v["wall_order"])
    s["productivity"] = validate_productivity(v.get("productivity"), s)
    return s


def export_csv(state, kind):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream, delimiter=";")
    subjects = {x["id"]: x["name"] for x in state["subjects"]}
    semesters = {x["id"]: x["name"] for x in state.get("semesters", [])}
    semester_by_subject = {x["id"]: semesters.get(x.get("semester_id"), "") for x in state["subjects"]}
    tag_names = {x["id"]: x["name"] for x in state["tags"]}
    def protect(v):
        a = str(v if v is not None else "")
        return "'" + a if a.lstrip().startswith(("=", "+", "-", "@", "\t", "\r", "\n")) else a
    if kind == "sessions":
        writer.writerow(["ID", "Fach", "Semester", "Aufgabe ID", "Titel", "Tags", "Start UTC", "Ende UTC", "Lernminuten", "Pausenminuten", "Pausenintervalle (UTC ISO)", "Quelle", "Notizen", "Kategorie", "Prüfungsmodus", "Prüfung ID", "Prüfungsaufgabe ID"])
        for sr in state["sessions"]:
            writer.writerow([sr["id"], protect(subjects.get(sr["subject_id"])), protect(semester_by_subject.get(sr["subject_id"])), sr.get("task_id") or "", protect(sr["title"]),
                             protect(", ".join(tag_names.get(t, t) for t in sr["tags"])), sr["started_at"], sr["ended_at"],
                             f'{sr["duration_seconds"]/60:.2f}'.replace(".", ","),
                             f'{sr.get("break_seconds", 0)/60:.2f}'.replace(".", ","),
                             protect(" | ".join(b["started_at"]+" bis "+b["ended_at"] for b in sr.get("breaks", []))), sr["source"], protect(sr["notes"]), protect(tag_names.get(sr["category_tag_id"] if "category_tag_id" in sr else (sr.get("tags") or [None])[0], "Ohne Kategorie")),
                             "1" if sr.get("exam_time") else "0", protect(sr.get("exam_id")), protect(sr.get("exam_task_id"))])
    elif kind == "tasks":
        writer.writerow(["ID", "Fach", "Semester", "Titel", "Hauptaufgabe ID", "Status", "Priorität", "Fällig", "Geplant für", "Geschätzt min", "Ist min", "Abweichung min", "Abweichung %", "Tags", "Extern-ID", "Ist gesamt inkl Unteraufgaben min", "Schätzung für Auswertung min", "Abweichung für Auswertung min", "Schwierigkeit (1-5)", "Lösungserfolg", "Hauptproblem", "Gesamthilfe (0-5)", "ChatGPT-Hilfe (0-5)", "Eigene Probleme", "Eigene Stärke", "Eigene Schwäche", "Eigene Kompetenzlücke", "Eigene nächste Aktion", "Eigene GPT-Hilfearten", "GPT Schwierigkeit (1-5)", "GPT Lösungserfolg", "GPT Hauptproblem", "GPT Gesamthilfe (0-5)", "GPT ChatGPT-Hilfe (0-5)", "GPT Probleme", "GPT Stärke", "GPT Schwäche", "GPT Kompetenzlücke", "GPT nächste Aktion", "GPT Hilfearten", "Nächster Schritt", "Wiederaufnahme-Notiz"])
        used = {}
        for sr in state["sessions"]:
            if sr.get("task_id"):
                used[sr["task_id"]] = used.get(sr["task_id"], 0) + sr["duration_seconds"]
        for t in state["tasks"]:
            act = used.get(t["id"], 0) / 60
            planned = t["planned_minutes"]
            children = [c for c in state["tasks"] if c.get("parent_id") == t["id"]]
            full_actual = act + sum(used.get(c["id"], 0) for c in children) / 60
            full_planned = planned if planned is not None else (
                sum(c["planned_minutes"] for c in children) if children and all(c["planned_minutes"] is not None for c in children) else None)
            writer.writerow([t["id"], protect(subjects.get(t["subject_id"])), protect(semester_by_subject.get(t["subject_id"])), protect(t["title"]), t.get("parent_id") or "", t["status"], t["priority"], t["due_date"] or "", t.get("planned_for") or "",
                             "" if planned is None else planned, f"{act:.2f}".replace(".", ","),
                             "" if planned is None else f"{act-planned:.2f}".replace(".", ","),
                             "" if not planned else f"{(act-planned)/planned*100:.1f}".replace(".", ","), protect(", ".join(tag_names.get(x,x) for x in t["tags"])), protect(t.get("external_id", "")),
                             f"{full_actual:.2f}".replace(".", ","),
                             "" if full_planned is None else full_planned,
                             "" if full_planned is None else f"{full_actual-full_planned:.2f}".replace(".", ","),
                             *[(protect(" | ".join((t.get("exercise_review") or {}).get(k))) if isinstance((t.get("exercise_review") or {}).get(k), list) else protect((t.get("exercise_review") or {}).get(k)) if isinstance((t.get("exercise_review") or {}).get(k), str) else (t.get("exercise_review") or {}).get(k)) if (t.get("exercise_review") or {}).get(k) is not None else "" for k in REVIEW_KEYS],
                             *[(protect(" | ".join((t.get("exercise_review_gpt") or {}).get(k))) if isinstance((t.get("exercise_review_gpt") or {}).get(k), list) else protect((t.get("exercise_review_gpt") or {}).get(k)) if isinstance((t.get("exercise_review_gpt") or {}).get(k), str) else (t.get("exercise_review_gpt") or {}).get(k)) if (t.get("exercise_review_gpt") or {}).get(k) is not None else "" for k in REVIEW_KEYS], protect(t.get("next_action", "")), protect(t.get("resume_note", ""))])
    else:
        err("Nur sessions und tasks als CSV verfügbar.")
    return ("\ufeff" + stream.getvalue()).encode("utf-8")


def ingest_inbox_once(activity=None) -> list[dict]:
    """Safe file polling for Polybox synced inbox; process files per username.

    Bad inputs are quarantined; duplicates produce 0 inserts; never execute commands.
    """
    results = []
    if activity is not None:
        activity["pending"] = False
    with LOCK:
        for u in accounts()["users"]:
            inbox = DATA_DIR / "inbox" / u["username"]
            if not inbox.is_dir():
                inbox.mkdir(parents=True, exist_ok=True)
            for path in sorted(inbox.glob("*.json"))[:50]:
                try:
                    snapshot = path.stat()
                    if not stat.S_ISREG(snapshot.st_mode):
                        continue
                except FileNotFoundError:
                    continue
                # Keep the existing 3s quiet period, plus verify the snapshot
                # after reading. A changing sync file must not be quarantined.
                if time.time() - snapshot.st_mtime < 3:
                    if activity is not None:
                        activity["pending"] = True
                    continue
                good, error = False, None
                try:
                    if snapshot.st_size > 1024 * 1024:
                        err("Importdatei über 1 MB.")
                    raw = path.read_text("utf-8")
                    if file_signature(path.stat()) != file_signature(snapshot):
                        if activity is not None:
                            activity["pending"] = True
                        continue
                    payload = json.loads(raw)
                    s = load_profile(u["id"])
                    outcome = add_agent_tasks(s, payload)
                    if not outcome.get("already_imported"):
                        save_profile(u["id"], s)
                    results.append({"file": path.name, "user": u["username"], **outcome})
                    good = True
                except (OSError, ValueError, TypeError, KeyError, ClientError) as ex:
                    try:
                        changed = file_signature(path.stat()) != file_signature(snapshot)
                    except OSError:
                        changed = True
                    if changed:
                        if activity is not None:
                            activity["pending"] = True
                        continue
                    error = str(ex)
                    results.append({"file": path.name, "user": u["username"], "error": error})
                destination = inbox / ("processed" if good else "rejected")
                try:
                    destination.mkdir(exist_ok=True)
                    target = destination / (path.stem + "-" + uid()[:8] + path.suffix)
                    path.replace(target)
                    if error:
                        target.with_suffix(".error.txt").write_text(error, "utf-8")
                except OSError as ex:
                    print("Import-Datei konnte nicht verschoben werden:", ex)
    return results


class Handler(BaseHTTPRequestHandler):
    server_version = "StudyTracker/4.3"

    def json_response(self, status, data, headers=None):
        self.raw_response(status, json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8", headers)

    def raw_response(self, status, data, mime, headers=None):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        if headers:
            for k, v in headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def get_user(self, mandatory=False):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
            token = cookie.get("studytracker_session")
            user_id = SESSIONS.get(token.value) if token else None
            user = account_by_id(user_id) if user_id else None
        except Exception:
            user = None
        if mandatory and not user:
            err("Bitte anmelden.", 401)
        return user

    def do_GET(self):
        route = urlparse(self.path)
        try:
            if route.path == "/api/auth/status":
                a = accounts()
                u = self.get_user()
                return self.json_response(200, {"setup_required": not bool(a["users"]), "user": public_user(u) if u else None})
            if route.path == "/api/state":
                u = self.get_user(True)
                state, revision = profile_snapshot(u["id"])
                return self.json_response(200, {"state": wall_view(state), "user": public_user(u), "server_time": iso(), "revision": revision})
            if route.path == "/api/profile/revision":
                u = self.get_user(True)
                return self.json_response(200, {"revision": profile_revision(u["id"])})
            if route.path == "/api/users":
                u = self.get_user(True)
                if u["role"] != "admin":
                    err("Nur Admins können Konten verwalten.", 403)
                return self.json_response(200, {"users": [public_user(x) for x in accounts()["users"]]})
            if route.path == "/api/export":
                u = self.get_user(True)
                s = load_profile(u["id"])
                params = parse_qs(route.query)
                fmt = params.get("format", ["json"])[0]
                if fmt == "json":
                    body = json.dumps({"app": "StudyTracker", "version": 2, "exported_at": iso(), "data": {**s, "active_timer": None}}, ensure_ascii=False, indent=2).encode("utf-8")
                    name, mime = "StudyTracker-Backup.json", "application/json; charset=utf-8"
                elif fmt == "csv":
                    kind = params.get("kind", ["sessions"])[0]
                    body = export_csv(s, kind)
                    name, mime = f"StudyTracker-{kind}.csv", "text/csv; charset=utf-8"
                else:
                    err("Unbekanntes Exportformat.")
                return self.raw_response(200, body, mime, {"Content-Disposition": f'attachment; filename="{name}"'})
            if route.path in ("/", "/index.html"):
                path, mime = STATIC / "index.html", "text/html; charset=utf-8"
                auto = os.environ.get("STUDYTRACKER_AUTO_LOGIN", "").strip().lower()
                if auto and not self.get_user():
                    user = next((x for x in accounts()["users"] if x["username"] == auto and x.get("passwordless")), None)
                    if user:
                        _, token = sign_in(user["username"], None)
                        return self.raw_response(200, path.read_bytes(), mime, {
                            "Set-Cookie": f"studytracker_session={token}; HttpOnly; SameSite=Strict; Path=/"
                        })
            elif route.path in ("/app.js", "/performance.js", "/app.css", "/folio.css", "/kalam.woff2", "/wall.css", "/wall.js", "/workspace.js", "/workspace.css", "/features.css", "/i18n.js", "/time_analysis.js", "/exercise_review_import.js", "/import_wizard.js", "/rich_feedback.js", "/feedback_insights.js", "/productivity.js", "/productivity.css", "/phase.js", "/phase.css", "/exams.js", "/exam_history.js", "/exams.css", "/weekly_planner.js", "/weekly_planner.css", "/favicon.svg"):
                path = STATIC / route.path.lstrip("/")
                mime = {".woff2": "font/woff2", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml"}[path.suffix]
            else:
                err("Nicht gefunden.", 404)
            return self.raw_response(200, path.read_bytes(), mime)
        except ClientError as e:
            self.json_response(e.status, {"error": e.message})
        except (ValueError, OSError, KeyError) as e:
            self.json_response(500, {"error": "Speicherfehler: " + str(e)})

    def do_POST(self): self.change("POST")
    def do_PATCH(self): self.change("PATCH")
    def do_DELETE(self): self.change("DELETE")

    def change(self, method):
        try:
            host = self.headers.get("Host", "")
            if host not in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"):
                err("Nur lokaler Zugriff erlaubt.", 403)
            origin = self.headers.get("Origin")
            if origin and origin not in (f"http://localhost:{self.server.server_port}", f"http://127.0.0.1:{self.server.server_port}"):
                err("Fremde Webanfrage blockiert.", 403)
            if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
                err("JSON-Anfrage erforderlich.", 415)
            size = number(self.headers.get("Content-Length", "0"), "Body-Größe", 0, MAX_REQUEST)
            body = json.loads(self.rfile.read(size).decode("utf-8")) if size else {}
            if not isinstance(body, dict):
                err("JSON-Objekt erwartet.")
            path = urlparse(self.path).path
            if path == "/api/auth/setup" and method == "POST":
                user = create_user(body, first=True)
                _, token = sign_in(user["username"], body["password"])
                return self.json_response(200, {"user": user}, {"Set-Cookie": f"studytracker_session={token}; HttpOnly; SameSite=Strict; Path=/"})
            if path == "/api/auth/login" and method == "POST":
                user, token = sign_in(body.get("username"), body.get("password"))
                return self.json_response(200, {"user": user}, {"Set-Cookie": f"studytracker_session={token}; HttpOnly; SameSite=Strict; Path=/"})
            if path == "/api/auth/password" and method == "PATCH":
                user = self.get_user(True)
                cookie = SimpleCookie()
                cookie.load(self.headers.get("Cookie", ""))
                token = cookie.get("studytracker_session")
                result = configure_account_password(user["id"], body, token.value if token else None)
                return self.json_response(200, {"user": result})
            if path == "/api/auth/logout" and method == "POST":
                cookie = SimpleCookie()
                cookie.load(self.headers.get("Cookie", ""))
                if cookie.get("studytracker_session"):
                    with LOCK:
                        SESSIONS.pop(cookie["studytracker_session"].value, None)
                return self.json_response(200, {"ok": True}, {"Set-Cookie": "studytracker_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"})
            user = self.get_user(True)
            if path == "/api/users" and method == "POST":
                if user["role"] != "admin":
                    err("Nur Admins dürfen Benutzer erstellen.", 403)
                u = create_user(body, first=False)
                return self.json_response(200, {"user": u})
            with LOCK:
                result = mutate(user["id"], method, path, body)
                if isinstance(result, dict) and "state" in result:
                    result["revision"] = profile_revision(user["id"])
                    result["state"] = wall_view(result["state"])
            return self.json_response(200, result)
        except ClientError as e:
            self.json_response(e.status, {"error": e.message})
        except (OSError, ValueError, KeyError, UnicodeError, json.JSONDecodeError) as e:
            self.json_response(400, {"error": "Anfrage fehlgeschlagen: " + str(e)})

    def log_message(self, format, *args):
        if os.environ.get("STUDYTRACKER_VERBOSE") == "1":
            super().log_message(format, *args)


def inbox_idle_seconds():
    """Adjust latency for local/synced files without a platform dependency."""
    try:
        return max(4.0, min(300.0, float(os.environ.get("STUDYTRACKER_INBOX_IDLE_SECONDS", "30"))))
    except (ValueError, TypeError):
        return 30.0


def background_import(stop, idle_seconds=None):
    idle = inbox_idle_seconds() if idle_seconds is None else idle_seconds
    delay = 4.0  # one prompt initial scan
    while not stop.wait(delay):
        activity = {}
        try:
            processed = ingest_inbox_once(activity)
            for r in processed:
                print("[Import]", r)
            delay = 4.0 if processed or activity.get("pending") else idle
        except Exception as e:
            print("[Importfehler]", e)
            delay = idle  # don't repeatedly wake on persistent I/O failure


def run_server(port=8765, open_browser=True):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    stop = threading.Event()
    thread = threading.Thread(target=background_import, args=(stop,), name="task-inbox", daemon=True)
    thread.start()
    try:
        with ThreadingHTTPServer(("127.0.0.1", port), Handler) as srv:
            print(f"StudyTracker 4.2 gestartet: http://127.0.0.1:{srv.server_port}")
            print(f"Polybox-Datenverzeichnis: {DATA_DIR}")
            if open_browser:
                threading.Timer(0.7, lambda: webbrowser.open(f"http://127.0.0.1:{srv.server_port}")).start()
            srv.serve_forever(poll_interval=10.0)
    except KeyboardInterrupt:
        print("\nStudyTracker beendet.")
    finally:
        stop.set()


def main():
    p = argparse.ArgumentParser(description="StudyTracker 4.2 - Lerntracking mit Kanban & Polybox")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--no-browser", action="store_true")
    p.add_argument("--import-once", action="store_true", help="Polybox-Inbox einmalig verarbeiten und beenden")
    args = p.parse_args()
    if args.import_once:
        for outcome in ingest_inbox_once():
            print(json.dumps(outcome, ensure_ascii=False))
    else:
        run_server(args.port, not args.no_browser)


if __name__ == "__main__":
    main()
