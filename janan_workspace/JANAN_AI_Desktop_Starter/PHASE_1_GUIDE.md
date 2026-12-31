# JANAN AI — Windows 11 Setup Guide (Phase 1)

## Target Hardware
- OS: Windows 11 Pro 64-bit
- CPU: Intel Core i7-1165G7 (4C / 8T)
- RAM: 16 GB
- GPU: Intel Iris Xe + NVIDIA GeForce MX330 (2 GB VRAM)

## Terminal Commands (PowerShell)
```powershell
mkdir JANAN_AI
cd JANAN_AI
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python main.py
```

## Hardware Tip (Roman Urdu)
Aapke MX330 mein 2 GB VRAM hai, is liye local LLM (Ollama) mein 3B–4B quantized models (e.g., `llama3.2:3b` ya `qwen2.5:3b`) smoothly chalenge. Heavy reasoning aur live voice ke liye cloud API (Gemini) best performance deta hai.