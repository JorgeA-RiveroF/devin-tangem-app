# Skill: Transactional row locks for read-then-write invariants

## Context
Concurrent API mutations (approving contributions, transitioning statuses, or updating date ranges) can pass validation against stale reads and leave invalid or overcommitted data.

## Rule
Wrap critical invariants (state transitions, need capacity, date-range updates) in `db.transaction()` and lock affected rows with `.for("update")` before validating. Guard status updates with the expected prior status in the `WHERE` clause.

## Correct
```ts
await db.transaction(async (tx) => {
  const [row] = await tx.select().from(contributions)
    .where(eq(contributions.id, id)).for("update").limit(1);
  assertValidContributionTransition(row.status, nextStatus);
  await tx.update(contributions).set({ status: nextStatus })
    .where(and(eq(contributions.id, id), eq(contributions.status, row.status)));
});
```

## Incorrect
```ts
const [row] = await db.select().from(contributions).where(eq(contributions.id, id));
assertValidContributionTransition(row.status, nextStatus);
await db.update(contributions).set({ status: nextStatus }).where(eq(contributions.id, id));
```
