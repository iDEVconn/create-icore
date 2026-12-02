---
'@idevconn/create-icore': minor
---

`--local` preset (and a first wizard question): postgres auth + db and MinIO uploads with no external account. Generated `.env` credentials now match docker-compose (Postgres `icore:icore`, MinIO password, random `JWT_SECRET`), compose publishes the MinIO S3 port and creates the bucket (`minio-bucket`), and next steps print the `docker compose up -d …` line for the chosen providers.
