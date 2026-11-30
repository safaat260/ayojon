# Git Workflow

## 1. Branches

| Branch | Who works here | Area |
|---|---|---|
| `main` | Nobody directly. Changes come only through pull requests | Stable code that always runs |
| `fahim` | Member A | Accounts, events, rooms, sessions, email |
| `sudipto` | Member B | Public pages, registration, tickets, chatbot |
| `minhajul` | Member C | Volunteers, check-in, attendee list, export, deployment |

Work only on your own branch, and mostly in your own folders (see [project-plan.md](project-plan.md)).

## 2. First Time

Accept the collaborator invitation on GitHub first, then:

```bash
git clone https://github.com/safaat260/ayojon.git
cd ayojon
git config user.name "your-github-username"
git config user.email "your GitHub noreply email"   # GitHub > Settings > Emails
git switch sudipto                                   # use your own branch name
```

The repository is public, so use the noreply address from GitHub instead of your personal email.

## 3. Every Day

```bash
git switch sudipto            # your own branch
git pull
git fetch origin
git merge origin/main         # get what the others finished

# work, then commit small and often
git add .
git status                    # read the list before committing
git commit -m "feat(registration): block sessions that clash in time"
git push
```

When a feature is finished, open a pull request on GitHub: **base `main` ← compare your branch**.

## 4. Pull Requests

- Merge `origin/main` into your branch and fix conflicts before you open the pull request.
- One feature per pull request. Link the issue, e.g. `Closes #12`.
- One other member reviews it: A reviews B, B reviews C, C reviews A.
- The reviewer checks that it runs, the business rules are on the server, there are no secrets, and it works on mobile.
- Use **Create a merge commit**. Do not use squash and do not delete the branch, because the three branches are used until the end.
- After a merge, everyone merges `origin/main` into their own branch.

## 5. Commit Messages

`type(area): short message`

| Type | Use for |
|---|---|
| `feat` | A new feature |
| `fix` | A bug fix |
| `style` | UI or CSS only |
| `refactor` | A code change with no behaviour change |
| `docs` | Documentation |
| `chore` | Setup, configs, dependencies |
| `test` | Tests and test data |

Areas: `auth`, `events`, `sessions`, `registration`, `ticket`, `chat`, `email`, `volunteers`, `checkin`, `reports`, `setup`, `deploy`, `docs`.

## 6. Shared Files

These are used by everyone, so tell the others before you change them: `server/db/schema.sql`, `server/src/app.js`, `client/src/App.jsx`, `client/src/styles/design.css`, both `package.json` files.

## 7. Releases

When the demo flow works on `main`:

```bash
git switch main
git pull
git tag v0.1.0
git push origin v0.1.0
```

## 8. Never Commit

The repository is public and Git keeps the history, so deleting a file later does not hide it.

- `.env` files, API keys, SMTP passwords
- `node_modules/`
- personal documents (proposal PDFs, ID cards, student IDs, marksheets)
- real attendee data. Use the demo data only.
