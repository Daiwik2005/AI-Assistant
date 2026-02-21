import whisper
import pyttsx3
import requests
import sounddevice as sd
import numpy as np
import scipy.io.wavfile as wav
import tempfile
import os
import time
import threading
import queue
import json
from datetime import datetime
import sys
sys.stdout.reconfigure(encoding='utf-8')

# ─────────────────────────────────────────────
# Configuration
# ─────────────────────────────────────────────
API_BASE        = "http://localhost:3001"
ASK_URL         = f"{API_BASE}/ask"
INGEST_URL      = f"{API_BASE}/api/ingest"
STATS_URL       = f"{API_BASE}/api/stats"

MODEL_NAME      = "base"       # Whisper model: base | small | medium | large
SAMPLE_RATE     = 16000
CHUNK_SECONDS   = 5            # seconds per audio chunk in normal mode
CONV_CHUNK_SEC  = 4            # shorter chunks in conversation mode for responsiveness

SILENCE_THRESH  = 0.01         # RMS below this = silence (skip ingestion)
MIN_TEXT_LEN    = 5            # ignore transcriptions shorter than this

# ─────────────────────────────────────────────
# Colours for terminal output
# ─────────────────────────────────────────────
class C:
    RESET  = "\033[0m"
    BOLD   = "\033[1m"
    CYAN   = "\033[96m"
    GREEN  = "\033[92m"
    YELLOW = "\033[93m"
    RED    = "\033[91m"
    DIM    = "\033[2m"
    MAGENTA= "\033[95m"

def banner():
    print(f"""
{C.CYAN}{C.BOLD}
╔══════════════════════════════════════════╗
║        NEXUS  VOICE  ASSISTANT           ║
╠══════════════════════════════════════════╣
║  1. Normal Mode  — ask a question        ║
║  2. Conversation Mode — always-on mic    ║
║     (ingests everything into your DB)    ║
║  Q. Quit                                 ║
╚══════════════════════════════════════════╝
{C.RESET}""")

def ts():
    """Timestamp string."""
    return datetime.now().strftime("%H:%M:%S")

# ─────────────────────────────────────────────
# Audio helpers
# ─────────────────────────────────────────────
def record_chunk(duration: float) -> np.ndarray:
    """Record `duration` seconds of mono audio at SAMPLE_RATE."""
    audio = sd.rec(
        int(duration * SAMPLE_RATE),
        samplerate=SAMPLE_RATE,
        channels=1,
        dtype="float32",
    )
    sd.wait()
    return audio

def is_silent(audio: np.ndarray, threshold: float = SILENCE_THRESH) -> bool:
    rms = np.sqrt(np.mean(audio ** 2))
    return rms < threshold

def save_temp_wav(audio: np.ndarray) -> str:
    """Save audio array to a temp WAV file, return path."""
    audio_int16 = (audio * 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav.write(tf.name, SAMPLE_RATE, audio_int16)
        return tf.name

def transcribe(model, audio: np.ndarray) -> str:
    """Run Whisper transcription on a numpy audio array."""
    path = save_temp_wav(audio)
    try:
        result = model.transcribe(path, fp16=False)
        return result["text"].strip()
    finally:
        os.remove(path)

# ─────────────────────────────────────────────
# DB / API helpers
# ─────────────────────────────────────────────
def ingest_text(text: str, source: str = "voice") -> bool:
    """Send text to the ingest endpoint to store in the knowledge DB."""
    payload = {
        "type": "text",
        "payload": text,
        "source": source,
        "timestamp": datetime.now().isoformat(),
    }
    try:
        r = requests.post(INGEST_URL, json=payload, timeout=10)
        r.raise_for_status()
        return True
    except Exception as e:
        print(f"{C.RED}[{ts()}] Ingest error: {e}{C.RESET}")
        return False

def ask_brain(question: str) -> str:
    """Send a question to the /ask endpoint and return the answer."""
    try:
        r = requests.post(ASK_URL, json={"question": question}, timeout=30)
        r.raise_for_status()
        return r.json().get("answer", "No answer returned.")
    except Exception as e:
        return f"Connection error: {e}"

def get_stats() -> dict:
    try:
        r = requests.get(STATS_URL, timeout=5)
        return r.json()
    except Exception:
        return {}

# ─────────────────────────────────────────────
# MODE 1 — Normal Q&A mode
# ─────────────────────────────────────────────
def normal_mode(model, tts):
    print(f"\n{C.GREEN}{C.BOLD}[Normal Mode]{C.RESET} — Speak after the prompt. Ctrl+C to return to menu.\n")
    while True:
        try:
            print(f"{C.CYAN}[{ts()}] 🎙  Listening ({CHUNK_SECONDS}s)…{C.RESET}")
            audio = record_chunk(CHUNK_SECONDS)

            if is_silent(audio):
                print(f"{C.DIM}[{ts()}] (silence — skipped){C.RESET}")
                continue

            print(f"{C.DIM}[{ts()}] Transcribing…{C.RESET}")
            text = transcribe(model, audio)

            if not text or len(text) < MIN_TEXT_LEN:
                print(f"{C.DIM}[{ts()}] (nothing recognised){C.RESET}")
                continue

            print(f"{C.YELLOW}[{ts()}] You: {text}{C.RESET}")
            print(f"{C.DIM}[{ts()}] Querying brain…{C.RESET}")

            answer = ask_brain(text)
            print(f"{C.GREEN}[{ts()}] AI : {answer}{C.RESET}\n")

            tts.say(answer)
            tts.runAndWait()

        except KeyboardInterrupt:
            print(f"\n{C.DIM}Returning to menu…{C.RESET}")
            break

# ─────────────────────────────────────────────
# MODE 2 — Conversation / Meeting mode
# ─────────────────────────────────────────────
# Architecture:
#   • recorder thread  → fills audio_queue
#   • processor thread → transcribes + ingests from audio_queue
#   • main thread      → watches for stop command ('q' + Enter)
# ─────────────────────────────────────────────

def _recorder(audio_queue: queue.Queue, stop_event: threading.Event):
    """Continuously record chunks and push to queue."""
    while not stop_event.is_set():
        audio = record_chunk(CONV_CHUNK_SEC)
        if not stop_event.is_set():
            audio_queue.put(audio)

def _processor(
    audio_queue: queue.Queue,
    stop_event: threading.Event,
    model,
    session_label: str,
    transcript_buffer: list,
):
    """Pull audio chunks, transcribe, ingest into DB."""
    chunk_count   = 0
    ingest_count  = 0
    # We batch-ingest every N chunks so the DB isn't hammered
    BATCH_EVERY   = 3      # ingest after every 3 non-silent chunks
    batch_texts   = []

    while not stop_event.is_set() or not audio_queue.empty():
        try:
            audio = audio_queue.get(timeout=1)
        except queue.Empty:
            continue

        chunk_count += 1

        if is_silent(audio):
            print(f"{C.DIM}[{ts()}] … (silence){C.RESET}")
            continue

        text = transcribe(model, audio)
        if not text or len(text) < MIN_TEXT_LEN:
            continue

        print(f"{C.YELLOW}[{ts()}] 🗣  {text}{C.RESET}")
        transcript_buffer.append(f"[{ts()}] {text}")
        batch_texts.append(text)

        if len(batch_texts) >= BATCH_EVERY:
            combined = " ".join(batch_texts)
            ok = ingest_text(combined, source=session_label)
            if ok:
                ingest_count += len(batch_texts)
                print(f"{C.GREEN}[{ts()}] ✓ Ingested {len(batch_texts)} chunks "
                      f"(total: {ingest_count}){C.RESET}")
            batch_texts = []

    # Flush remaining
    if batch_texts:
        combined = " ".join(batch_texts)
        ok = ingest_text(combined, source=session_label)
        if ok:
            ingest_count += len(batch_texts)

    print(f"\n{C.MAGENTA}[{ts()}] Session complete. "
          f"Total chunks ingested: {ingest_count}{C.RESET}")


def conversation_mode(model, tts):
    print(f"""
{C.MAGENTA}{C.BOLD}[Conversation Mode]{C.RESET}
Always-on mic — everything you say is transcribed and stored in your knowledge DB.
Great for meetings, lectures, voice notes, and ambient capture.

{C.DIM}Commands while recording:
  q  + Enter  → stop recording and return to menu
  s  + Enter  → show live transcript so far
  i  + Enter  → show DB stats{C.RESET}
""")

    session_name  = input(f"{C.CYAN}Session label (e.g. 'team-meeting-2025'): {C.RESET}").strip()
    if not session_name:
        session_name = f"conv-{datetime.now().strftime('%Y%m%d-%H%M%S')}"

    print(f"\n{C.GREEN}Starting session '{session_name}'… speak freely.{C.RESET}\n")

    audio_queue      = queue.Queue()
    stop_event       = threading.Event()
    transcript_buffer = []

    rec_thread = threading.Thread(
        target=_recorder,
        args=(audio_queue, stop_event),
        daemon=True,
    )
    proc_thread = threading.Thread(
        target=_processor,
        args=(audio_queue, stop_event, model, session_name, transcript_buffer),
        daemon=True,
    )

    rec_thread.start()
    proc_thread.start()

    # Main thread: command loop
    try:
        while True:
            cmd = input()   # blocks until user presses Enter
            if cmd.strip().lower() == "q":
                print(f"{C.DIM}Stopping session…{C.RESET}")
                break
            elif cmd.strip().lower() == "s":
                if transcript_buffer:
                    print(f"\n{C.CYAN}── Transcript so far ──{C.RESET}")
                    for line in transcript_buffer:
                        print(f"  {line}")
                    print(f"{C.CYAN}────────────────────────{C.RESET}\n")
                else:
                    print(f"{C.DIM}(nothing transcribed yet){C.RESET}")
            elif cmd.strip().lower() == "i":
                stats = get_stats()
                print(f"{C.CYAN}DB Stats: {json.dumps(stats, indent=2)}{C.RESET}")
    except KeyboardInterrupt:
        pass

    stop_event.set()
    proc_thread.join(timeout=10)

    # Save full transcript to a local .txt file
    if transcript_buffer:
        fname = f"transcript_{session_name}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.txt"
        with open(fname, "w", encoding="utf-8") as f:
            f.write(f"Session: {session_name}\n")
            f.write(f"Date: {datetime.now().isoformat()}\n")
            f.write("─" * 40 + "\n\n")
            f.write("\n".join(transcript_buffer))
        print(f"{C.GREEN}✓ Full transcript saved → {fname}{C.RESET}")

    print(f"{C.DIM}Returning to menu…{C.RESET}\n")

# ─────────────────────────────────────────────
# Entry point
# ─────────────────────────────────────────────
def main():
    banner()

    # Init TTS
    tts    = pyttsx3.init()
    voices = tts.getProperty("voices")
    if len(voices) > 1:
        tts.setProperty("voice", voices[1].id)
    tts.setProperty("rate", 175)

    # Init Whisper
    print(f"{C.DIM}Loading Whisper model '{MODEL_NAME}'…{C.RESET}")
    model = whisper.load_model(MODEL_NAME)
    print(f"{C.GREEN}✓ Whisper ready{C.RESET}\n")

    while True:
        banner()
        choice = input(f"{C.CYAN}Select mode [1 / 2 / q]: {C.RESET}").strip().lower()

        if choice == "1":
            normal_mode(model, tts)
        elif choice == "2":
            conversation_mode(model, tts)
        elif choice in ("q", "quit", "exit"):
            print(f"{C.DIM}Goodbye.{C.RESET}\n")
            break
        else:
            print(f"{C.RED}Unknown option.{C.RESET}")

if __name__ == "__main__":
    main()