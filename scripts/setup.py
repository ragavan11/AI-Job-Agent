"""Create or repair the three local environment files without printing a credential."""
from pathlib import Path
import os
import re
import secrets
import tempfile

ROOT = Path(__file__).resolve().parents[1]
FILES = {".env": "API_AUTH_TOKEN", "backend/.env": "API_AUTH_TOKEN",
         "frontend/.env.local": "NEXT_PUBLIC_API_TOKEN"}


def configure(root=ROOT):
    pending = []
    known = set()
    for name, key in FILES.items():
        path = root / name
        if path.is_symlink():
            raise ValueError(f"Review the symbolic link at {name} before setup.")
        source = path if path.exists() else root / (name + ".example")
        lines = source.read_text(encoding="utf-8-sig").splitlines(keepends=True)
        pattern = re.compile(r"^\s*(?:export\s+)?" + key + r"\s*=(.*)$")
        matches = [(i, m[1].strip()) for i, line in enumerate(lines) if (m := pattern.match(line))]
        if len(matches) > 1:
            raise ValueError(f"Duplicate {key} entries in {name}. Keep only one.")
        idx, raw = matches[0] if matches else (None, "")
        value = re.sub(r"\s+#.*$", "", raw).strip()
        if value.startswith("#"):
            value = ""
        if value and value[0] in "\"'" and value[-1] == value[0]:
            value = value[1:-1]
        if value:
            if not re.fullmatch(r"[A-Za-z0-9._~+/=-]+", value):
                raise ValueError(f"Review the token format in {name}. Use a plain URL-safe token.")
            known.add(value)
        if not value or not path.exists():
            pending.append((path, key, idx, lines))
    if len(known) > 1:
        raise ValueError("Token mismatch. Match the three local values manually and rerun. No files changed.")
    token = next(iter(known), None) or secrets.token_urlsafe(32)
    for path, key, idx, lines in pending:
        entry = f"{key}={token}\n"
        if idx is None:
            lines.append(("\n" if lines and not lines[-1].endswith("\n") else "") + entry)
        else:
            lines[idx] = entry
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as tmp:
            tmp.writelines(lines)
        try:
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)
    return len(pending)


if __name__ == "__main__":
    try:
        print(f"Setup complete. Updated {configure()} environment files.")
        print("Next run docker compose up --build and open http://localhost:3000")
    except (OSError, ValueError) as exc:
        raise SystemExit(str(exc))
