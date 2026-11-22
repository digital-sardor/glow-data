"""Create the local development environment files once, without printing secrets."""
import os
import secrets
from pathlib import Path

infra = Path(__file__).resolve().parent
os.umask(0o077)
(infra / ".data/storage/demo-photos").mkdir(parents=True, exist_ok=True)
for path, contents in [
    (infra / ".env.local", "".join(
        f"{name}={secrets.token_hex(24)}\n"
        for name in ("POSTGRES_PASSWORD", "REST_PASSWORD", "STORAGE_PASSWORD")
    )),
    (infra.parent / "web" / ".env.local", "DATABASE_API_URL=http://127.0.0.1:54331/\n"),
]:
    try:
        with path.open("x") as file:
            file.write(contents)
    except FileExistsError:
        pass
