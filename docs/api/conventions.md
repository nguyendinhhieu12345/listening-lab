# API conventions
- Base path: `/api/v1`.
- JSON uses camelCase.
- Validate DTOs at the API boundary and reject unknown properties.
- Use ISO-8601 timestamps.
- Long-running tasks return a job identifier and status resource.
- Health: `GET /api/v1/health`.
