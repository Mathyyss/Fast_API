from connexion import AsyncApp
from pathlib import Path

app = AsyncApp(__name__)

def post_greeting(name: str):
    return f"Hello {name}", 201

app.add_api("openapi.yaml")

if __name__ == "__main__":
    app.run(f"{Path(__file__).stem}:app")