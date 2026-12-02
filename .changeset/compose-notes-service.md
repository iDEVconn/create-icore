---
'@idevconn/create-icore': patch
---

Compose ships a `notes` service (`Dockerfile.ms-notes`), so the gateway boots in `docker compose` (it crashed on missing `NOTES_*` transport env); the gateway startup banner no longer prints the port twice or a Swagger line in production.
