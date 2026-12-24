# Anciana API

FastAPI service behind the senior app and the care portal. It runs voice exercise sessions, scores each answer, adjusts difficulty per skill, screens every answer for safety, and serves progress to the participant and their care team.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        A[Senior app<br/>iOS · Android · web]
        P[Care portal<br/>web]
    end

    subgraph API["FastAPI · main.py"]
        AU[auth.py<br/>PIN login · tokens · access]
        SR[sessions.py<br/>SessionRunner]
        PR[progress.py<br/>analytics · flags]
        SF[safety.py<br/>risk screen]
        EN[engine/<br/>items · scoring · adaptation]
    end

    subgraph Providers["Swappable providers"]
        LLM[llm/<br/>template ⇄ Azure OpenAI]
        SP[speech/<br/>on-device ⇄ Azure Speech]
    end

    DB[(Postgres<br/>SQLite in dev)]

    A & P -->|HTTPS + bearer token| AU
    AU --> SR & PR
    SR --> SF
    SR --> EN
    SR --> LLM
    SR --> SP
    SR & PR --> DB
```

| Module | Owns |
|---|---|
| `main.py` | Routes, request validation, error handling |
| `auth.py` | PIN hashing (scrypt), signed tokens, login lockout, who may view whom |
| `sessions.py` | Session plan, turn order, delayed recall, end-of-session summary |
| `engine/` | Exercise bank, deterministic scoring, difficulty staircase, speed and consistency |
| `safety.py` | Pattern screen for emergency, self-harm and distress |
| `progress.py` | Per-domain series, weekly and monthly buckets, check-in flags, open alerts |
| `llm/` | Phrases the coach's lines; never scores |
| `speech/` | Speech-to-text and neural voice; optional |
| `db.py` | Schema and sessions |
| `seed.py` | Demo people with simulated history |

## One answer, end to end

```mermaid
sequenceDiagram
    autonumber
    participant App
    participant API as SessionRunner
    participant Safety
    participant Engine
    participant LLM
    participant DB

    App->>API: POST /sessions/{id}/answer (transcript, latency)
    API->>Safety: screen(transcript)
    alt risk found
        Safety-->>API: emergency · self_harm · distress
        API->>DB: pause session, log SafetyEvent
        API-->>App: fixed safety script (911 / 988)
    else no risk
        API->>Engine: score(item, transcript)
        Engine-->>API: accuracy 0–1
        API->>Engine: adapt(level, accuracy, latency)
        Engine-->>API: new level
        API->>DB: save Attempt, DomainLevel
        API->>LLM: phrase(next item, required terms)
        LLM-->>API: coach line, or template on failure
        API-->>App: result + next turn
    end
```

## Data model

```mermaid
erDiagram
    USER ||--o{ TRAINING_SESSION : trains
    USER ||--o{ DOMAIN_LEVEL : "has one per skill"
    USER ||--o{ CARE_LINK : "is linked as patient"
    USER ||--o{ CARE_LINK : "is linked as member"
    TRAINING_SESSION ||--o{ ATTEMPT : contains
    USER ||--o{ SAFETY_EVENT : raises
    USER ||--o{ CARE_NOTE : "is subject of"

    USER {
        int id
        string role "senior | caregiver | provider"
        json settings
    }
    DOMAIN_LEVEL {
        string domain
        int level "1–10"
        int streak
    }
    TRAINING_SESSION {
        string status
        json plan
        datetime started_at
    }
    ATTEMPT {
        string domain
        int level
        text transcript
        float accuracy
        float latency_s
        int level_after
    }
    CARE_LINK {
        int patient_id
        int member_id
        string relationship_label
    }
    SAFETY_EVENT {
        string category
        text transcript
        int acknowledged_by
    }
    CARE_NOTE {
        int patient_id
        int author_id
        text text
    }
```

## Design rules

1. **Code scores, the model talks.** Accuracy comes from deterministic scoring in `engine/`. The LLM only rewords the coach's lines, and any rewording that drops a required word (the list to remember, the numbers in a problem) is discarded for the template.
2. **Safety runs first.** Every answer is screened before it is scored. A match stops the session, returns a fixed script, and raises an alert in the portal. No model output is involved.
3. **Difficulty adapts per skill.** Two strong answers in a row raise that skill's level; one weak answer lowers it. Levels run 1–10.
4. **Providers are optional.** With no keys the API runs fully offline: template phrasing, on-device speech in the app, SQLite.
5. **Access is explicit.** A user sees their own data, plus data of people who linked them through a `CareLink`. Care notes are visible to the care team only.

## Failure behaviour

| Failure | Result |
|---|---|
| LLM error, timeout or dropped facts | Template line; session continues |
| Speech service not configured | Audio upload returns 501; app speaks on-device and accepts typed answers |
| Database unreachable | `/health` fails |
| 5 wrong PINs in 15 minutes | Login returns 429 for that email |
| Unhandled exception | Logged with path; client gets a generic 500 |
| Default secret in prod | API refuses to start |
| Registration without consent | 400 |

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness, database check, active providers |
| POST | `/auth/register` · `/auth/login` | Account with email + PIN; returns token |
| GET · PATCH · DELETE | `/me` | Profile; DELETE erases all of the user's data |
| PATCH | `/me/settings` | Text size, voice speed, profile details, contacts, target date |
| POST | `/sessions` | Start a session; returns the first turn |
| POST | `/sessions/{id}/answer` · `/answer/audio` | Submit a typed or spoken answer |
| POST | `/sessions/{id}/end` | Finish early |
| GET | `/progress` | Own progress, weekly and monthly buckets |
| GET | `/patients` | Linked participants with check-in flags and open alerts |
| POST | `/patients/link` | Link to a participant |
| GET | `/patients/{id}/progress` · `/sessions` | A participant's progress and transcripts |
| GET · POST | `/patients/{id}/notes` | Care team notes |
| POST | `/alerts/{id}/acknowledge` | Mark a safety alert handled |

Interactive docs: `http://localhost:8000/docs`.

## Run

```bash
python -m venv .venv && .venv/bin/pip install -e ".[dev]"
.venv/bin/uvicorn anciana.main:app --reload     # SQLite plus seeded demo accounts (see the root README)
.venv/bin/pytest && .venv/bin/ruff check .
```

Configuration is environment variables or `.env` (see `.env.example`). Azure keys: [docs/SETUP-KEYS.md](../../docs/SETUP-KEYS.md).

## Known limits

| Limit | Next step |
|---|---|
| Login lockout is in process memory | Move to Redis or the database before running more than one instance |
| Tokens are HMAC-signed by the API | Replace with Microsoft Entra External ID |
| Tables are created at startup | Add Alembic migrations before the first schema change in production |
| Azure speech and LLM paths are untested against live services | Run once keys are set |
