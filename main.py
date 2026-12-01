
from fastapi import FastAPI

app = FastAPI(
    title="DevOps Demo API",
    description="API used to demonstrate automated deployment and monitoring.",
    version="1.0.0"
)


@app.get("/")
async def root():
    return {
        "message": "Welcome to DevOps Demo API",
        "status": "running"
    }


@app.post("/greeting/{name}")
async def greeting(name: str):
    return {
        "message": f"Hello {name}!"
    }


@app.get("/health")
async def health():
    return {
        "status": "healthy"
    }
