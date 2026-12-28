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

# Upgrade a step-1 checkout without replacing its passwords or Vercel settings.
def append_missing(path, defaults):
    values = dict(line.split("=", 1) for line in path.read_text().splitlines()
                  if "=" in line and not line.startswith("#"))
    with path.open("a") as file:
        for name, value in defaults.items():
            if name not in values:
                file.write(f"\n{name}={value}\n")
                values[name] = value
    return values


local = append_missing(infra / ".env.local", {"APP_PASSWORD": secrets.token_hex(24), "AUTH_PASSWORD": secrets.token_hex(24)})
append_missing(infra.parent / "web" / ".env.local", {
    "AUTH_DATABASE_URL": f"postgresql://glow_auth:{local['AUTH_PASSWORD']}@127.0.0.1:54333/glow",
    "APP_DATABASE_URL": f"postgresql://glow_app:{local['APP_PASSWORD']}@127.0.0.1:54333/glow",
    "PHOTO_ENDPOINT": "http://127.0.0.1:54332",
    "PHOTO_REGION": "us-east-1",
    "PHOTO_BUCKET": "demo-photos",
    "PHOTO_ACCESS_KEY": "glow_admin",
    "PHOTO_SECRET_KEY": local["STORAGE_PASSWORD"],
})
