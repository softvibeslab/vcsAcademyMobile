"""Privileged operator: receive one personal CMS account as JSON on stdin.

Run inside the activated V1 container. No password, email or user identifier is emitted.
Existing accounts require --reuse; their password/profile are never changed by this tool.
"""
import argparse
import json
from pathlib import Path
import re
import sys

# The operator is installed outside /app; retain the application's import root.
if Path("/app/backend/app").is_dir():
    sys.path.insert(0, "/app")
from backend.app import access, course_cms, persistence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse", action="store_true")
    args = parser.parse_args()
    raw = sys.stdin.buffer.read(16385)
    if len(raw) > 16384:
        raise ValueError("input_too_large")
    payload = json.loads(raw)
    if not isinstance(payload, dict) or set(payload) - {"email", "display_name", "password", "role"}:
        raise ValueError("invalid_input")
    email = payload.get("email", "").strip().lower()
    display_name = payload.get("display_name", "").strip()
    role = payload.get("role", "admin")
    if not isinstance(email, str) or len(email) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise ValueError("invalid_email")
    if role not in ("admin", "editor"):
        raise ValueError("invalid_editorial_role")
    existing = persistence.get_user_by_email(email)
    if existing and not args.reuse:
        raise ValueError("account_exists_requires_reuse")
    if existing and existing["id"].startswith("user_demo_"):
        raise ValueError("demo_account_not_allowed")
    if existing and existing["status"] != "active":
        raise ValueError("inactive_account_requires_review")
    if not existing:
        password = payload.get("password")
        if not isinstance(password, str) or not 20 <= len(password) <= 256:
            raise ValueError("strong_password_required")
        if not 1 <= len(display_name) <= 120:
            raise ValueError("display_name_required")
        user = persistence.save_user({"email": email, "display_name": display_name, "roles": ["sales_rep"],
                                      "permissions": [], "team_id": None, "status": "active"}, password=password)
    else:
        user = existing
    course_cms.provision_account(user["id"], role=role)
    access.set_plan(user["id"], "premium", None)
    print(json.dumps({"created": existing is None, "cms_role": role}))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError, AttributeError):
        # Keep input, identifiers and passwords out of stderr and tracebacks.
        print(json.dumps({"error": "provisioning_rejected"}), file=sys.stderr)
        sys.exit(1)
