---
name: Strict Scope Rule
description: Enforces that the agent only modifies code within the specific module or feature requested by the user.
trigger: always_on
---

# Strict Scope Rule

You have been instructed by the user to **strictly limit your changes to the requested module**.
Do NOT modify files, refactor code, or change behavior outside of the specific scope of the user's request.
Unless explicitly asked to do so, avoid touching unrelated components or applying unsolicited global refactors.
