---
id: mcp
title: MCP
description: Use JobOps from Claude or another MCP client.
sidebar_position: 16
---

## What it is

An MCP endpoint at `/mcp` (Streamable HTTP) with these tools: `search_jobs`, `get_job`, `application_stats`, `mark_applied`, `skip_job`, `generate_cover_letter`, `start_search`. There is deliberately no tool that deletes or sends anything.

## Why it exists

So you can ask an assistant about your jobs and prepare applications without opening the app.

## How to use it

1. Set `JOBOPS_MCP_TOKEN` to a random value of at least 32 characters and restart. Without it `/mcp` answers 404.
2. Add the server to your client:

```bash
claude mcp add --transport http jobops https://jobops.example.com/mcp --header "Authorization: Bearer $JOBOPS_MCP_TOKEN"
```

The token acts for the system admin's workspace. Job data (not your profile or resume) goes to the client. Job descriptions come from third-party sites and can contain text aimed at the assistant.

## Common problems

- **404:** token unset or shorter than 32 characters, or demo or hosted mode.
- **401:** wrong token.
- **503:** no account set up yet.

## Related pages

- [Overview](/docs/next/features/overview)
