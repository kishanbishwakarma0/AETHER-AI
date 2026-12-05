import os
import gradio as gr
import uvicorn
from backend.main import app as fastapi_app

with gr.Blocks() as demo:
    gr.Markdown("# AETHER AI — Sovereign Intelligence Backend")
    gr.Markdown("FastAPI endpoints active at /api/health, /api/chat/stream, /api/documents, /api/memory.")

app = gr.mount_gradio_app(fastapi_app, demo, path="/")

if __name__ == "__main__":
    port = int(os.getenv("PORT", 7860))
    uvicorn.run(app, host="0.0.0.0", port=port)
