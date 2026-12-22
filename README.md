# Chrisma

A playful, mobile-first Christmas dare PWA built with React, Vite and Supabase.

## Deployment configuration

The GitHub Pages workflow builds the app using these repository Actions secrets:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

The workflow sets `VITE_DEMO_MODE=false` for production builds. After changing either secret, push a commit to `main` or run the **Deploy Chrisma to GitHub Pages** workflow again so the new values are included in the build.

Supabase project: `rsnwqsypdldklqxywoor` (Mumbai, ap-south-1).

## Current scope

The registration and operator invitation flows are implemented. Secret assignment, anonymous dare routing, the Christmas Dare Desk publishing flow, and remote push notifications still require completion and testing before real participants use the app.
