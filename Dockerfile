
#Image de base avec python 
FROM python:3.12.3-slim

WORKDIR /app

## installation de uv pour
RUN pip install --no-cache-dir uv 

## copie des fichiers de dépendances nécessairees
COPY pyproject.toml uv.lock ./

#installation des dépendances vérouillées 
RUN uv sync --frozen --no-dev  --no-install-project

#ajout de l'environnement virtuel au path 
ENV PATH="/app/.venv/bin:$PATH"

# copie du code de l'app
COPY main.py .

# documente le port utilisé par l'app
EXPOSE 8000

# on démarre l'api 
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]