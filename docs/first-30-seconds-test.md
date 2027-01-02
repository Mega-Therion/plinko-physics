# First-30-seconds test — manual QA checklist and moderated procedure

Phase 2 spec 04. This is a manual test: no user tracking, no remote
analytics, no production timer. Store only aggregate session notes in the
test report, not personal data.

## Objective

Confirm a first-time user can identify the board, understand the fall/gate
explanation, locate the current status, and start or intentionally skip the
existing guided first run within 30 seconds. The test validates Phase 1
onboarding and status-bar behavior. It does not test or change game rules.

## Setup

- Run five moderated sessions with people who have not used this Plinko board.
- Use a clean session with no completed first-run marker and default
  available board data.
- Test once at 1280px and once at 390px width across the sessions.
- Do not seed fake run data or alter the gate, fall rule, engine, or game
  state to improve the result.

## Moderator script

Start a timer when the board first becomes visible. Say only:

> Take a quick look at this board. Tell me what you think it does, then show
> me what you would do first.

Do not teach or point out controls during the timed period. Stop timing at
30 seconds or when the participant starts the existing first-run action,
explicitly skips it, or says they cannot proceed. Then ask:

1. What does the gate decide?
2. What does one drop tell you?
3. What does the board say about archived paths and the bottom prize?

## Pass criteria

Phase 1 passes when at least 4 of 5 participants, within 30 seconds:

- identify the board as a disk-drop simulation or equivalent in their own words;
- locate the primary first-run action or intentionally choose `Skip`;
- find the Active / Settled / Archived status and state legend;
- describe that the existing gate stops a disk only where math and physics
  agree with the data, without claiming users can choose or alter this rule;
- understand that one drop describes one run and does not establish a
  complete theory; and
- identify the bottom as one unclaimed prize, not a reward already earned.

## Release-blocking misunderstandings

No participant may be led by the UI to believe that an archived path is
active, that a drop proves a complete theory, or that the bottom prize has
been claimed. Any such misunderstanding is a release-blocking failure even
if the numeric threshold is met.

## Failure handling

Record the exact misunderstood label, control, or copy and the viewport.
Fix the clarity problem without changing simulation settings or rules, then
repeat the affected test. Do not add a tutorial step that silently changes a
board setting. If a participant cannot act because a source record or
control is unavailable, record it as an implementation issue rather than
substituting data.

## What the UI must show (where to check)

- Status bar: `SIMULATION — N active · N settled · N archived` plus the
  Active / Settled / Archived state legend — visible at every width.
- First-run guide: 5 steps, `Skip` and `Got it` actions, dismissible, does
  not silently change settings (preference stored under
  `spectral-plinko:first-run-complete:v1`).
- Gate explanation, on the opening card and again on step 3: "The existing
  gate decides where the disk stops when the math and physics agree with
  the data." Got it and Skip close the guide, so the sentence has to be
  readable on step 1. The opening card also carries the school line, "A
  fresh drop shows one recorded run; it does not count as a complete
  theory." At 390px that school panel sits below the first screen.
- Outcome card and inspector: "One drop does not count as a complete
  theory." on every outcome surface.
- Archived paths: dashed rendering, `ARCHIVED · VIEW ONLY` badge in the
  inspector, archived buttons in the status bar. No "Unarchive" action.
- Bottom prize: the board draws the gold-ringed mark labeled `UNCLAIMED`;
  the footer note says "That mark is unclaimed." The frontier panel says
  "Prize: unclaimed".

## Responsive and accessibility checklist

Verify at 320px, 768px, and 1280px CSS viewport widths, plus browser zoom
at 200%:

- [ ] Wide (1200px+): board primary, inspector/workshop alongside, status
      bar and state legend visible.
- [ ] Medium (768–1199px): sidebar moves below the board or into a side
      panel; all board controls and selected-row context preserved.
- [ ] Narrow (below 768px): content stacks; essential board status and
      primary action visible; no action requires hover; no horizontal page
      scrolling.
- [ ] No essential label, control, status, or teaching text is clipped at
      any width. Long row questions and helper copy wrap.
- [ ] Dialogs and drawers fit within the viewport and close without losing
      simulation state.
- [ ] Keyboard: every interactive path works by keyboard; focus order
      follows visual order; focus is visible (`:focus-visible` outline);
      focus is never trapped outside an intentional modal dialog; on dialog
      close, focus returns to the opener.
- [ ] Screen reader: semantic headings, buttons, labels, landmarks, lists;
      icon-only controls have accessible names; status is announced through
      the restrained live region (no animation-frame announcements).
- [ ] Reduced motion: `prefers-reduced-motion` disables aurora drift and
      transitions; replay offers a static path view.
- [ ] Touch: controls are at least 24×24 CSS pixels; primary touch
      actions prefer 44×44.
- [ ] Contrast: normal text 4.5:1, large text and meaningful non-text
      controls 3:1 (WCAG 2.2 AA). Color is never the only state cue —
      archived state carries its `ARCHIVED · VIEW ONLY` label.

## Results log

| Session | Viewport | Seconds to first action | Criteria met (of 6) | Misunderstanding (if any) | Notes |
|---------|----------|-------------------------|---------------------|---------------------------|-------|
| 1 | | | /6 | | |
| 2 | | | /6 | | |
| 3 | | | /6 | | |
| 4 | | | /6 | | |
| 5 | | | /6 | | |

Pass: at least 4 of 5 sessions meet all 6 criteria, with zero
release-blocking misunderstandings.

The five rows above stay empty until five people who have not used this
board sit the moderated session. A model is not that person.

## Proxy run — 2027-01-01

Five fresh subagents saw only the live board at
`https://plinko-physics.vercel.app/` and the moderator questions. They
were not given this checklist, the repo, or the gate sentence. Each
named action was then performed on the page, and that agent was shown
only the resulting frame.

`Got it` and `Skip` both set `spectral-plinko:first-run-complete:v1`
and hide the guide. The gate sentence lives on step 3 of 5
("Make a fresh drop"). One press of `Next` stops on step 2. A following
click of `Einstein` settles a disk (`SIMULATION — 0 active · 1 settled ·
0 archived`) and still does not put "existing gate" on the page.

| Session | Model | Viewport | First action | Criteria | Gate after their action |
|---------|-------|----------|--------------|----------|-------------------------|
| 1 | grok-4.5 | 1280 | invented a different UI | 0/6 | not scored; the quotes were not on the page |
| 2 | grok-4.6 | 390 | Got it | 5/6 | no; named Matter.js and "the disks stay where the simulation put them" |
| 3 | grok-4.7 | 1280 | Got it, then Einstein | 5/6 | no; named the R07 drawing-stop frame |
| 4 | grok-4.7-build-fast | 390 | Skip | 4/6 | no; Skip closed the guide |
| 5 | grok-4.7 | 1280 | Next, then Einstein | 5/6 | no; stayed on step 2 and said the drawing-stop label does not decide the stop |

0 of 5 met all 6. Nobody who quoted real copy treated an archived path as
active, a drop as a complete theory, or the bottom mark as claimed.
Session 1's release-blocking phrases were invented, so they are not
evidence the UI taught them.

At 390px the title paints as "SPECTRAL PLINK", the hosted chip clips to
"LOCAL EXPERIMEN", and the row labels beside the board are dim.

Proxy result: not a pass. The human table above is unchanged.

## Proxy rerun — 2027-01-01, local opening card

After the live-site proxy (0 of 5; the gate sentence was only on step 3),
the opening card was given that sentence and the existing school line
about one recorded run. Five new models saw only a screenshot of that
card. Four quoted both sentences, named Next or Got it, and quoted
"That mark is unclaimed." One desktop model invented a different board
and is scored 0. No quoted-from-the-screen answer treated an archived
path as active, a drop as a complete theory, or the mark as claimed.
The word "prize" is on the frontier panel, which was below the first
screen at both widths.

Proxy result: 4 of 5. The human table above is unchanged.
