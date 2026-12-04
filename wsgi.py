"""WSGI entrypoint for production servers such as Gunicorn."""
from backend.app import create_app

app = create_app()
