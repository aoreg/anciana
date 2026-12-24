# Anciana

**Voice-first cognitive rehabilitation for older adults recovering from a fall.**

After a fall, months of reduced mobility cut social contact and speed up cognitive decline. In-person cognitive rehab costs $500+ a month, and brain-game apps are generic. Anciana is a daily spoken session that trains **memory, attention, executive function, language and visual processing**. It adapts its difficulty to each person and shows their progress to family and clinicians.

There are two flows. The **user** (the older adult) does sessions in the mobile app and sees only a daily streak. The **caretaker** (family or clinician) sees every metric for each person they follow, in the mobile app or the web portal.

### User flow · mobile app

| Today | Session | Streak | You |
|---|---|---|---|
| <img src="docs/screenshots/app-home.png" width="160" alt="Today: tap the coach to start"> | <img src="docs/screenshots/app-session.png" width="160" alt="Spoken session"> | <img src="docs/screenshots/app-progress.png" width="160" alt="Daily streak counter"> | <img src="docs/screenshots/app-you.png" width="160" alt="Contact health support"> |

### Caretaker flow · mobile app

| People they follow | Metrics | Milestones |
|---|---|---|
| <img src="docs/screenshots/care-patients.png" width="160" alt="Followed participants and alerts"> | <img src="docs/screenshots/care-metrics.png" width="160" alt="Monthly and annual metric charts"> | <img src="docs/screenshots/care-milestones.png" width="160" alt="Skill progress and strengths"> |

### Caretaker flow · web portal

| Participants, check-in flags, alerts | Difficulty and accuracy by skill |
|---|---|
| <img src="docs/screenshots/portal-participants.png" width="420" alt="Participant list"> | <img src="docs/screenshots/portal-detail.png" width="420" alt="Participant detail"> |

> Anciana is a cognitive wellness tool. It does not diagnose or treat any condition.

## What it does

**User flow: mobile app** (iOS, Android, web; UI from the Anciana Figma design)
- **Today**: tap the coach to start a session of about 15 minutes.
- **Session**: Anciana speaks each exercise. The participant answers by voice or by typing, can repeat the question, and can take a break.
- **Metrics**: a daily streak counter, nothing else. Detailed scores stay with the care team.
- **You**: one tap to call, email or request an appointment with a chosen health contact. Text size and voice speed are adjustable.

**Caretaker flow: mobile app** (family and clinicians, same app, caretaker login)
- Everyone they follow, with safety alerts and check-in flags.
- **Metrics**: monthly and annual views of sessions, check-in frequency, question mix, accuracy by skill, accuracy and consistency, and response speed.
- **Milestones**: recent accuracy in each skill, the strongest skill and the one that needs most work.
- Difficulty level over time for each skill.

**Caretaker flow: web portal** (the same data on a larger screen, for desk use)
- Linked participants with check-in flags: inactive, level declining, struggling.
- Safety alerts, with a button to mark each one handled.
- Level and accuracy over time for each skill, plus full session transcripts.
- Care team notes, CSV export and a printable report.

## How it works

```mermaid
flowchart LR
    app["Participant app<br/>Expo"] -- "answer (voice or text)" --> api["API<br/>FastAPI"]
    api --> safety["Safety screen"]
    api --> engine["Exercise engine<br/>score · adapt"]
    api --> llm["Coach phrasing<br/>Azure OpenAI or template"]
    api --> speech["Speech<br/>Azure or on-device"]
    api --> db[("Postgres")]
    db --> portal["Care portal<br/>React"]
```

- **Code scores, the model talks.** Each exercise is generated with its answer key, so accuracy, speed and consistency are deterministic and explainable. The LLM only rewords the coach's lines. If a rewording drops a fact the exercise needs, the template is used instead.
- **Difficulty adapts per skill.** Each skill has 10 levels. Two strong answers in a row (accurate and on time) move it up a level; one weak answer moves it down.
- **Safety comes first.** Every answer is screened before scoring. A fall, emergency, self-harm or distress phrase pauses the session, plays a fixed script pointing to 911 or 988, and alerts the care team.
- **Works offline.** With no keys it runs on SQLite, template phrasing and the phone's own voice.

Backend system design, with architecture, request flow, data model and failure handling: **[services/api/README.md](services/api/README.md)**.

### Exercises

| Skill | Exercise | Gets harder by |
|---|---|---|
| Memory | Hear a word list, recall it | 3 → 7 words, mixed categories, delayed and ordered recall |
| Attention | Count target words in a spoken stream | Longer streams, more targets, close distractors |
| Executive function | Shopping change, appointment timing, budgets | More steps, quantities, coupons |
| Language | Name as many of a category as possible in 60 s | Higher targets, harder and letter-based categories |
| Visual processing | Letter imagery, clock hands, mental navigation | Minute hands, up to five turns |

### Metrics

| Metric | Definition |
|---|---|
| Accuracy | 0–1 for each answer, with partial credit |
| Speed | Response time compared with the expected time for that exercise |
| Consistency | Steadiness of response times: 1 − coefficient of variation |
| Fatigue | A sharp slowdown within a session; the coach tells them to take their time |

### Privacy (PIPEDA)

- Consent is required at sign-up.
- Data is shared only with the people a participant links.
- One tap deletes the account and all its data.
- Built to deploy in Azure Canada Central.

## Run locally

No keys needed.

```bash
# API (Python 3.12+)
cd services/api
python -m venv .venv && .venv/bin/pip install -e '.[dev]'
.venv/bin/uvicorn anciana.main:app --reload     # http://localhost:8000/docs

# Participant app
cd apps/mobile && npm install && npm run web    # or: npx expo start

# Care portal
cd apps/portal && npm install && npm run dev    # http://localhost:5173
```

Demo accounts are seeded on first start. The login screen has one-tap buttons for the first two.

| Account | Password | Role |
|---|---|---|
| `user@anciana.app` | `123` | Participant, a 30-day streak |
| `caretaker@anciana.app` | `123` | Caretaker following `user@` and George |
| `eleanor@demo.anciana.app` | `1234` | Participant, 6 weeks of history |
| `george@demo.anciana.app` | `1234` | Participant, inactive for 5 days, open safety alert |
| `maria@demo.anciana.app` | `1234` | Caregiver (Eleanor's daughter) |
| `dr.shah@demo.anciana.app` | `1234` | Occupational therapist following Eleanor and George |

The demo history comes from running the real engine against simulated participants who improve over time.

- **On a physical phone:** set `EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:8000`.
- **Postgres and the API in Docker:** `docker compose up`.
- **Azure speech and the LLM:** follow [docs/SETUP-KEYS.md](docs/SETUP-KEYS.md).

## Tests

```bash
cd services/api && .venv/bin/pytest     # 153 tests
```

The tests cover:
- scoring at every level of every skill;
- messy speech, such as "quarter to two" and self-corrections;
- the staircase, the LLM guardrail and safety screening;
- access control, login lockout and analytics;
- a full session.

CI also type-checks and builds both front ends.

## Repository

```
services/api/      FastAPI backend · system design in its README
  anciana/engine/  exercises, transcript parsing, scoring, adaptation
  anciana/llm/     coach phrasing: templates or Azure OpenAI
  anciana/speech/  speech: on-device fallback or Azure AI Speech
apps/mobile/       Expo participant app (iOS, Android, web)
apps/portal/       React care portal
docs/              key setup guide, screenshots
```

## Status

| Phase | State |
|---|---|
| 1. Build every layer end to end | Done |
| 2. Live Azure speech and LLM, latency, cost per user against the $40/month price | Waiting on API keys |
| 3. Participant app from the Figma design; care portal tools | Done; testing with older adults next |
| 4. Production auth (Entra External ID), care-link consent, audit log, migrations | Login lockout and health checks done |
| 5. Pilot with 20–50 participants through a rehab or senior-living partner | Not started |

## Team

Alton Rego and Blythe Huang.
