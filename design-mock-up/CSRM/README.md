# CSRM redesign mock-up

A clickable redesign of the CSRM (cyber security risk management) app in the
design language of the portfolio site. Same stack as the product (Next.js App
Router, React, Tailwind CSS 4, Radix, lucide), no backend: every record is
invented and lives in memory, mirrored to `localStorage` so a refresh keeps
where you are.

## Run it

Needs Node 20 or later and pnpm.

```sh
pnpm install --ignore-workspace --frozen-lockfile
pnpm dev
```

`--ignore-workspace` keeps pnpm from using a parent workspace's settings
when this folder sits inside a monorepo (such as idambox); on its own it
changes nothing.

Open <http://localhost:4787>. The port is chosen to stay clear of the ports
idambox's own dev setup uses.

Other scripts: `pnpm typecheck`, `pnpm build && pnpm start`, and
`pnpm contrast`, which checks every text and control colour pairing against
WCAG 2.2 AA in both themes.

## Getting around

- **Sign in** as one of four people. They are the two real roles plus the
  two parts a requestor can play on a risk:
  - Requestor (Priya Nair): raises requests, answers questionnaires.
  - Risk owner (Elena Marsh): decides to accept or treat risks.
  - Executive (Tom Reyes): approves High risks and decides Critical ones.
  - Security analyst (Sam Okafor): triages, drafts, runs rounds, releases.
- **Switch role** at any time with **Demo role** at the bottom of the
  navigation; you land on the home page as the new person.
- **Reset demo** in the account menu puts the sample data back.
- **Find by number** in the top bar jumps straight to `REQ-`, `QST-`, `RA-`
  or `RSK-` records.
- **Theme**: the sun/moon button. Light and dark follow the system until you
  choose.

## A walk through every flow

1. Requestor: **New request** → four steps → Submit.
2. Analyst: **Requests** queue → Pick up → open it → Generate questionnaire.
3. Analyst: confirm the AI-proposed questions → Release.
4. Requestor: **Questionnaires** → answer (saves as you go) → Submit.
5. Analyst: review the answers → Generate the assessment draft.
6. Analyst: confirm or withdraw AI-proposed risks, set owners, write the
   summary → Mark reviewed → Submit (opens the acceptance round).
7. Risk owner / Executive: **Decide** on Home opens the Decision desk
   (`/app/assessments/<id>?decide=1`): one risk at a time, then a summary.
   Analyst answers contest points in the workspace.
8. Analyst: Release and close. Everyone can open the printable report.
9. After release: **My risks** for treatment updates and yearly acceptance
   reviews; **Risk register**, **Alerts**, **Reports** for the analyst.
10. Analyst: **Reference data** (risk types, controls, systems, assets) to
    edit, create or import records from CSV, and import risks into a draft
    assessment.

Worth opening first: the analyst's Home (the Flow board), the **Risk
register** (switch Before controls / After controls, turn on Show every
move, click a mark), and the risk owner's Home → Decide.

The seed has records at every stage, so each screen can be seen without
running the whole flow first. See `REDESIGN-NOTES.md` for what changed and why.
