# NexusOS

A personal operating system for managing work, learning, projects and life.

## Product direction

- Personal workspace
- Responsive desktop and mobile experience
- Creative, minimal visual identity
- Guided daily planning
- Persistent reminders
- Flexible project management
- One connected data foundation

## Stack

- React + TypeScript
- Vite
- Tailwind CSS
- Supabase + PostgreSQL
- Lucide icons

## Development

Requires Node.js 20.19+.

```bash
npm install
npm run dev
```

## Environment

Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable/anon key.

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Never put a Supabase service-role key in frontend environment variables.

## Current milestone

Phase 1 foundation: initial application shell, responsive navigation, visual system and Supabase client configuration. The data schema and real Inbox persistence are intentionally not marked complete yet.
