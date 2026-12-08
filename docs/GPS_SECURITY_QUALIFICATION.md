# GPS — qualification avant activation
GPS ingestion remains disabled until all gates pass in REC.
| Gate | Required evidence |
| --- | --- |
| Dedicated SQL role | Non-owner, no bypass RLS, execute only dedicated ingestion function; general tenant role denied. |
| Server time | Database-generated reception timestamp; UTC and expiry tests. |
| Concurrency | Revocation and vehicle deactivation tested against concurrent ingestion. |
| Rate limits | Shared per-device and global limits, bounded storage, 429 and fail-closed tests across replicas. |
| Privacy | No bearer tokens or coordinates in logs; access audit and retention policy. |
| Device pilot | Real authorized tracker, replay, intermittent network, duplicate and stale positions. |
| Operations | REC monitoring, rollback, incident drill and evidence of isolation. |
Do not enable production or send real device traffic until the gates are signed off.
