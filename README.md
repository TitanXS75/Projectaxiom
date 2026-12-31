<div align="center">

<img src="apps/desktop/assets/icon.png" alt="Axiom Logo" width="108" height="108" />

# Axiom

**Local-First, Air-Gapped Curriculum-Aware Learning & Teaching Platform**

Decoupling academic intelligence from the AI reasoning engine. Teachers package complete university courses into portable `.rssh` bundles that students study offline with local LLMs via Ollama — zero cloud data leaks, zero hallucinations.

<p>
  <a href="https://github.com/TitanXS75/Projectaxiom/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/TitanXS75/Projectaxiom/ci.yml?branch=main&style=flat-square&label=CI&color=30d158" alt="CI Status" />
  </a>
  <a href="https://github.com/TitanXS75/Projectaxiom/releases/latest">
    <img src="https://img.shields.io/github/v/release/TitanXS75/Projectaxiom?style=flat-square&label=Release&color=0071e3" alt="Latest Release" />
  </a>
  <a href="https://projectaxiom.vercel.app/">
    <img src="https://img.shields.io/badge/Web_App-projectaxiom.vercel.app-111111?style=flat-square&logo=vercel&logoColor=white" alt="Live Web App" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-1c1c1e?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/License-MIT-38bdf8?style=flat-square" alt="MIT License" />
</p>

<p>
  <a href="https://projectaxiom.vercel.app/">Live Web App</a>
  &nbsp;&bull;&nbsp;
  <a href="#download-desktop">Download Desktop</a>
  &nbsp;&bull;&nbsp;
  <a href="#architecture">Architecture</a>
  &nbsp;&bull;&nbsp;
  <a href="#quick-start">Quick Start</a>
  &nbsp;&bull;&nbsp;
  <a href="#documentation">Docs</a>
</p>

</div>

---

## Overview

Generic chatbots answer from the open internet and hallucinate outside your exam syllabus. **Axiom** splits the problem into two clean layers:

| Layer | Where It Runs | What It Does |
| :--- | :--- | :--- |
| **Web Portal** | Browser ([projectaxiom.vercel.app](https://projectaxiom.vercel.app/)) | Explore Axiom, sign in / sign up, manage multi-tenant **Institution ERP**, approve teacher/student join requests, and access `/meadmin`. |
| **Desktop App** | Windows, macOS, Linux (Electron) | Run 100% offline **AI Tutor chat**, **OCR image questions**, **adaptive quizzes**, **teach-back grading**, **exam blueprints**, **slide decks**, and `.rssh` import/export. |
| **`.rssh` Archive** | Portable single-file bundle | Relational Syllabus Subject Hub containing `subject.db` (SQLite), dense vector indices (LanceDB), manifest metadata, and SHA-256 integrity checksums. |

---

## Download Desktop

Installers are built automatically for every release via GitHub Actions and always served from the permanent latest links below.

| Operating System | Architecture | Installer | Format |
| :--- | :--- | :--- | :--- |
| **Windows** | x64 (10 / 11) | [![Download Windows Setup](https://img.shields.io/badge/Download-Windows_Setup.exe-0071e3?style=flat-square&logo=windows&logoColor=white)](https://github.com/TitanXS75/Projectaxiom/releases/latest/download/Axiom-Windows-x64-Setup.exe) | NSIS Installer |
| **Windows** | x64 Portable | [![Download Windows Portable](https://img.shields.io/badge/Download-Portable.zip-1c1c1e?style=flat-square&logo=windows&logoColor=white)](https://github.com/TitanXS75/Projectaxiom/releases/latest/download/Axiom-Windows-x64-Portable.zip) | Standalone ZIP |
| **macOS** | Apple Silicon (M1–M4) | [![Download macOS ARM64](https://img.shields.io/badge/Download-macOS_arm64.dmg-0071e3?style=flat-square&logo=apple&logoColor=white)](https://github.com/TitanXS75/Projectaxiom/releases/latest/download/Axiom-macOS-arm64.dmg) | DMG |
| **macOS** | Intel (x64) | [![Download macOS Intel](https://img.shields.io/badge/Download-macOS_x64.dmg-1c1c1e?style=flat-square&logo=apple&logoColor=white)](https://github.com/TitanXS75/Projectaxiom/releases/latest/download/Axiom-macOS-x64.dmg) | DMG |
| **Linux** | x86_64 | [![Download Linux AppImage](https://img.shields.io/badge/Download-Linux_x64.AppImage-0071e3?style=flat-square&logo=linux&logoColor=white)](https://github.com/TitanXS75/Projectaxiom/releases/latest/download/Axiom-Linux-x64.AppImage) | AppImage |
| **Linux** | Debian / Ubuntu | [![Download Linux DEB](https://img.shields.io/badge/Download-Linux_x64.deb-1c1c1e?style=flat-square&logo=ubuntu&logoColor=white)](https://github.com/TitanXS75/Projectaxiom/releases/latest/download/Axiom-Linux-x64.deb) | DEB Package |

<details>
<summary><b>First-launch notes (Windows SmartScreen / macOS Gatekeeper)</b></summary>

- Builds are currently **unsigned** open-source releases.
- **Windows**: If SmartScreen prompts, select **More info** then **Run anyway**.
- **macOS**: Right-click `Axiom.app` and select **Open** on first launch.
- **Local AI prerequisites**: For offline AI chat and RAG inside the desktop app, install **Python 3.11–3.13** and **[Ollama](https://ollama.com)**.

</details>

---

## Architecture

```mermaid
flowchart LR
  subgraph Cloud["Cloud Layer (Optional)"]
    WEB["Web Portal\nprojectaxiom.vercel.app"]
    SB["Supabase\nAuth + Postgres 17 + RLS"]
    WEB <--> SB
  end

  subgraph Author["Teacher Studio (Local)"]
    DOCS["PDF / DOCX / PPTX\nSyllabus & PYQs"]
    INGEST["Ingestion Pipeline\nChunk + Embed"]
    DOCS --> INGEST
  end

  RSSH[".rssh Package\nSQLite + LanceDB\nSHA-256 Verified"]
  INGEST --> RSSH

  subgraph Student["Student Desktop (Offline)"]
    UI["Electron Shell\nReact 19 + Vite"]
    API["FastAPI Daemon\n127.0.0.1:8000"]
    OCR["RapidOCR\nPP-OCRv6 ONNX"]
    LLM["Ollama Local LLM\n(Qwen / Gemma / Llama)"]
    UI <--> API
    API <--> OCR
    API <--> LLM
  end

  RSSH -->|"Double-click / Import"| API
```

- **Strict Air-Gap**: Zero external telemetry in offline mode. Electron spawns FastAPI with a random per-session `AXIOM_LOCAL_API_TOKEN` and `AXIOM_REQUIRE_AUTH=1`.
- **Tamper-Safe `.rssh` Bundles**: SHA-256 checksum verification, Zip-Slip traversal protection, SQLite `PRAGMA quick_check`, and LanceDB vector row checks.
- **Web vs. Desktop Split**: Website visitors can explore freely and sign in online; local AI chat, OCR, and `.rssh` upload prompt them to install the desktop build for their OS.

---

## Workspaces

| Role | Key Capabilities |
| :--- | :--- |
| **Student Workspace** | Grounded AI Tutor chat (SSE streaming) with syllabus citations, offline image-to-text OCR input, adaptive quizzes, Teach-Back evaluation, PYQ trend analysis, and personalized study planner. |
| **Teacher Studio** | Create and update `.rssh` subjects, ingest PDF/DOCX/PPTX/TXT notes, generate Bloom's taxonomy exam blueprints (`.docx` export), synthesize slide decks (`.pptx` export), package verified `.rssh` archives, and review student join requests. |
| **Institution Admin ERP** | Multi-tenant Supabase Postgres portal for admissions, students, faculty, attendance, timetables, exam marks, notices, calendar events, and teacher/student join approvals. |
| **Platform Console (`/meadmin`)** | Super-admin registry for onboarding institutions, issuing hashed single-use invite links (`/invite?token=...`), and auditing institution members. |

---

## Tech Stack

<p>
  <img src="https://img.shields.io/badge/React_19-161618?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite_6-161618?style=flat-square&logo=vite&logoColor=BD34FE" alt="Vite 6" />
  <img src="https://img.shields.io/badge/TypeScript-161618?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-161618?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Electron_33-161618?style=flat-square&logo=electron&logoColor=9FEAF9" alt="Electron 33" />
  <img src="https://img.shields.io/badge/Python_3.13-161618?style=flat-square&logo=python&logoColor=3776AB" alt="Python 3.13" />
  <img src="https://img.shields.io/badge/FastAPI-161618?style=flat-square&logo=fastapi&logoColor=059669" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Ollama-161618?style=flat-square&logo=ollama&logoColor=white" alt="Ollama" />
  <img src="https://img.shields.io/badge/Supabase-161618?style=flat-square&logo=supabase&logoColor=3ECF8E" alt="Supabase" />
</p>

| Layer | Technologies |
| :--- | :--- |
| **Web Frontend** | Vite 6, React 19, TypeScript, Tailwind CSS v4, Motion React, GSAP, Lucide React |
| **Desktop Container** | Electron 33, `electron-builder` (NSIS, ZIP, DMG, AppImage, DEB), native `.rssh` file associations |
| **Local Backend** | Python 3.11–3.13, FastAPI, Pydantic, `aiosqlite`, Uvicorn (SSE streaming) |
| **RAG & Offline OCR** | LanceDB, PyArrow, SQLite FTS5 hybrid retrieval, RapidOCR (PP-OCRv6 ONNX, CPU-friendly) |
| **Local & Hybrid AI** | Ollama (`all-minilm` embeddings + RAM-matched chat model), optional user-supplied Cloud LLM keys |
| **Cloud ERP & Auth** | Supabase Auth, Postgres 17 with RLS & Edge Functions (`accept-institution-invite`), hosted on Vercel |

---

## Project Structure

<details>
<summary><b>Expand monorepo layout</b></summary>

```text
Projectaxiom/
├── apps/
│   ├── web/                # Vite + React 19 SPA (Vercel + Electron web-dist)
│   ├── desktop/            # Electron shell, IPC bridge, FastAPI daemon, installers
│   └── local-api/          # FastAPI backend, LanceDB RAG, RapidOCR, .rssh packager
├── packages/
│   ├── common/             # Shared TypeScript types & schemas
│   └── ui/                 # Shared UI design tokens
├── scripts/
│   ├── build_rssh.py       # Batch CLI compiler & verifier for .rssh archives
│   ├── setup_ollama.ps1    # Checks Ollama and pulls recommended local models
│   └── setup_ocr_models.ps1# Offline OCR model helper
├── supabase/
│   ├── migrations/         # Ordered Postgres migrations (001–012)
│   └── functions/          # Edge Function: accept-institution-invite
├── docs/                   # PRD, Architecture, AI-RAG, Database, API, System Flows
└── .github/workflows/
    ├── ci.yml              # Lint, typecheck, guard tests, FastAPI suites
    └── release-desktop.yml # Cross-platform Windows / macOS / Linux release builder
```

</details>

---

## Quick Start

### 1. Clone & install Node dependencies

```bash
git clone https://github.com/TitanXS75/Projectaxiom.git
cd Projectaxiom
npm install
```

### 2. Configure environment variables

Copy the templates and fill in your Supabase keys only if you want cloud ERP/auth (leave empty for pure local mode):

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env
cp apps/local-api/.env.example apps/local-api/.env
```

### 3. Start the web app

```bash
npm run dev:web
```

Open `http://localhost:7575`.

### 4. Start the local FastAPI backend & Ollama (for AI chat & `.rssh` authoring)

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# Check Ollama and pull embedding + chat models (Windows PowerShell)
.\scripts\setup_ollama.ps1 -Pull

# Run local API server on port 8000
npm run dev:api
```

### 5. Compile a real `.rssh` course package

```bash
python scripts/build_rssh.py --input ./my-course-folder --package-id machine-learning --name "Machine Learning" --verify --install
```

See [run.md](run.md) for the complete setup walkthrough.

---

## Documentation

| Document | Description |
| :--- | :--- |
| [Product Requirements (PRD)](docs/PRD.md) | Vision, Teacher/Student workflows, PYQ analysis, and milestones |
| [System Architecture](docs/ARCHITECTURE.md) | Local-first pipelines, `.rssh` internals, and runtime boundaries |
| [AI & RAG Design](docs/AI-RAG.md) | Chunking, hybrid LanceDB + FTS5 retrieval, and Ollama execution |
| [Database Design](docs/DATABASE.md) | SQLite schema, LanceDB vector layout, and `.rssh` structure |
| [API Reference](docs/API.md) | FastAPI endpoints, SSE chat streaming, OCR, and package import/export |
| [System Flows](docs/SYSTEM_FLOWS.md) | End-to-end sequence diagrams across web, desktop, and backend |
| [Supabase Setup](supabase/README.md) | Multi-tenant migrations `001`–`012`, RLS policies, and Edge Function |
| [Run Guide](run.md) | Step-by-step developer environment and local model setup |

---

## Releases & CI

- **CI (`ci.yml`)**: Runs ESLint, TypeScript typechecking, design/air-gap guard tests, Electron syntax checks, and all FastAPI backend & security test suites on every push and PR.
- **Desktop Releases (`release-desktop.yml`)**: Push a version tag to build all 6 installers across Windows, macOS, and Linux and publish them to GitHub Releases automatically:

```bash
git tag -a v1.0.2 -m "Axiom Desktop v1.0.2"
git push origin v1.0.2
```

---

## Development Team

| Name | Role |
| :--- | :--- |
| **Sarthak Sontakke** | UI/UX & Overall Lead |
| **Rohit Sable** | Backend & AI Architecture |
| **Shubham Gupta** | Backend & RAG Pipeline |
| **Himanshu Kejdiwal** | System Integration & Architecture |

---

<div align="center">

MIT License &bull; Built for private, syllabus-grounded education.

<a href="https://projectaxiom.vercel.app/">Website</a>
&nbsp;&bull;&nbsp;
<a href="https://github.com/TitanXS75/Projectaxiom/releases/latest">Releases</a>
&nbsp;&bull;&nbsp;
<a href="https://github.com/TitanXS75/Projectaxiom/issues">Issues</a>

</div>
