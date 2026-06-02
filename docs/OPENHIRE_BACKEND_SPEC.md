# OpenHire Backend — Complete Specification & Rebuild Blueprint

> **Purpose of this document:** Capture every feature, endpoint, data model, AI flow, and
> deployment detail of the current OpenHire backend so it can be **rebuilt from scratch**
> in a new, clean codebase. Once verified, the old repository can be deleted.
>
> Generated from the existing codebase on the `new-workers` branch.

---

## 0. TL;DR — What This Backend Does

OpenHire is an **AI-powered hiring platform backend** (FastAPI). It provides:

1. **Resume review / ATS scoring** — score a resume against a job description (sync + async).
2. **AI interviews over WebSocket** — adaptive, industry-specific, real-time interview with scoring.
3. **AI interviews over REST** — same idea, request/response instead of WebSocket.
4. **Conversational chat** — general LLM chat endpoint.
5. **Job management** — full CRUD for job postings + shareable short links.
6. **User management** — create recruiters / candidates.
7. **Health & metrics** endpoints.
8. **(Prototype, not yet in the web backend)** A terminal interview with **aptitude testing**
   + technical interview — see §10. This is the main new idea to carry into the rewrite.

**LLM:** Google Gemini (`gemini-2.5-flash-lite` mostly) via LangChain + LangGraph.
**DB:** Supabase (Postgres). **Deploy:** Heroku (gunicorn + uvicorn workers) / Docker.

---

## 1. Tech Stack

| Concern | Choice |
|---|---|
| Web framework | FastAPI `0.116.1` |
| ASGI server | uvicorn `0.35.0` (dev), gunicorn `23.0.0` + `uvicorn.workers.UvicornWorker` (prod) |
| Validation | pydantic `2.11.7` |
| LLM SDKs | `google-generativeai 0.8.5`, `langchain 0.3.26`, `langchain-core 0.3.69`, `langchain-google-genai 2.0.10`, `langgraph 0.5.3` |
| Database / Auth | Supabase (community `supabase-py`, pinned to a git commit) |
| File parsing | `PyPDF2 3.0.1` (PDF), `python-docx 1.2.0` (DOCX), `chardet 5.2.0` (encoding) |
| HTTP/async | `httpx 0.28.1`, `websockets 15.0.1`, `requests 2.32.4` |
| Misc | `numpy 2.3.2`, `psutil 7.0.0` (metrics), `PyYAML`, `python-dotenv`, `python-multipart` |
| Optional/declared | Tavily, HuggingFace, LangSmith tracing (env keys present; LangSmith tracing OFF) |

**Models used in code:**
- `gemini-2.5-flash-lite` — resume ATS analysis, chat, terminal interview, most paths.
- Interview service (`services/ai_service.py`) uses Gemini via `langchain-google-genai` for
  question generation + assessment (structured output).

---

## 2. High-Level Architecture

```
Client (web frontend / WS client)
  │
  ├── REST ────────────────► FastAPI (main.py)
  │                              ├── routes/resume_review.py   → services/ats_resume_review.py (LangGraph)
  │                              │        └── async path → job_manager.py + background_processor.py (threaded queue)
  │                              ├── routes/simple_interview.py (self-contained REST interview)
  │                              ├── routes/chat.py            → services/chat.py (LangGraph)
  │                              ├── routes/job.py             → Supabase
  │                              ├── routes/user.py            → Supabase
  │                              └── routes/test.py            (debug mirrors)
  │
  └── WebSocket ──────────► /interview/{application_id}
                               └── routes/ai_websocket_route.py → services/ai_service.py (LangGraph, HITL)
                                        └── Supabase (interviews, interview_artifacts)
```

**Key idea:** Each AI capability is a LangGraph workflow. Supabase is the single source of truth
for jobs, applications, resumes, interviews, and artifacts.

---

## 3. Environment Variables

> ⚠️ **SECURITY:** The existing `.env` contains **live secrets in plaintext**
> (Google/Gemini API key, HuggingFace token, LangSmith key, Supabase URL + anon key,
> Supabase DB password, Tavily key). **Rotate ALL of these before/when deleting the old repo.**
> Do **not** copy the values into the new repo — generate fresh credentials.

Variable names the code reads:

| Variable | Used by | Required |
|---|---|---|
| `GOOGLE_API_KEY` | LangChain Gemini | yes |
| `GEMINI_API_KEY` | `terminal_interview.py` (and some paths) | yes |
| `SUPABASE_URL` | `supabase_client.py` | yes |
| `SUPABASE_KEY` | `supabase_client.py` (anon key) | yes |
| `DATABASE_PASSWORD` | (declared; direct DB) | optional |
| `LANGCHAIN_TRACING_V2` | LangSmith on/off (currently `false`) | optional |
| `LANGCHAIN_PROJECT`, `LANGSMITH_ENDPOINT`, `LANGSMITH_API_KEY` | LangSmith tracing | optional |
| `HUGGINGFACEHUB_ACCESS_TOKEN` / `HUGGINGFACEHUB_API_TOKEN` | declared, not core | optional |
| `TAVILY_API_KEY` | declared, not core | optional |
| `PORT` | server bind port (Heroku) | provided by platform |

**Rewrite recommendation:** fail loudly if `SUPABASE_URL`/`SUPABASE_KEY`/`GOOGLE_API_KEY`
are missing. The current code silently falls back to `https://placeholder.supabase.co` /
`placeholder_key`, which hides misconfiguration.

---

## 4. Database Schema (Supabase / Postgres)

Tables inferred from `models/supabase_models.py` and DB access in the services.

### `users`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `email` | text | unique |
| `role` | text | `'recruiter'` or `'candidate'` |
| `name` | text | nullable |
| `created_at` | timestamp | |

### `jobs`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `recruiter_id` | uuid FK → users | |
| `title` | text | |
| `company_name` | text | nullable |
| `description` / `job_description` | jsonb | flexible: `requirements`, `benefits`, `experience`, … |
| `location` | text | |
| `salary` | text | |
| `skills` | text | comma-separated |
| `job_type` | text | full-time / part-time / contract |
| `end_date` | timestamp | application cutoff |
| `interview_duration` | int | **required**, minutes |
| `status` | text | `draft` / `active` / `closed` (default `active`) |
| `created_at`, `updated_at` | timestamp | |
| `job_link` | text | short code, e.g. `/j/abc123` |

### `user_resume`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `application_id` | uuid FK → applications | |
| `file_path` | text | storage path |
| `score` | float | ATS score |
| `scoring_details` | jsonb | full breakdown |
| `created_at` | timestamp | |

### `applications`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `job_id` | uuid FK → jobs | |
| `candidate_id` | uuid FK → users | |
| `resume_url` | uuid | ref to `user_resume` |
| `status` | text | `applied` / `interviewed` / `rejected` / … |
| `interview_artifact_id` | text | comma-separated artifact ids |
| `created_at` | timestamp | |

### `interviews`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `application_id` | uuid FK → applications | |
| `start_time`, `end_time` | timestamp | |
| `ai_summary` | text | |
| `confidence` | int | |
| `knowledge_score` | int | |
| `result` | text | qualified / not qualified |
| `created_at` | timestamp | |

### `interview_artifacts`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `interview_id` | uuid FK → interviews | |
| `conversation` | jsonb | full Q&A transcript |
| `image_url` | text | screenshots (proctoring, future) |
| `timestamp` | timestamp | |
| `detailed_score` | jsonb | competency breakdown |
| `overall_score` | float | |
| `overall_feedback` | text | |
| `status` | text | |

---

## 5. API Reference (all endpoints)

Base prefixes (from `main.py`):
- `resume_review`, `chat`, `job`, `user` routers mounted at root (no prefix).
- `test` router at `/test`.
- `ai_websocket_route` router at `/interview`.

### 5.1 Root / discovery
| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Welcome + full self-describing route catalog (examples for every endpoint). |
| GET | `/health` | Simple `{status, timestamp}` for load balancers. |
| GET | `/api/health` | Interview service health (active connections, memory, CPU, AI availability). |
| GET | `/api/interview/metrics` | Connection + performance metrics. |
| GET | `/test_websocket` | WS info / feature summary. |
| GET | `/frontend_integration_test.html`, `/interview_test.html` | Serve static test pages (files may not exist). |

### 5.2 Resume Review — `routes/resume_review.py` + `main.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/review-resume` | **Sync** ATS analysis. Accepts form field `resume`, file upload (PDF/DOCX/TXT), JSON, or raw text. Optional `job_id` / `application_id` / `candidate_id` / `job_description`. Returns score + dimension breakdown + pros/cons. |
| POST | `/review-resume-async` | **Async** submit; returns `job_id` immediately (queued). |
| GET | `/review-resume-async/status/{job_id}` | Poll job status + progress (0-100) + result when done. |
| GET | `/review-resume-async/stats` | Job stats by status + processor stats. |
| GET | `/review-resume-async/db-test` | Verify Supabase connectivity. |
| GET | `/review-resume-async/debug/{job_id}` | Debug job + system state. |
| POST | `/review-resume-async/test` | Create a canned test job. |
| GET | `/job-status/{job_id}`, `/job-results/{job_id}`, `/processor-stats`, `/health` | Variants exposed by the router. |

**Input handling (carry over):** sniff file type by extension, decode PDF via PyPDF2,
DOCX via python-docx, else try encodings `utf-8, utf-16, latin-1, cp1252, ascii`.
Reject text < 10 chars. Allowed upload types: `.pdf, .txt, .doc, .docx`.

**Resume flow with DB linking:** if `application_id` given → look up `job_id` + `candidate_id`
from `applications`. Else require `job_id`. Persist score + `scoring_details` to `user_resume`.

### 5.3 AI Interview — WebSocket — `routes/ai_websocket_route.py` → `services/ai_service.py`
| Method | Path | Purpose |
|---|---|---|
| WS | `/interview/{application_id}` | Main real-time interview. |
| GET | `/interview/health`, `/interview/metrics` | Router-level health/metrics. |

**WS client → server message types:** `start_interview`, `submit_answer`,
`pause_interview`, `resume_interview`, `get_status`, `ping`.

**WS server → client message types:** `new_question` (with `question_number`, `question_type`,
`is_followup`, `time_remaining`, `progress`), `progress_update`, `time_warning`,
`interview_complete` / `results`, `error`, `pong`.

**Connection management:** rate limiting, heartbeat ping/pong, session persistence,
inactive-session cleanup, graceful shutdown, psutil-based health.

### 5.4 AI Interview — REST — `routes/simple_interview.py` (mounted at `/interview`)
| Method | Path | Purpose |
|---|---|---|
| POST | `/interview/start-interview` | Start session from `application_id` + `interview_duration`. Returns first question, detected industry, planned question count. |
| POST | `/interview/submit-answer` | Submit `{session_id, answer, question_number}`. Returns next question, engagement + answer-quality scores, progress, time remaining, `needs_clarification`. |
| POST | `/interview/get-assessment` | Final comprehensive assessment (universal + industry competencies, overall score, recommendation, confidence). |
| GET | `/interview/session/{session_id}/status` | Progress / timing / status. |
| DELETE | `/interview/session/{session_id}` | Cleanup session. |
| GET | `/interview/info` | Capabilities + supported industries + active session count. |

> ⚠️ **Sessions are stored in an in-memory dict (`active_sessions`).** They are lost on
> restart and **not shared across gunicorn workers** (prod runs 3). REST interviews
> break under multi-worker load. **Rewrite must persist sessions** (DB or Redis).

### 5.5 Chat — `routes/chat.py` → `services/chat.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/chat` | LLM chat. Body `{user_input, messages[]}` where messages are `{type: system/human/ai, content}`. Returns `{response, sentiment, messages[]}`. `sentiment` defaults to `"continue"`. |

### 5.6 Jobs — `routes/job.py`
| Method | Path | Purpose |
|---|---|---|
| GET | `/jobs` | List with filters: `recruiter_id, job_type, title, company_name, location, status, include_drafts, sort_by, sort_order`. Drafts excluded unless `include_drafts=true`. |
| POST | `/jobs` | Create (recruiter only). `interview_duration` required. Auto timestamps + `job_link`. |
| GET | `/jobs/{job_id}` | Get by UUID. |
| PUT | `/jobs/{job_id}` | Update (recruiter who owns it). Partial updates; bumps `updated_at`. |
| DELETE | `/jobs/{job_id}` | Delete (owner only; `recruiter_id` query param for authz). |
| GET | `/j/{short_code}` | Get by short link code. |

### 5.7 Users — `routes/user.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/users` | Create user. `role` ∈ {`recruiter`, `candidate`}; email unique. |

### 5.8 Test / debug — `routes/test.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/test/test-chat` | Chat mirror for debugging. |
| WS | `/test/ws/test-chat` | WebSocket chat mirror. |

**Rewrite:** drop these or guard behind a debug flag.

---

## 6. AI Engine — Resume ATS Scoring (`services/ats_resume_review.py`)

LangGraph: `START → concurrent_analysis → END`.

**Why "concurrent" not parallel-nodes:** runs two LLM calls in **threads** (not LangGraph
parallel nodes, not asyncio) to dodge state conflicts + event-loop issues, while staying
under Heroku's request timeout. There is also a single-pass `analyze_resume` path.

**9-dimension scoring framework (0-100 each, weighted sum = overall):**

| Dimension | Weight |
|---|---|
| `skill_match` | 30% |
| `experience_fit` | 15% |
| `impact_outcomes` | 15% |
| `role_alignment` | 10% |
| `project_tech_depth` | 10% |
| `career_trajectory` | 7% |
| `communication_clarity` | 5% |
| `certs_education` | 5% |
| `extras` | 3% |

**Output model (`ATSAnalysisResult`):** `overall_score`, `passed_hard_filters`,
`dimension_breakdown` (per-dim `{score, weight, evidence[]}`), `hard_filter_failures[]`,
`risk_flags[]`, `confidence` (0-1). Ignores personal/demographic info.

**Resilience:** LLM connection tested on import; structured-output via
`with_structured_output`; fallback analysis (`overall_score 50`, low confidence,
risk flag) when the LLM returns None / invalid / errors. Per-LLM timeouts (10s / 15s),
`max_retries` 2-3, low temperature (0.1) for consistency.

---

## 7. AI Engine — Adaptive Interview (`services/ai_service.py`, ~3,400 lines)

The core of the WebSocket interview. LangGraph **human-in-the-loop** workflow.

**Graph nodes:**
```
START → setup_interview → generate_question → wait_for_human → process_answer
        ↘ (conditional edges) ↗
        → final_assessment → END
```
Conditional edges route between asking another question, clarification, bonus questions,
or moving to final assessment. Compiled with an interrupt for human input.

**`InterviewState` (TypedDict) — key fields:**
- Identity: `session_id`, `interview_id`, `application_id`, `candidate_name`,
  `job_data`, `resume_data`, `detected_industry`.
- Planning (serializable blobs): `time_plan_data`, `question_tracker_data`,
  `timer_data`, `memory_system_data`.
- HITL: `current_question`, `waiting_for_human`, `human_input`, `question_context`.
- Flow counters: `total_questions_asked`, `follow_ups`, `clarification_requests`,
  `needs_clarification`, `bonus_questions_asked`.
- Conversation: `chat_history[]`, `conversation_flow[]`, `progressive_engagement[]`,
  `ice_breaker_used`, `question_types_used[]`.
- Control: `control_signal` ∈ {continue, pause, end, timeout, recursion_limit,
  completed, waiting_for_human}, `completed`, `recursion_count`, `force_completion`.

**Supporting components (classes in the same file):**
- `TimeBasedQuestionPlan` — allocate questions to available time.
- `QuestionTracker` — track types/rotation (icebreaker, resume, scenario, clarification, bonus).
- `AdvancedMemorySystem` — conversation history, per-answer quality (0-10), engagement,
  clarification detection, topic coverage, serialize/deserialize.
- `IndustryCompetencyAnalyzer` — detect industry + score industry competencies.
- `AdaptiveInterviewTimer` (+ `create_timer_data`) — duration, warnings at 2 min / 1 min, auto-complete.
- `DatabaseManager` — persist interview + artifacts to Supabase (single save at completion).

**Question types:** icebreaker, resume-based, scenario, clarification, bonus (hidden, used
when ahead of schedule). Default/fallback questions when the LLM fails.

**Supported industries (auto-detected from job title + description):**
IT, BFSI, Healthcare, Education, Sales, Government. Each has its own competency set, e.g.:
- IT: technical proficiency, system thinking, analytical skills, project understanding, learning ability.
- BFSI: financial knowledge, attention to detail, risk awareness, problem-solving, decision-making.
- (Healthcare, Education, Sales, Government similarly — see `IndustryCompetencyAnalyzer`.)

**Assessment output (`ComprehensiveIndustryAssessment`):**
- Universal scores (0-100): communication, problem-solving, leadership potential,
  adaptability, teamwork, cultural fit.
- Industry-specific competency scores (0-100).
- `overall_score`, `technical_score`, `final_recommendation`
  (hire / strong_hire / no_hire / further_assessment), `confidence_level`,
  `interview_quality_score`.
- Feedback sections for recruiters vs candidates + industry-specific feedback.

### 7.1 Interview Quality & Penalty System (newest feature — commit `01f5d01`)

Prevents inflated scores for low-quality / incomplete interviews. Integrated in
`final_assessment_node`. Full spec in `QUALITY_ASSESSMENT_SYSTEM.md`. Summary:

**Models:** `InterviewQualityMetrics`, `QualityPenalties`, `QualityAssessment`.

**Completion penalties:** 90-100% → 0; 75-89% → −5/−10; 60-74% → −15/−25;
40-59% → −30/−40; <40% → −45/−60 + `INCOMPLETE_INTERVIEW`.

**Vagueness penalties (per competency):** 20-30% vague → −5/−10; 30-50% → −15/−25;
50-70% → −30/−45; 70%+ → −50/−70 + `INSUFFICIENT_SPECIFICITY`.

**Clarification penalties:** 1st vague → −10/−15; 2nd → −20/−30 + `PERSISTENT_VAGUENESS`;
3rd → −40/−50 + `CHRONIC_VAGUENESS`.

**Quality gates:** <50% completion ⇒ no competency may exceed 60; 70%+ vague ⇒ affected
competencies capped at 50; scores >80 require ≥2 specific examples, etc.

> **Verify in rewrite:** confirm penalties actually fire on the live WebSocket path
> (the doc claims integration; worth an end-to-end test).

---

## 8. AI Engine — Chat (`services/chat.py`)

LangGraph: `START → process_chat → END`. `ChatState = {messages, user_input, sentiment}`.
Uses `gemini-2.5-flash-lite`. Returns assistant response + `sentiment` (default `"continue"`)
+ updated message history. `services/test.py` is the same but prefixes `[TEST]`.

---

## 9. Async Job Processing (`job_manager.py` + `background_processor.py`)

For non-blocking resume analysis (avoids Heroku request timeouts).

- **`JobManager`** — thread-safe job registry. `JobStatus` enum
  (`pending/processing/completed/failed`), `Job` dataclass, progress %, DB persistence,
  `create_job`, `get_job_status`, `get_stats`.
- **`background_processor.py`** — `ResumeAnalysisWorker`: queue + worker threads, picks up
  jobs, runs the ATS LangGraph (`ats_resume_review.app`), writes results back, updates status.
  `start_background_processor()` is called at app startup in `main.py`.
- **API response models** (`models/job.py`): `JobStatusEnum`, `JobSubmissionResponse`,
  `JobStatusResponse` (incl. `progress`, `result`, `error`), `JobStatsResponse`, `ErrorResponse`.

> **Rewrite note:** in-process threaded queue does not survive restarts and is per-dyno.
> Consider a real queue (Redis/RQ, Celery, or Supabase-backed job table polled by a worker)
> if durability matters.

---

## 10. Aptitude + Technical Interview Prototype (`terminal_interview.py`)

> **This is the main new capability not yet in the web backend.** Currently a **terminal CLI**
> (uses `input()` / `clear_screen()`), so it cannot be driven by the frontend as-is. The
> rewrite should port this flow to an API (REST or WS).

**LangGraph flow:**
```
START → introduction → aptitude → technical → assessment → END
```

**Nodes:**
- `introduction_node` — collect candidate name, pick one of 5 job roles.
- `aptitude_test_node` — MCQ test, categories: **logical, quantitative, verbal**;
  difficulties easy/medium/hard. Generated by `AptitudeTestGenerator`.
- `technical_interview_node` — job-specific technical Q&A, evaluated per answer
  (`expected_points`), generated by `TechnicalInterviewGenerator`.
- `final_assessment_node` — score + recommendation + LLM feedback, saves JSON.

**Models:** `AptitudeQuestion {question, options[4], correct_answer(idx), category, difficulty}`,
`TechnicalQuestion {question, category, expected_points[]}`.

**Scoring (carry this into the product):**
```
final_score = aptitude_score * 0.30 + technical_score * 0.70   (int)
```
Recommendation bands: ≥80 Strong Hire · ≥70 Hire · ≥60 Maybe · else Not Recommended.

**Output:** `interview_results_<name>_<timestamp>.json`
`{candidate_name, job_title, aptitude_score, technical_score, final_score, recommendation, feedback, timestamp}`.
LLM: `gemini-2.5-flash-lite`, temp 0.7.

**Sample output:** see `interview_results_anand_20251129_204932.json` (Data Analyst, final 37, Not Recommended).

---

## 11. Deployment

**Procfile (Heroku):**
```
web: gunicorn main:app --bind 0.0.0.0:$PORT -w 3 --timeout 600 \
     --max-requests 100 --max-requests-jitter 10 -k uvicorn.workers.UvicornWorker
```
- 3 workers, 600s timeout (long because some AI calls are slow), worker recycling every
  ~100 requests.

**Dockerfile / docker-compose.yaml** present for containerized runs.

**CORS:** `allow_origins=["*"]`, `allow_credentials=False`, methods GET/POST/PUT/DELETE/OPTIONS.
**TrustedHost:** `allowed_hosts=["*"]`. Static files mounted at `/static`.

**Run locally:**
```
python -m venv .venv && source .venv/bin/activate   # (Windows: .venv\Scripts\activate)
pip install -r requirements.txt
uvicorn main:app --reload
```

---

## 12. Known Issues / Tech Debt (fix in the rewrite)

| # | Issue | Location | Action |
|---|---|---|---|
| 1 | Aptitude flow is terminal-only | `terminal_interview.py` | Port to API; remove `input()`/screen clearing. |
| 2 | REST interview sessions in-memory, per-worker | `routes/simple_interview.py` (`active_sessions`) | Persist to DB/Redis. |
| 3 | Silent placeholder Supabase config | `supabase_client.py:10-14`, `simple_interview.py:44-45` | Fail loudly on missing env. |
| 4 | **Live secrets in `.env`** | `.env` | Rotate all keys; never commit; use secret manager. |
| 5 | Dead code (no imports anywhere) | `ai_stuff/` (entire dir), `services/interview_no_ws.py` | Do not port; delete. |
| 6 | Heavy copy-paste duplication | `simple_interview.py` copies models/memory/industry/db from `interview_no_ws.py`; `ai_stuff/service.py` ≈ `adaptive_interview_v2_full.py` | Single shared module in rewrite. |
| 7 | Empty stub files | `prompts/generator.py`, `practice.py`, `cleanup.sh`, `CLEANUP_ANALYSIS.md` (all 0 bytes) | Drop. |
| 8 | Debug mirror endpoints in prod | `routes/test.py`, `services/test.py` | Remove or gate behind debug flag. |
| 9 | No transaction/rollback on multi-step writes | resume async + interview completion | Wrap saves; handle partial failure. |
| 10 | Quality penalties integration unverified on live WS path | `services/ai_service.py` | Add end-to-end test. |
| 11 | No auth/authz beyond `recruiter_id` query param | jobs/users | Add real auth (JWT / Supabase auth). |
| 12 | Incomplete WebSocket handler | `ai_stuff/websocket_handler.py` (cut off) | Irrelevant (dead) — ignore. |

---

## 13. Suggested Module Layout for the New Backend

```
app/
  main.py                 # FastAPI app, middleware, router registration, startup
  config.py               # env loading + hard validation (fail loud)
  db/
    client.py             # Supabase client
    models.py             # pydantic models for tables (§4)
  api/
    resume.py             # sync + async resume endpoints
    interview_ws.py       # WebSocket interview
    interview_rest.py     # REST interview (with persisted sessions)
    aptitude.py           # NEW: aptitude + technical interview as API (from §10)
    chat.py
    jobs.py
    users.py
    health.py
  services/
    ats/                  # 9-dimension ATS scoring (LangGraph)
    interview/            # ONE shared adaptive-interview engine
      state.py            # InterviewState
      graph.py            # nodes + edges
      memory.py           # AdvancedMemorySystem
      industry.py         # IndustryCompetencyAnalyzer (+ 6 industry configs)
      timer.py            # AdaptiveInterviewTimer + time plan
      quality.py          # quality metrics + penalty system (§7.1)
      assessment.py       # comprehensive assessment models + generation
    aptitude/             # AptitudeTestGenerator + TechnicalInterviewGenerator (§10)
    chat/
  workers/
    job_queue.py          # durable async job processing (replaces in-process threads)
  prompts/                # actual prompt templates (the old generator.py was empty)
```

**Decisions to make before building:**
1. **Auth** — adopt Supabase Auth / JWT instead of trusting `recruiter_id` from the client.
2. **One interview engine** — unify WS + REST + aptitude on a single graph; the current
   three near-duplicates are the biggest source of bugs.
3. **Durable jobs & sessions** — DB/Redis, not in-process memory, so it survives 3 workers + restarts.
4. **Model strategy** — keep `gemini-2.5-flash-lite` for cost/latency; consider a stronger
   model for final assessment only.
5. **Aptitude as a first-class product feature** — this is the clearest net-new value over the old build.

---

## 14. Endpoint Quick-Reference (one-liners)

```
GET    /                                  API catalog
GET    /health                            LB health
GET    /api/health                        interview service health
GET    /api/interview/metrics             metrics
POST   /review-resume                     sync ATS scoring
POST   /review-resume-async               async ATS submit → job_id
GET    /review-resume-async/status/{id}   poll async job
GET    /review-resume-async/stats         job stats
GET    /job-status/{id} | /job-results/{id} | /processor-stats   async variants
WS     /interview/{application_id}        real-time adaptive interview
GET    /interview/health | /interview/metrics
POST   /interview/start-interview         REST interview start
POST   /interview/submit-answer           REST next question
POST   /interview/get-assessment          REST final assessment
GET    /interview/session/{id}/status     REST session status
DELETE /interview/session/{id}            REST end session
GET    /interview/info                    capabilities
POST   /chat                              LLM chat
GET    /jobs | POST /jobs                 list / create jobs
GET|PUT|DELETE /jobs/{id}                 job by id
GET    /j/{short_code}                    job by short link
POST   /users                             create user
POST   /test/test-chat | WS /test/ws/test-chat   debug mirrors (drop)
```

---

*End of specification. This document is sufficient to rebuild the backend without the old
source. Before deleting the old repo: (1) rotate every credential in `.env`, (2) confirm the
new build covers §5 endpoints + §7 quality system, (3) carry forward the §10 aptitude flow.*
