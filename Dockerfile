
# Image de base
FROM python:3.12.3-slim

# Répertoire de travail
WORKDIR /app

# Installer uv
RUN pip install --no-cache-dir uv

# Copier les fichiers de configuration
COPY pyproject.toml uv.lock README.md ./

# Copier le code source
COPY src/ ./src/

# Installer les dépendances et notre application
RUN uv sync --frozen --no-dev

# Ajouter l'environnement virtuel au PATH
ENV PATH="/app/.venv/bin:$PATH"

# Port utilisé par l'API
EXPOSE 8000

# Démarrer FastAPI
CMD ["uvicorn", "fast_api.main:app", "--host", "0.0.0.0", "--port", "8000"]
