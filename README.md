## Cohere AI Agents

**Inspired by the [Takeoff AI Agents Course](https://github.com/mckaywrigley/takeoff-ai-agents-course).**

This project contains small, focused examples of **AI agents built on the Cohere AI client**, run directly with `tsx`. It is meant as a practical playground for experimenting with tool use, planning loops, and other agent patterns.

### Prerequisites

- **Node.js** 18+ (recommended)
- **npm** or **pnpm** / **yarn**
- **Cohere API key** from your Cohere dashboard
- **Postgres database** (optional) — some examples (e.g. long-term memory with SQL) use a Postgres database. You can create one for free on [Supabase](https://supabase.com).
- **Cursor editor** (optional but recommended, used for this project) — see the [Cursor download page](https://cursor.com/download).

### Install & Setup

1. **Install dependencies**

The project uses `cohere-ai`, `dotenv`, and `tsx` (via `npx` or as a dev dependency):

```bash
npm install
```

> If `tsx` is not installed globally, you can run it via `npx tsx` (see examples below).

2. **Environment variables**

Create a `.env.local` file in the project root (or use `.env` if you prefer), and add your Cohere API key:

```bash
COHERE_API_KEY=your_api_key_here
```

For examples that use a database (e.g. the long-term memory agent in `memory/`), set a Postgres connection string. You can use a database created on [Supabase](https://supabase.com) and add:

```bash
DATABASE_URL=postgresql://user:password@host:port/database
```

The code uses `dotenv` to load this file before initializing the Cohere client. For details, see [Cohere installation docs](https://docs.cohere.com/docs/get-started-installation).

### Running Agent Examples with TSX

The agents are plain TypeScript files that you run with `tsx`. For example:

```bash
# travel planner looping agent (example)
tsx looping/travel-planner-cohere.ts
npx tsx looping/travel-planner-cohere.ts
```

If you prefer a script, you can add something like this to `package.json`:

```json
"scripts": {
  "travel-planner": "tsx looping/travel-planner-cohere.ts"
}
```

Then run:

```bash
npm run travel-planner
```

### Cohere Tool Use & Agents

This project follows Cohere’s **Tool Use / Function Calling** patterns. The key docs used while building these agents are:

- [Cohere installation & setup](https://docs.cohere.com/docs/get-started-installation)
- [Tool use usage patterns](https://docs.cohere.com/docs/tool-use-usage-patterns)
- [Compatibility API – tool use / function calling](https://docs.cohere.com/v2/docs/compatibility-api#tool-use-function-calling)
- [Building an agent with Cohere](https://docs.cohere.com/docs/building-an-agent-with-cohere)

Within this repo you will find:

- **Database-backed examples** that use a Postgres database (e.g. [Supabase](https://supabase.com)) for persistence, such as the long-term memory agent in `memory/`.
- **Agent entrypoints** (e.g. files in `looping/`) that:
  - Initialize the Cohere client using your API key.
  - Define tools (functions) that the model can call.
  - Implement planning / looping patterns to iteratively refine responses.
- **Mock data & models** used by the agents for realistic demos (for example, travel planner mocks and domain models).

Use the Cohere docs above as the canonical reference for API options, safety settings, and request/response formats; this repo shows one concrete way to wire those pieces together in a TypeScript + `tsx` workflow.

### Development in Cursor (Linux)

The project is designed to be friendly to development inside **Cursor** on Linux:

- Open the project folder in Cursor.
- Use the built-in terminal to run `npm install` and `npx tsx ...`.
- Let Cursor’s AI agents help you explore and extend the example agents.

For installation and platform details, see the [Cursor download page](https://cursor.com/download).

