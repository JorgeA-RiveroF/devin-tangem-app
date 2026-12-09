# Skill: Test database isolation and cleanup

## Context
Falling back to the application's `DATABASE_URL` in test runners or Playwright configs lets integration/E2E tests mutate or pollute the development database.

## Rule
Read only `TEST_DATABASE_URL` (with an explicit `*_test` default) in test configs and test suites—never fall back to `process.env.DATABASE_URL`. Always clean up records created by tests in `afterAll`.

## Correct
```ts
const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/shien_friends_test";
```

## Incorrect
```ts
const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL; // contaminates dev DB
```
