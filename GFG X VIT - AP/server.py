"""
GFG × VIT-AP Student Chapter — Winter / Christmas Edition Backend
Stack: Starlette + Uvicorn + SQLite (zero extra dependencies beyond pre-installed packages).
Run: python server.py
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import uvicorn
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
PUBLIC_DIR = BASE_DIR / "public"
DB_PATH = DATA_DIR / "gfg_vitap.db"

# Admin console passcode (override with GFG_ADMIN_PASS env var in production)
ADMIN_PASS = os.environ.get("GFG_ADMIN_PASS", "gfg-winter-2026")
ADMIN_TOKENS: set[str] = set()

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def get_conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                subtitle TEXT NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                date_label TEXT NOT NULL,
                month_short TEXT NOT NULL,
                day_num TEXT NOT NULL,
                venue TEXT NOT NULL,
                capacity INTEGER NOT NULL DEFAULT 150,
                image TEXT NOT NULL,
                featured INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'upcoming',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS registrations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER NOT NULL,
                full_name TEXT NOT NULL,
                reg_no TEXT NOT NULL,
                email TEXT NOT NULL,
                branch TEXT NOT NULL,
                year TEXT NOT NULL,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                UNIQUE(event_id, email),
                FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS team_members (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                department TEXT NOT NULL,
                is_lead INTEGER NOT NULL DEFAULT 0,
                email TEXT DEFAULT '',
                photo TEXT DEFAULT '',
                linkedin TEXT DEFAULT '',
                github TEXT DEFAULT '',
                instagram TEXT DEFAULT '',
                bio TEXT DEFAULT '',
                skills TEXT DEFAULT '[]',
                contributions INTEGER NOT NULL DEFAULT 0,
                projects INTEGER NOT NULL DEFAULT 0,
                experience_months INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS roles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                department TEXT NOT NULL,
                summary TEXT NOT NULL,
                tags TEXT NOT NULL DEFAULT '[]',
                openings INTEGER NOT NULL DEFAULT 2,
                is_open INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS applications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role_id INTEGER,
                full_name TEXT NOT NULL,
                reg_no TEXT NOT NULL,
                email TEXT NOT NULL,
                department TEXT NOT NULL,
                portfolio TEXT DEFAULT '',
                pitch TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY(role_id) REFERENCES roles(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS contacts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT DEFAULT '',
                department_type TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS newsletter (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS metrics (
                key TEXT PRIMARY KEY,
                value INTEGER NOT NULL DEFAULT 0
            );
            """
        )
        seed_if_empty(conn)


def clean_url(url: str) -> str:
    url = (url or "").strip()
    if not url:
        return ""
    if url.startswith(("http://", "https://")):
        return url
    return "https://" + url


def seed_if_empty(conn: sqlite3.Connection) -> None:
    # Seed Santa landings & page counter
    conn.execute(
        "INSERT OR IGNORE INTO metrics(key, value) VALUES ('santa_landings', 148)"
    )

    if conn.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0:
        events = [
            (
                "santas-winter-geekathon",
                "Santa's Winter Geekathon",
                "24-Hour Festive Build Sprint",
                "Our signature Christmas edition hackathon at VIT-AP. Ship AI, WebGL, Systems, or Civic-Tech builds through the snowy night with mentorship, cocoa bars, swag drops, and prizes for the sharpest engineering craft.",
                "Hackathon",
                "Dec 27 – 28, 2026",
                "DEC",
                "27",
                "AB-2 Innovation Auditorium",
                220,
                "/assets/gallery/home-1.jpg",
                1,
                "upcoming",
            ),
            (
                "geeks-placement-assessment",
                "Geeks Placement Assessment Test",
                "Mock OA & Live Editorial",
                "Benchmark your DSA, CS fundamentals, and timed problem-solving against real product-company assessments. Includes a post-contest walkthrough by placed seniors and personalized roadmap sheets.",
                "Contest",
                "Oct 8",
                "OCT",
                "08",
                "CB-G09 Computer Lab",
                180,
                "/assets/gallery/1.jpg",
                0,
                "upcoming",
            ),
            (
                "roadmap-to-dsa-webinar",
                "Roadmap to DSA Webinar",
                "Zero-to-Hero Interview Prep",
                "A structured deep dive into arrays, graphs, dynamic programming, and daily consistency rituals—tailored around the GeeksforGeeks 100 Days of DSA challenge for VIT-AP students.",
                "Workshop",
                "Aug 12",
                "AUG",
                "12",
                "Newton Hall & Online",
                260,
                "/assets/gallery/2.jpg",
                0,
                "upcoming",
            ),
            (
                "neel-shah-session",
                "Neel Shah Keynote Session",
                "Industry Engineering Fireside",
                "An interactive keynote and Q&A unpacking scalable backend design, open-source portfolios, and breaking into high-bar software engineering roles straight out of college.",
                "Keynote",
                "Oct 27",
                "OCT",
                "27",
                "AB-1 Seminar Hall",
                200,
                "/assets/gallery/3.jpg",
                0,
                "upcoming",
            ),
            (
                "freshmen-induction",
                "Freshmen Induction",
                "Welcome to the Chapter",
                "Meet the leads, discover every wing of GeeksforGeeks VIT-AP, join study pods, and claim your starter kit of curated coding tracks, Discord channels, and campus events.",
                "Community",
                "Sep 28",
                "SEP",
                "28",
                "Central Block Amphitheatre",
                300,
                "/assets/gallery/4.jpg",
                0,
                "upcoming",
            ),
            (
                "hacktoberfest-00001",
                "Hacktoberfest 00001",
                "Open-Source PR Sprint",
                "From your very first git fork to merged pull requests. Collaborate on real GFGVITAP repositories, review peers' code, and earn contributor badges during our annual open-source kickoff.",
                "Open Source",
                "Jul 21",
                "JUL",
                "21",
                "Innovation Hub Studio",
                160,
                "/assets/gallery/5.jpg",
                0,
                "past",
            ),
        ]
        conn.executemany(
            """
            INSERT INTO events (
                slug, title, subtitle, description, category,
                date_label, month_short, day_num, venue, capacity,
                image, featured, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [(*e, now_iso()) for e in events],
        )

    if conn.execute("SELECT COUNT(*) FROM team_members").fetchone()[0] == 0:
        members = [
            # Leadership & Core Leads
            (
                "Mehenaaz Shaik", "Technology Lead", "Technology", 1, "",
                "/assets/team/mine - Shaik Mehenaaz.png", "", "", "",
                "Leading the engineering wing of GFG VIT-AP—architecting chapter platforms, technical workshops, and peer coding initiatives.",
                ["Full Stack", "Systems", "Leadership", "DSA"], 12, 6, 18,
            ),
            (
                "Kashish Goel", "Technology Co-Lead", "Technology", 1, "",
                "/assets/team/Screenshot 2023-09-23 215915 - KASHISH 22BCE8559.png", "", "", "",
                "Driving hands-on web development, open-source mentoring, and collaborative build nights across the student chapter.",
                ["Frontend", "Open Source", "Python", "Mentoring"], 9, 5, 14,
            ),
            (
                "Ketaki Jain", "Content Co-Lead", "Content", 1, "",
                "/assets/team/IMG_20231107_220719 - KETAKI JAIN 22BCE8308.jpg", "", "", "",
                "Shaping editorial voice, technical newsletters, and crisp problem-solving explainers for the VIT-AP developer community.",
                ["Technical Writing", "Editorial", "Storytelling", "Research"], 8, 4, 12,
            ),
            # Design Development (real CSV data)
            (
                "Rishika Ghosh", "Designer", "Design", 0, "rishikaghosh04@gmail.com",
                "/assets/team/Rishika Ghosh.jpg",
                "https://www.linkedin.com/in/rishika-ghosh-7345a4293?trk=contact-info",
                "https://github.com/WiseOwl04",
                "https://instagram.com/wise.owl04",
                "From Kolkata, blending C/C++ and Python fluency with illustration, visual detail, and creative problem solving. Loves trekking, baking, ukulele, and table tennis.",
                ["C", "C++", "Python", "Visual Design", "Event Thinking"], 14, 8, 6,
            ),
            (
                "Praneetha Eati", "Designer", "Design", 0, "praneeta.22bce20164@vitapstudent.ac.in",
                "/assets/team/Praneetha Eati.jpg",
                "https://www.linkedin.com/in/praneeta-eati-778463288",
                "https://github.com/praneetaeati",
                "https://instagram.com/praneeta_eati",
                "CSE sophomore from Vizag crafting posters, brand logos, and responsive web interfaces while balancing Python, Java, and sketching.",
                ["Graphic Design", "Video Editing", "Web Dev", "Python", "Java"], 5, 6, 11,
            ),
            (
                "Harshangi Jindal", "Designer", "Design", 0, "harshangi.22bce7505@vitapstudent.ac.in",
                "/assets/team/Harshangi Jindal.jpg",
                "https://www.linkedin.com/in/harshangi-jindal-34594224a",
                "https://github.com/Harshangi56",
                "https://instagram.com/harshangijindal_563_",
                "UI/UX enthusiast from Ludhiana combining Java and Python foundations with mandala art, theatre, and crisp interface craft.",
                ["UI/UX", "Java", "Python", "Art Direction"], 1, 1, 3,
            ),
            (
                "Souptik Saha", "Designer", "Design", 0, "souptik.22bce9012@vitapstudent.ac.in",
                "/assets/team/Souptik Saha.jpg",
                "https://www.linkedin.com/in/souptik-saha-60433b251/",
                "https://github.com/CosmicSoup",
                "https://www.instagram.com/cosmic_soup_sh_002/",
                "Focused builder who breaks ambitious design and video editing tasks into tight sprints with relentless consistency.",
                ["Video Editing", "Design Systems", "Sprint Execution"], 1, 1, 2,
            ),
            (
                "Anurag Siliveri", "Designer", "Design", 0, "anuragsiliveri@gmail.com",
                "/assets/team/Anurag Siliveri.jpg",
                "https://www.linkedin.com/in/anurag-siliveri-491357272",
                "https://github.com/Anuragsiliveri",
                "https://instagram.com/anuragsiliveri_001",
                "Visual storyteller specializing in photography, video editing, and sharp visual framing for campus tech showcases.",
                ["Photography", "Video Editing", "Gaming", "Visuals"], 1, 1, 1,
            ),
            (
                "Harsh Nandal", "Designer", "Design", 0, "harsh.22bce8095@vitapstudent.ac.in",
                "/assets/team/Harsh Nandal.jpg",
                "https://www.linkedin.com/in/harsh-nandal-366594273/",
                "https://github.com/harshnandal981",
                "https://www.instagram.com/22bce8095/",
                "VIT-AP student driven by analytical problem solving, communication, and building meaningful visual experiences.",
                ["Communication", "Leadership", "Analytical", "Problem Solving"], 0, 0, 0,
            ),
            (
                "Sai Pranathi Thirakala", "Designer", "Design", 0, "pranathi.22bcb7210@vitapstudent.ac.in",
                "/assets/team/Sai Pranathi Thirakala.jpg",
                "https://www.linkedin.com/in/sai-pranathi-thirakala-478569281",
                "https://github.com/SaiPranathigithub",
                "https://instagram.com/pranathi_.477",
                "CSBS student passionate about educational design, collaborative teamwork, and thoughtful user-centered communication.",
                ["Teamwork", "Communication", "Negotiation", "Design"], 0, 1, 0,
            ),
            (
                "Tejaswi Cherukumalli", "Designer", "Design", 0, "tejaswi.22bce7954@vitapstudent.ac.in",
                "/assets/team/Tejaswi Cherukumalli.jpg",
                "https://www.linkedin.com/in/tejaswi-cherukumalli-b12333293",
                "https://github.com/Tejaswichgithub",
                "https://instagram.com/tejaswi_cherukumalli",
                "CSE core student exploring drawing, photography, video editing, and expressive digital design.",
                ["Illustration", "Video Editing", "Photography", "Creativity"], 0, 0, 0,
            ),
            (
                "Kishore Kumar", "Designer", "Design", 0, "kishore.22bce8214@vitapstudent.ac.in",
                "/assets/team/Kishore Kumar.jpg",
                "https://www.linkedin.com/in/kishore-kumar-r-b2949b270/",
                "https://github.com/kishore2204",
                "https://www.instagram.com/kishore._.10110/",
                "Creative thinker building across Python, Java, MySQL, and Flutter with a strong focus on crisp design management.",
                ["Python", "Java", "MySQL", "Flutter", "Creative"], 0, 0, 1,
            ),
            # Event Management (real CSV data)
            (
                "Vinod Kumar Pagadala", "Event Manager", "Events", 0, "vinod.22bce8419@vitapstudent.ac.in",
                "/assets/team/Vinod kumar pagadala.JPG",
                "https://www.linkedin.com/in/vinod-pagadala-0ab7a3275/",
                "https://github.com/Vinod-9989",
                "https://www.instagram.com/vinod99899",
                "CSE undergrad from Hyderabad pairing MUN-honed communication skills with Python, Java, and disciplined on-ground execution.",
                ["Python", "Java", "Public Speaking", "Operations"], 5, 6, 4,
            ),
            (
                "Aryan Lunia", "Event Manager", "Events", 0, "aryan.22bce8809@vitapstudent.ac.in",
                "/assets/team/Aryan Lunia.jpg",
                "https://www.linkedin.com/in/aryan-lunia-88a347248",
                "https://github.com/aryanjain2207",
                "https://instagram.com/itz_aryan2207",
                "Aspiring full-stack developer who loves hosting energetic stage sessions, coordinating teams, and playing guitar.",
                ["Hosting", "Team Management", "HTML", "CSS", "Full Stack"], 4, 2, 3,
            ),
            (
                "Estasiddhi Karthik", "Event Manager", "Events", 0, "karthik.22bce7997@vitapstudent.ac.in",
                "/assets/team/Estasiddhi Karthik.jpg",
                "https://www.linkedin.com/in/karthik-estasiddhi-b96b37259",
                "https://github.com/KarthikEstasiddhi",
                "https://instagram.com/karthik_estasiddhi",
                "Exploring Data Analytics inside CSE while curating memorable, high-signal technical events and workshops.",
                ["Data Analytics", "Event Curation", "Community", "Strategy"], 1, 1, 3,
            ),
            (
                "Dhruv Agarwal", "Event Manager", "Events", 0, "dhruv.22bce8528@vitapstudent.ac.in",
                "/assets/team/Dhruv Agarwal.jpg",
                "https://www.linkedin.com/in/dhruv-agarwal-1b256a274",
                "https://github.com/dhruv307",
                "https://www.instagram.com/dhruv__374/",
                "Driven engineering student blending public speaking, research, and resilient logistics to run seamless campus programs.",
                ["Leadership", "Public Speaking", "Research", "Operations"], 1, 1, 1,
            ),
            (
                "Pawan Mamidi", "Event Manager", "Events", 0, "",
                "/assets/team/Pawan Mamidi.jpg",
                "https://www.linkedin.com/in/pawan-mamidi-375838275",
                "",
                "https://instagram.com/s_o_l_o_union",
                "People-first coordinator energized by lively crowd engagement, stage energy, and smooth event management.",
                ["Leadership", "Management", "Crowd Engagement"], 1, 0, 2,
            ),
            (
                "Akshaya Korrapati", "Event Manager", "Events", 0, "akshaya.22bce8964@vitapstudent.ac.in",
                "/assets/team/Akshaya Korrapati.jpg",
                "https://www.linkedin.com/in/akshaya-korrapati-b4215a257",
                "https://github.com/AkshayaKorrapati",
                "https://instagram.com/akshayakorrapati",
                "Calm under pressure and fast to adapt—keeps multi-track workshops and hackathon schedules running like clockwork.",
                ["Organization", "Problem Solving", "Event Ops"], 0, 0, 0,
            ),
            # Marketing Development (real CSV data)
            (
                "Usaid Ajmal Mohamed", "Marketing Manager", "Marketing", 0, "",
                "/assets/team/Usaid Ajmal Mohamed.jpg",
                "https://www.linkedin.com/in/usaid-ajmal-arayilakath-mohamed-2a7a821b5",
                "https://github.com/Usaid-Ajmal",
                "https://www.instagram.com/senpait6/",
                "Creative problem-solver combining Java and frontend engineering with sharp outreach strategy across 10 shipped projects.",
                ["Java", "Frontend", "Campaigns", "Outreach"], 6, 10, 3,
            ),
            (
                "Somu Preethi Deekshita", "Marketing Manager", "Marketing", 0, "",
                "/assets/team/Somu Preethi Deekshita.jpg",
                "https://www.linkedin.com/in/somu-preethi-deekshita-302b26246",
                "https://github.com/deekshithasomu",
                "https://instagram.com/deekshii_somu",
                "Energetic communicator pairing coding, design sensibility, and persuasive outreach to grow chapter participation.",
                ["Outreach", "Coding", "Design", "Communication"], 3, 3, 1,
            ),
            (
                "Rishi Baratam", "Marketing Manager", "Marketing", 0, "",
                "/assets/team/Rishi Baratam.jpg",
                "https://www.linkedin.com/in/baratam-rishi-86b632260/",
                "https://github.com/Baratam-rishi",
                "https://www.instagram.com/rishi_14_07/",
                "From Visakhapatnam—merges Kotlin/UI engineering with digital marketing intuition so every launch lands with impact.",
                ["Kotlin", "UI/UX", "Digital Marketing", "Python", "Java"], 1, 1, 1,
            ),
            (
                "Jagannadham Karthik", "Marketing Manager", "Marketing", 0, "",
                "/assets/team/Jagannadham Karthik.jpg",
                "https://www.linkedin.com/in/jagannadham-karthik-a2426a26b",
                "https://github.com/Karthik14241424",
                "https://instagram.com/shadow_king__1424",
                "Artist, writer, and attentive listener crafting authentic stories and visual narratives for GFG VIT-AP announcements.",
                ["Writing", "Illustration", "Storytelling", "Community"], 1, 1, 1,
            ),
            (
                "Keepudi Hemanth", "Marketing Manager", "Marketing", 0, "",
                "/assets/team/Keepudi Hemanth.jpg",
                "https://www.linkedin.com/in/hemanth-keepudi-184075265",
                "https://github.com/Hem10101",
                "https://instagram.com/hem_01210",
                "Brings positive momentum and campus network reach to amplify coding contests and student spotlights.",
                ["Campus Reach", "Team Energy", "Community"], 1, 1, 1,
            ),
        ]
        conn.executemany(
            """
            INSERT INTO team_members (
                name, role, department, is_lead, email, photo,
                linkedin, github, instagram, bio, skills,
                contributions, projects, experience_months
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    m[0], m[1], m[2], m[3], m[4], m[5],
                    clean_url(m[6]), clean_url(m[7]), clean_url(m[8]),
                    m[9], json.dumps(m[10]), m[11], m[12], m[13],
                )
                for m in members
            ],
        )

    if conn.execute("SELECT COUNT(*) FROM roles").fetchone()[0] == 0:
        roles = [
            (
                "Frontend & Creative Developer",
                "Technology",
                "Craft kinetic chapter websites, interactive coding tools, and WebGL/GSAP event experiences.",
                ["React / JS", "Three.js", "UI Motion"],
                3,
            ),
            (
                "Event Manager",
                "Events",
                "Orchestrate hackathons, speaker keynotes, venue logistics, and seamless participant flows.",
                ["Multilingual", "Leadership", "Operations"],
                2,
            ),
            (
                "Visual & UI/UX Designer",
                "Design",
                "Shape editorial posters, campaign identities, Figma systems, and motion assets for releases.",
                ["Figma", "Typography", "Branding"],
                2,
            ),
            (
                "DSA Mentor & Problem Setter",
                "Technology",
                "Author original contest problems, run doubt-solving pods, and guide 100-Day DSA streaks.",
                ["C++ / Java", "Algorithms", "Mentoring"],
                3,
            ),
        ]
        conn.executemany(
            "INSERT INTO roles (title, department, summary, tags, openings) VALUES (?, ?, ?, ?, ?)",
            [(r[0], r[1], r[2], json.dumps(r[3]), r[4]) for r in roles],
        )

    conn.commit()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def is_admin(request: Request) -> bool:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return False
    token = auth[7:].strip()
    return token in ADMIN_TOKENS


def serialize_event(row: sqlite3.Row, reg_count: int) -> dict[str, Any]:
    return {
        "id": row["id"],
        "slug": row["slug"],
        "title": row["title"],
        "subtitle": row["subtitle"],
        "description": row["description"],
        "category": row["category"],
        "date_label": row["date_label"],
        "month_short": row["month_short"],
        "day_num": row["day_num"],
        "venue": row["venue"],
        "capacity": row["capacity"],
        "registered": reg_count,
        "seats_left": max(0, row["capacity"] - reg_count),
        "image": row["image"],
        "featured": bool(row["featured"]),
        "status": row["status"],
    }


def serialize_member(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "role": row["role"],
        "department": row["department"],
        "is_lead": bool(row["is_lead"]),
        "email": row["email"],
        "photo": row["photo"],
        "linkedin": row["linkedin"],
        "github": row["github"],
        "instagram": row["instagram"],
        "bio": row["bio"],
        "skills": json.loads(row["skills"] or "[]"),
        "contributions": row["contributions"],
        "projects": row["projects"],
        "experience_months": row["experience_months"],
    }


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------
async def api_health(request: Request) -> JSONResponse:
    with get_conn() as conn:
        events_count = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        members_count = conn.execute("SELECT COUNT(*) FROM team_members").fetchone()[0]
        regs_count = conn.execute("SELECT COUNT(*) FROM registrations").fetchone()[0]
        subs_count = conn.execute("SELECT COUNT(*) FROM newsletter").fetchone()[0]
        santa_row = conn.execute(
            "SELECT value FROM metrics WHERE key = 'santa_landings'"
        ).fetchone()
    return JSONResponse(
        {
            "ok": True,
            "chapter": "GeeksforGeeks × VIT-AP",
            "theme": "Winter Editorial 2026",
            "stats": {
                "events": events_count,
                "core_members": members_count,
                "registrations": regs_count,
                "subscribers": subs_count,
                "santa_landings": santa_row["value"] if santa_row else 0,
            },
        }
    )


async def api_list_events(request: Request) -> JSONResponse:
    category = request.query_params.get("category", "").strip()
    with get_conn() as conn:
        if category and category.lower() != "all":
            rows = conn.execute(
                "SELECT * FROM events WHERE lower(category) = lower(?) ORDER BY featured DESC, id ASC",
                (category,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM events ORDER BY featured DESC, id ASC"
            ).fetchall()
        counts = dict(
            conn.execute(
                "SELECT event_id, COUNT(*) FROM registrations GROUP BY event_id"
            ).fetchall()
        )
    return JSONResponse(
        {"events": [serialize_event(r, counts.get(r["id"], 0)) for r in rows]}
    )


async def api_create_event(request: Request) -> JSONResponse:
    if not is_admin(request):
        return JSONResponse({"error": "Unauthorized"}, status_code=401)
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON body"}, status_code=400)

    title = str(data.get("title", "")).strip()
    category = str(data.get("category", "Workshop")).strip() or "Workshop"
    date_label = str(data.get("date_label", "TBD")).strip() or "TBD"
    venue = str(data.get("venue", "VIT-AP Campus")).strip() or "VIT-AP Campus"
    description = str(data.get("description", "")).strip() or "Community technical session at VIT-AP."
    subtitle = str(data.get("subtitle", category)).strip() or category
    try:
        capacity = max(10, min(2000, int(data.get("capacity", 120))))
    except Exception:
        capacity = 120

    if len(title) < 3:
        return JSONResponse({"error": "Event title must be at least 3 characters."}, status_code=400)

    parts = date_label.replace(",", "").split()
    month_short = (parts[0][:3].upper() if parts else "DEC")
    day_num = next((p for p in parts if p.isdigit()), "01").zfill(2)
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") + "-" + secrets.token_hex(2)
    image = str(data.get("image", "/assets/gallery/6.jpg")).strip()
    if not image.startswith("/assets/"):
        image = "/assets/gallery/6.jpg"

    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO events (
                slug, title, subtitle, description, category,
                date_label, month_short, day_num, venue, capacity,
                image, featured, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'upcoming', ?)
            """,
            (slug, title, subtitle, description, category, date_label, month_short, day_num, venue, capacity, image, now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM events WHERE id = ?", (cur.lastrowid,)).fetchone()
    return JSONResponse({"event": serialize_event(row, 0)}, status_code=201)


async def api_delete_event(request: Request) -> JSONResponse:
    if not is_admin(request):
        return JSONResponse({"error": "Unauthorized"}, status_code=401)
    event_id = int(request.path_params["event_id"])
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM events WHERE id = ?", (event_id,))
        conn.commit()
    if cur.rowcount == 0:
        return JSONResponse({"error": "Event not found"}, status_code=404)
    return JSONResponse({"ok": True})


async def api_register_event(request: Request) -> JSONResponse:
    event_id = int(request.path_params["event_id"])
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON body"}, status_code=400)

    full_name = str(data.get("full_name", "")).strip()
    reg_no = str(data.get("reg_no", "")).strip().upper()
    email = str(data.get("email", "")).strip().lower()
    branch = str(data.get("branch", "SCOPE")).strip()
    year = str(data.get("year", "2nd Year")).strip()
    notes = str(data.get("notes", "")).strip()[:400]

    if len(full_name) < 2:
        return JSONResponse({"error": "Please enter your full name."}, status_code=400)
    if len(reg_no) < 4:
        return JSONResponse({"error": "Please enter your VIT-AP registration number."}, status_code=400)
    if not EMAIL_RE.match(email):
        return JSONResponse({"error": "Please enter a valid email address."}, status_code=400)

    with get_conn() as conn:
        ev = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not ev:
            return JSONResponse({"error": "Event not found."}, status_code=404)
        reg_count = conn.execute(
            "SELECT COUNT(*) FROM registrations WHERE event_id = ?", (event_id,)
        ).fetchone()[0]
        if reg_count >= ev["capacity"]:
            return JSONResponse({"error": "This event is currently at full capacity."}, status_code=409)
        try:
            conn.execute(
                """
                INSERT INTO registrations (event_id, full_name, reg_no, email, branch, year, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (event_id, full_name, reg_no, email, branch, year, notes, now_iso()),
            )
            conn.commit()
        except sqlite3.IntegrityError:
            return JSONResponse(
                {"error": "This email is already registered for this event."}, status_code=409
            )
        new_count = reg_count + 1

    pass_code = f"GFG-{ev['month_short']}-{hashlib.sha256(f'{event_id}:{email}'.encode()).hexdigest()[:6].upper()}"
    return JSONResponse(
        {
            "ok": True,
            "message": f"You're registered for {ev['title']}!",
            "pass_code": pass_code,
            "event": serialize_event(ev, new_count),
        },
        status_code=201,
    )


async def api_team(request: Request) -> JSONResponse:
    dept = request.query_params.get("department", "").strip()
    search = request.query_params.get("q", "").strip().lower()
    with get_conn() as conn:
        if dept and dept.lower() != "all":
            rows = conn.execute(
                "SELECT * FROM team_members WHERE lower(department) = lower(?) ORDER BY is_lead DESC, contributions DESC, name ASC",
                (dept,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM team_members ORDER BY is_lead DESC, contributions DESC, name ASC"
            ).fetchall()
        depts = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT department FROM team_members ORDER BY department ASC"
            ).fetchall()
        ]
    members = [serialize_member(r) for r in rows]
    if search:
        members = [
            m
            for m in members
            if search in m["name"].lower()
            or search in m["role"].lower()
            or any(search in s.lower() for s in m["skills"])
        ]
    return JSONResponse({"departments": depts, "members": members})


async def api_team_detail(request: Request) -> JSONResponse:
    member_id = int(request.path_params["member_id"])
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM team_members WHERE id = ?", (member_id,)
        ).fetchone()
    if not row:
        return JSONResponse({"error": "Member not found"}, status_code=404)
    return JSONResponse({"member": serialize_member(row)})


async def api_roles(request: Request) -> JSONResponse:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM roles WHERE is_open = 1 ORDER BY id ASC"
        ).fetchall()
    return JSONResponse(
        {
            "roles": [
                {
                    "id": r["id"],
                    "title": r["title"],
                    "department": r["department"],
                    "summary": r["summary"],
                    "tags": json.loads(r["tags"] or "[]"),
                    "openings": r["openings"],
                }
                for r in rows
            ]
        }
    )


async def api_apply(request: Request) -> JSONResponse:
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON body"}, status_code=400)

    role_id = data.get("role_id")
    full_name = str(data.get("full_name", "")).strip()
    reg_no = str(data.get("reg_no", "")).strip().upper()
    email = str(data.get("email", "")).strip().lower()
    department = str(data.get("department", "Technology")).strip()
    portfolio = str(data.get("portfolio", "")).strip()[:300]
    pitch = str(data.get("pitch", "")).strip()[:1200]

    if len(full_name) < 2 or len(reg_no) < 4 or not EMAIL_RE.match(email) or len(pitch) < 10:
        return JSONResponse(
            {"error": "Please complete your name, reg no, valid email, and a short intro (10+ chars)."},
            status_code=400,
        )

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO applications (role_id, full_name, reg_no, email, department, portfolio, pitch, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (int(role_id) if role_id else None, full_name, reg_no, email, department, portfolio, pitch, now_iso()),
        )
        conn.commit()
    return JSONResponse(
        {"ok": True, "message": "Application received! Our leads will reach out soon."},
        status_code=201,
    )


async def api_contact(request: Request) -> JSONResponse:
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON body"}, status_code=400)

    first_name = str(data.get("first_name", "")).strip()
    last_name = str(data.get("last_name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    phone = str(data.get("phone", "")).strip()[:40]
    dept_type = str(data.get("department_type", "SCOPE")).strip() or "SCOPE"
    message = str(data.get("message", "")).strip()[:2000]

    if len(first_name) < 1 or not EMAIL_RE.match(email) or len(message) < 5:
        return JSONResponse(
            {"error": "Please provide your name, a valid email, and a short message."},
            status_code=400,
        )

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO contacts (first_name, last_name, email, phone, department_type, message, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (first_name, last_name, email, phone, dept_type, message, now_iso()),
        )
        conn.commit()
    return JSONResponse(
        {"ok": True, "message": "Message delivered straight to the GFG VIT-AP chapter desk!"},
        status_code=201,
    )


async def api_newsletter(request: Request) -> JSONResponse:
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON body"}, status_code=400)

    email = str(data.get("email", "")).strip().lower()
    if not EMAIL_RE.match(email):
        return JSONResponse({"error": "Please enter a valid email address."}, status_code=400)

    with get_conn() as conn:
        try:
            conn.execute(
                "INSERT INTO newsletter (email, created_at) VALUES (?, ?)",
                (email, now_iso()),
            )
            conn.commit()
            return JSONResponse(
                {"ok": True, "message": "Subscribed! Watch your inbox for festive coding drops."},
                status_code=201,
            )
        except sqlite3.IntegrityError:
            return JSONResponse(
                {"ok": True, "already": True, "message": "You're already on the GFG Winter Dispatch list!"}
            )


async def api_santa_visit(request: Request) -> JSONResponse:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO metrics(key, value) VALUES ('santa_landings', 1) "
            "ON CONFLICT(key) DO UPDATE SET value = value + 1"
        )
        conn.commit()
        val = conn.execute(
            "SELECT value FROM metrics WHERE key = 'santa_landings'"
        ).fetchone()[0]
    return JSONResponse({"santa_landings": val})


async def api_admin_login(request: Request) -> JSONResponse:
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON body"}, status_code=400)
    passcode = str(data.get("passcode", ""))
    if not hmac.compare_digest(passcode, ADMIN_PASS):
        return JSONResponse({"error": "Incorrect chapter passcode."}, status_code=401)
    token = secrets.token_urlsafe(24)
    ADMIN_TOKENS.add(token)
    return JSONResponse({"ok": True, "token": token})


async def api_admin_overview(request: Request) -> JSONResponse:
    if not is_admin(request):
        return JSONResponse({"error": "Unauthorized"}, status_code=401)
    with get_conn() as conn:
        regs = [
            dict(r)
            for r in conn.execute(
                """
                SELECT r.id, r.full_name, r.reg_no, r.email, r.branch, r.year, r.created_at,
                       e.title AS event_title
                FROM registrations r
                JOIN events e ON e.id = r.event_id
                ORDER BY r.id DESC LIMIT 100
                """
            ).fetchall()
        ]
        apps = [
            dict(r)
            for r in conn.execute(
                """
                SELECT a.id, a.full_name, a.reg_no, a.email, a.department, a.portfolio,
                       a.pitch, a.status, a.created_at, ro.title AS role_title
                FROM applications a
                LEFT JOIN roles ro ON ro.id = a.role_id
                ORDER BY a.id DESC LIMIT 100
                """
            ).fetchall()
        ]
        contacts = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM contacts ORDER BY id DESC LIMIT 100"
            ).fetchall()
        ]
        subscribers = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM newsletter ORDER BY id DESC LIMIT 200"
            ).fetchall()
        ]
        events = [
            serialize_event(
                r,
                conn.execute(
                    "SELECT COUNT(*) FROM registrations WHERE event_id = ?", (r["id"],)
                ).fetchone()[0],
            )
            for r in conn.execute("SELECT * FROM events ORDER BY featured DESC, id ASC").fetchall()
        ]
    return JSONResponse(
        {
            "events": events,
            "registrations": regs,
            "applications": apps,
            "contacts": contacts,
            "subscribers": subscribers,
        }
    )


async def api_gallery(request: Request) -> JSONResponse:
    items = [
        {"src": "/assets/gallery/home-1.jpg", "caption": "Main Campus Keynote Night", "year": "2024"},
        {"src": "/assets/gallery/1.jpg", "caption": "Geekathon Build Floor", "year": "2024"},
        {"src": "/assets/gallery/2.jpg", "caption": "DSA Sprint Mentorship", "year": "2024"},
        {"src": "/assets/gallery/3.jpg", "caption": "Winter Tech Fireside", "year": "2024"},
        {"src": "/assets/gallery/4.jpg", "caption": "Freshmen Chapter Induction", "year": "2023"},
        {"src": "/assets/gallery/5.jpg", "caption": "Open-Source PR Jam", "year": "2023"},
        {"src": "/assets/gallery/6.jpg", "caption": "Design & UI Critique Lab", "year": "2023"},
        {"src": "/assets/gallery/7.jpg", "caption": "Late-Night Debugging Crew", "year": "2023"},
    ]
    return JSONResponse({"items": items})


async def index_page(request: Request) -> FileResponse:
    return FileResponse(PUBLIC_DIR / "index.html")


@asynccontextmanager
async def lifespan(app: Starlette):
    init_db()
    yield


routes = [
    Route("/", index_page),
    Route("/api/health", api_health, methods=["GET"]),
    Route("/api/events", api_list_events, methods=["GET"]),
    Route("/api/events", api_create_event, methods=["POST"]),
    Route("/api/events/{event_id:int}", api_delete_event, methods=["DELETE"]),
    Route("/api/events/{event_id:int}/register", api_register_event, methods=["POST"]),
    Route("/api/team", api_team, methods=["GET"]),
    Route("/api/team/{member_id:int}", api_team_detail, methods=["GET"]),
    Route("/api/roles", api_roles, methods=["GET"]),
    Route("/api/applications", api_apply, methods=["POST"]),
    Route("/api/contact", api_contact, methods=["POST"]),
    Route("/api/newsletter", api_newsletter, methods=["POST"]),
    Route("/api/gallery", api_gallery, methods=["GET"]),
    Route("/api/santa/visit", api_santa_visit, methods=["POST"]),
    Route("/api/admin/login", api_admin_login, methods=["POST"]),
    Route("/api/admin/overview", api_admin_overview, methods=["GET"]),
    Mount("/", app=StaticFiles(directory=str(PUBLIC_DIR), html=True), name="static"),
]

app = Starlette(
    routes=routes,
    lifespan=lifespan,
    middleware=[
        Middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
            allow_headers=["Content-Type", "Authorization"],
        )
    ],
)

if __name__ == "__main__":
    init_db()
    host = os.environ.get("HOST", "0.0.0.0" if "PORT" in os.environ else "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    print(f"GFG x VIT-AP Winter Edition running at http://{host}:{port}")
    uvicorn.run(app, host=host, port=port, log_level="info")
