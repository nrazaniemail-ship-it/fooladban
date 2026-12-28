#!/usr/bin/env python3
"""Create a local Kubernetes imagePullSecret manifest for the Fooladban GHCR image.

The GitHub token is read without echo and is never printed. The generated YAML
contains a base64-encoded Docker config (base64 is not encryption), is written
with mode 0600, and must never be committed or shared.
"""
from __future__ import annotations

import base64
import getpass
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUTPUT = HERE / "ghcr-pull-secret.yaml"


def main() -> None:
    username = input("GitHub username: ").strip()
    if not username:
        raise SystemExit("GitHub username is required.")
    token = getpass.getpass("GitHub classic PAT (read:packages only): ").strip()
    if not token:
        raise SystemExit("A non-empty package token is required.")

    auth = base64.b64encode(f"{username}:{token}".encode()).decode()
    docker_config = json.dumps(
        {"auths": {"ghcr.io": {"username": username, "password": token, "auth": auth}}},
        separators=(",", ":"),
    )
    encoded = base64.b64encode(docker_config.encode()).decode()
    manifest = (
        "apiVersion: v1\n"
        "kind: Secret\n"
        "metadata:\n"
        "  name: ghcr-pull-secret\n"
        "type: kubernetes.io/dockerconfigjson\n"
        "data:\n"
        f"  .dockerconfigjson: {encoded}\n"
    )
    fd = os.open(OUTPUT, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as file:
        file.write(manifest)
    os.chmod(OUTPUT, 0o600)
    print(f"Created {OUTPUT.name} with restrictive file permissions.")
    print("Apply it with: arvan paas apply -f deploy/arvan/ghcr-pull-secret.yaml")
    print("Do not commit, upload, or share this generated file.")


if __name__ == "__main__":
    main()
