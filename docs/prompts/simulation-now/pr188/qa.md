# QA · Independent integration test audit

Read the [common goal, snapshot, owners and shared log](index.md) before starting. Follow the shared file boundaries and contracts there.

Review PR browser and production coverage, check workflow filters and offered regression gaps for the user outcome. Validate suggested test commands against available files. No CI polling needed.

Compare the existing Alpha statements with the actual paths in the review tree. Trace a working path and a failure or cancellation case. Identify what can be accepted today and what requires implementation. Return file references, evidence and proposed acceptance tests to ROOT. Record start and completion in the log. Use only a private scratch directory for any experiments.
