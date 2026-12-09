# Skill: Contribution state machine
States: OFFERED → ACCEPTED → FULFILLED. OFFERED → REJECTED. ACCEPTED → CANCELLED.
- Only an NGO_ADMIN of the organization that owns the project can accept/reject.
- Only the contributor can cancel their own offer (OFFERED or ACCEPTED).
- FULFILLED is set by the NGO_ADMIN.
- Any other transition returns 409 with code `INVALID_TRANSITION`.
- The logic lives in `src/services/contributions.ts` (pure function + one test per transition).
