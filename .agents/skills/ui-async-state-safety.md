# Skill: Safe async UI fetches and silent refreshes

## Context
Switching views rapidly can let an older fetch overwrite newer state, and triggering a full-page loading skeleton after a form submit unmounts the form and wipes its confirmation banner.

## Rule
Guard dependent async fetches with a monotonic request counter (`useRef`) and clear stale rows on selection change. Refresh detail data silently (`{ silent: true }`) after mutations so child forms stay mounted.

## Correct
```ts
const reqId = ++reqRef.current;
setRows([]);
const res = await apiClient.listProjectContributions(projectId);
if (reqRef.current !== reqId) return;
setRows(res.contributions);
```

## Incorrect
```ts
const res = await apiClient.listProjectContributions(projectId);
setRows(res.contributions); // older response can overwrite newly selected project
```
