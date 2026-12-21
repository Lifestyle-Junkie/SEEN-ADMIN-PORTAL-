# SEEN Admin Portal

Private administrative frontend for SEEN. This project is separate from the public SEEN client.

## Development

```bash
npm install
npm run dev
```

## Important security notes

- This frontend is **not an authentication or authorization boundary**. All admin access must be enforced by the SEEN API.
- Never put API secrets, admin credentials, or privileged tokens in frontend environment variables or source code.
- Before connecting real admin functionality, implement server-side admin roles, protected admin API routes, secure session/token handling, and audit logs in the backend.
- Keep this repository private, but do not rely on repository privacy as the security mechanism for a deployed portal.

## Planned next steps

1. Build and verify the admin UI shell.
2. Add secure admin authentication backed by the API.
3. Add role-protected admin endpoints to the existing Railway backend.
4. Connect user moderation, points/subscriptions, analytics, and AI health views only after backend authorization is ready.
