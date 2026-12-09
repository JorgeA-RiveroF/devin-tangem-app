# Skill: Endpoint pattern
1. Parse body/query with Zod (`src/lib/schemas/*`).
2. Get the session and verify the role.
3. Call a service. Never touch the DB from a route handler.
4. Map errors to `{ error: { code, message } }` with the correct status code.
