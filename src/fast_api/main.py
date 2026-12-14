
import os

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

app = FastAPI(
    title="ReleaseFlow API",
    description="CI/CD and release management dashboard",
    version="1.0.0",
)

frontend_urls = os.getenv(
    "FRONTEND_URL",
    "http://localhost:3000"
)

allowed_origins = [
    url.strip()
    for url in frontend_urls.split(",")
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

GITHUB_API = "https://api.github.com"


def get_github_config():
    token = os.getenv("GITHUB_TOKEN")
    owner = os.getenv("GITHUB_OWNER")
    repo = os.getenv("GITHUB_REPO")

    if not all([token, owner, repo]):
        raise HTTPException(
            status_code=500,
            detail="GitHub configuration is missing. Check the .env file.",
        )

    return token, owner, repo


async def github_get(endpoint: str):
    token, owner, repo = get_github_config()

    headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {token}",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    url = f"{GITHUB_API}/repos/{owner}/{repo}/{endpoint}"

    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            return response.json()

        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code

            if status == 401:
                detail = "GitHub token is invalid or expired."
            elif status == 403:
                detail = "GitHub access denied. Check token permissions or API rate limits."
            elif status == 404:
                detail = "Repository not found or inaccessible."
            else:
                detail = f"GitHub API error: {status}"

            raise HTTPException(status_code=status, detail=detail)

        except httpx.RequestError:
            raise HTTPException(
                status_code=502,
                detail="Unable to reach GitHub API.",
            )


@app.get("/")
async def root():
    return {
        "message": "Welcome to ReleaseFlow API",
        "status": "running",
    }


@app.get("/health")
async def health():
    return {"status": "healthy"}


@app.get("/api/github/workflows")
async def get_workflows():
    data = await github_get("actions/workflows")
    return {
        "total_count": data["total_count"],
        "workflows": data["workflows"],
    }


@app.get("/api/github/runs")
async def get_workflow_runs():
    data = await github_get("actions/runs?per_page=20")
    return {
        "total_count": data["total_count"],
        "workflow_runs": data["workflow_runs"],
    }


@app.get("/api/github/runs/{run_id}/jobs")
async def get_run_jobs(run_id: int):
    data = await github_get(
        f"actions/runs/{run_id}/jobs?per_page=100"
    )

    return {
        "total_count": data["total_count"],
        "jobs": data["jobs"],
    }
