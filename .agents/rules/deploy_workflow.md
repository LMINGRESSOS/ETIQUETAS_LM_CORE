---
name: Deploy and Git Workflow
description: Ensures the agent always updates Git and Firebase after making changes.
trigger: always_on
---

# Deploy and Git Workflow

Whenever you successfully complete a coding task or bug fix in this project, you MUST ALWAYS:
1. Deploy the changes to Firebase (Functions and/or Hosting, as appropriate).
2. Commit the changes to Git with a descriptive message.
3. Push the changes to the remote repository.

Do not wait for the user to explicitly ask to deploy or push. Do it automatically as part of finishing the task.
