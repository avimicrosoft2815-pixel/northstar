# Northstar Workbench — product definition

## One problem
Engineering knowledge is spread across code, docs, issues, tests and conversations at different
revisions and access levels. AI tools can research a repo, plan, edit and test; enterprise search
can answer with citations — but teams evaluate those separately. Northstar's wedge (a hypothesis
to validate with design partners, not a market claim) is the *connection*:

**A change is not ready for review until its requirement/evidence map, permission snapshot,
diff, validation results and known gaps are linked in one tamper-evident, reproducible record.**

## Core journey
1. Workspace/org with identity, retention and model/data policies.
2. Connect an authorized repo (explicit paths/branch); docs as a second source later.
3. Ask — retrieval is authorization-filtered and freshness-checked; answers cite exact
   path/line/revision, or abstain with a reason.
4. Request a change → structured plan: acceptance criteria, evidence links, affected files,
   risks, requested capabilities, tests.
5. A human approves the *exact* plan digest + capability scope + policy version. Any material
   change invalidates approval.
6. Short-lived isolated worker applies the patch in a disposable sandbox; deterministic
   validators run (the model never marks its own homework).
7. Reviewer gets diff + coverage + failures + gaps + receipt + rollback. Merge stays external.

## Non-goals (v1)
No autonomous merge/deploy/production ops; no unrestricted shell/browser/filesystem/network;
no active pentesting; no “passing tests prove correctness”; no cross-tenant context; no
training on customer content by default; no scope grab-bag of unrelated experiments.

## Claims discipline
No “first ever”, “zero hallucinations”, “100% secure” or “10×” claims. Every UI surface in the
demo is labelled synthetic. Differentiation hypotheses from the master brief must be validated
with 10–15 target teams before being advertised.

## Phases
A research/validation → B landing + prototype → C read-only cited-evidence slice →
D plan + isolated patching (one language/profile first) → E pilot/reliability →
F signed desktop releases. This repository implements B and the deterministic core of C/D as a
local demo service layer (see ARCHITECTURE.md).
