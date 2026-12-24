# Anciana

**A voice-first AI companion for cognitive rehabilitation after a fall.**

Falls are the leading cause of injury among older Canadians, and the months of reduced mobility that follow cut social contact and speed up cognitive decline. In-person cognitive rehabilitation costs $500+ a month; brain-game apps are cheap but generic. Anciana sits in between: a daily spoken conversation that trains **memory, attention, executive function, language and visual processing**, adapts its difficulty to each person, and shows progress to family and clinicians.

| Participant app (iOS, Android, web) | | |
|---|---|---|
| <img src="docs/screenshots/app-home.png" width="230" alt="Today screen"> | <img src="docs/screenshots/app-session.png" width="230" alt="Voice session"> | <img src="docs/screenshots/app-progress.png" width="230" alt="Metrics"> |

| Care portal for clinicians and caregivers |
|---|
| <img src="docs/screenshots/portal-detail.png" width="720" alt="Provider portal: adaptive difficulty by domain"> |

> Anciana is a cognitive wellness and engagement tool. It does not diagnose or treat any condition.

---

## How it works

```mermaid
flowchart LR
    phone["Participant's phone<br/>Expo app"] -- voice --> stt["Speech-to-text<br/>Azure AI Speech"]
    stt --> api["Session API<br/>FastAPI"]
    api <--> engine["Exercise engine<br/>items · scoring · staircase"]
    api <--> llm["Conversation LLM<br/>Azure OpenAI"]
    api --> tts["Text-to-speech<br/>neural voice"]
    tts -- speech --> phone
    engine --> db[("PostgreSQL")]
    db --> portal["Care portal<br/>React"]
```

Backend system design, with architecture, request flow and data model diagrams: [services/api/README.md](services/api/README.md).

**The engine scores; the LLM only talks.** Every exercise is generated with its own answer key, so speed, accuracy and consistency are measured deterministically and are explainable to a clinician. The LLM turns each item into warm, natural speech and gives feedback, under a guardrail: if its rephrasing drops any fact the exercise depends on (a word to remember, a number in a sum), the API falls back to a template. A session never depends on the model behaving.

### Exercises

| Domain | Exercise | Gets harder by |
|---|---|---|
| Memory | Hear a word list, recall it | 3 → 7 words, mixed categories, delayed recall with an exercise in between, recall in order |
| Attention | Count the target words in a spoken stream | Longer streams, more targets, distractors from nearby categories |
| Executive function | Shopping change, appointment timing, multi-step budgets | More steps, quantities, coupons |
| Language | Verbal fluency: name as many X as you can in 60 s | Higher targets, harder and letter-based categories |
| Visual processing | Letter imagery, clock hands, mental navigation | Clock minute hands, up to five turns to track |

Each domain has 10 levels. A **staircase rule** adapts them: two strong answers in a row (accurate *and* within the expected response time) move up a level, one weak answer moves down. The rule is simple enough for a clinician to verify by hand, and can be swapped for a fitted model once there is real data.

### Metrics

- **Accuracy**: per answer, 0–1, with partial credit (e.g. 4 of 5 words recalled).
- **Speed**: response latency, from the end of Anciana's question to the start of the answer, compared with an expected time per exercise type.
- **Consistency**: steadiness of response times across recent answers (1 − coefficient of variation).
- Fatigue detection: when answers slow sharply within a session, Anciana slows down and reassures.

### Safety

Every answer is screened before it is scored. Phrases suggesting a fall, a medical emergency, self-harm or distress pause the session, play a fixed (never LLM-generated) script pointing to 911 or the 988 Suicide Crisis Helpline, and raise an alert in the care portal.

### Privacy (PIPEDA)

Explicit consent at sign-up; data shared only with caregivers and providers the participant links; one-tap deletion of the account and all data; designed for deployment in Azure Canada Central.

---

## Run it locally

Everything runs offline with no API keys: SQLite, a template conversation provider, and the phone's own voice.

```bash
# 1. API (Python 3.12+)
cd services/api
uv venv && uv pip install -e '.[dev]'      # or: python -m venv .venv && pip install -e '.[dev]'
.venv/bin/uvicorn anciana.main:app --reload # http://localhost:8000/docs

# 2. Participant app (web, iOS simulator, Android emulator or Expo Go)
cd apps/mobile
npm install
npm run web          # or: npx expo start

# 3. Care portal
cd apps/portal
npm install
npm run dev          # http://localhost:5173
```

Demo accounts are created on first start, all with PIN **1234**:

| Account | Role |
|---|---|
| `eleanor@demo.anciana.app` | Participant with 6 weeks of history |
| `george@demo.anciana.app` | Participant with an open safety alert |
| `maria@demo.anciana.app` | Caregiver (Eleanor's daughter) |
| `dr.shah@demo.anciana.app` | Occupational therapist following both |

The demo history is generated by running the real engine against a simulated participant whose skill improves over time, so the charts show genuine staircase behaviour. On a physical phone, set `EXPO_PUBLIC_API_URL=http://<your-computer's-LAN-IP>:8000`.

With Docker: `docker compose up` starts Postgres and the API.

To switch on Azure speech and the LLM, follow [docs/SETUP-KEYS.md](docs/SETUP-KEYS.md).

## Tests

```bash
cd services/api && .venv/bin/pytest
```

The suite generates items at every level in every domain and checks that correct answers score 1.0 and wrong ones don't, covers messy speech parsing ("quarter to two", "seven fifty", self-corrections), the staircase, the LLM guardrail, safety screening, access control and a full end-to-end session. CI runs it plus type checks and web builds for both front ends.

## Repository layout

```
services/api/          FastAPI backend (system design: services/api/README.md)
  anciana/engine/      exercise generators, transcript parsing, scoring, adaptation
  anciana/llm/         conversation providers (offline templates, Azure OpenAI)
  anciana/speech/      speech providers (on-device fallback, Azure AI Speech)
  anciana/sessions.py  session orchestration
  anciana/safety.py    distress screening
apps/mobile/           Expo (React Native) participant app: iOS, Android, web, built from the Figma design
apps/portal/           React care portal for clinicians and caregivers
docs/                  setup guides and screenshots
```

## Roadmap

1. **Build it all** (done): every layer working end to end
2. **Refine**: live Azure speech and LLM, latency tuning, cost per user measured against the $40/month price
3. **Experiences**: participant UX testing with older adults; richer provider portal
4. **Backend details**: production auth (Entra External ID), consent flow for care links, audit logging, data retention
5. **Pilot**: 20–50 participants through a rehab or senior-living partner

## Team

Alton Rego and Blythe Huang.
