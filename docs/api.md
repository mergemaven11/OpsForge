# API guide

The Express API returns session/environment-scoped synthetic state. It is not a control plane for real infrastructure.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/opsforge/demo/state?environment=production` | Read current simulation |
| POST | `/api/opsforge/demo/failures` | Inject supported failure |
| GET | `/api/opsforge/incidents/{incidentId}/investigation` | Evidence and hypotheses |
| POST | `/api/opsforge/incidents/{incidentId}/acknowledge` | Acknowledge |
| POST | `/api/opsforge/incidents/{incidentId}/remediate` | Dry-run or simulate remediation |
| POST | `/api/opsforge/demo/reset` | Restore selected simulated baseline |

Use the checked-in [OpenAPI contract](../lib/api-spec/openapi.yaml) for current request shapes and validation; do not infer fields from this overview. The API uses session cookies and database persistence when correctly deployed. CORS/cookie routing must be reviewed for each hosting setup.

See [development setup](development.md) and [architecture](architecture.md).
